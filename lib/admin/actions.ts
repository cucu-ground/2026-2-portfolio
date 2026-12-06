'use server';

// 관리자 Server Action
// 모든 함수가 맨 처음에 requireAdmin()으로 권한을 다시 확인한다.
// (화면을 거치지 않고 Server Action을 직접 호출해도 관리자가 아니면 실행되지 않는다)

import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { signOut } from '@/auth';
import { requireAdmin } from '../admin-auth';
import { connectDB } from '../mongodb';
import { deleteImageBySrc, saveImage } from '../media';
import {
  deleteGuestbookEntry,
  markGuestbookSeen,
  setGuestbookHidden,
  setGuestbookReply,
} from '../guestbook';
import { updateSettings } from '../settings';
import { sendNotification } from '../notify';
import { siteUrl } from '../site';
import { REPLY_MAX } from '../limits';
import {
  FormError,
  SLUG_RE,
  charLength,
  cleanMarkdown,
  cleanText,
  commaList,
  isFetchableUrl,
  isHttpUrl,
  isObjectId,
  isSafeHref,
  lines,
  pipeLines,
  type FieldErrors,
} from '../validation';
import { fail, ok, type ActionState } from './form-state';
import { ProjectModel } from '@/models/Project';
import { ActivityModel } from '@/models/Activity';
import { SkillGroupModel } from '@/models/SkillGroup';
import { ProfileModel } from '@/models/Profile';
import { AdminModel } from '@/models/Admin';
import type { ActivityCategory, ProjectImage } from '../types';

// 공개 화면 전체를 다시 그리게 한다 (내용이 여러 페이지에 걸쳐 쓰이므로)
const refreshSite = () => revalidatePath('/', 'layout');

const newKey = (prefix: string) => `${prefix}-${Date.now().toString(36)}${randomBytes(3).toString('hex')}`;

// 폼 검증 도우미: 오류를 모아 두었다가 한 번에 돌려준다
function collector() {
  const errors: FieldErrors = {};
  return {
    errors,
    text(fd: FormData, name: string, label: string, max: number, opts: { required?: boolean; multiline?: boolean } = {}) {
      const value = cleanText(fd.get(name), opts.multiline);
      if (opts.required && !value) errors[name] = `${label}을(를) 입력해주세요.`;
      else if (charLength(value) > max) errors[name] = `${label}은(는) ${max}자 이하로 입력해주세요.`;
      return value;
    },
    list(fd: FormData, name: string, label: string, maxItems: number, maxLen: number) {
      const items = lines(fd.get(name));
      if (items.length > maxItems) errors[name] = `${label}은(는) ${maxItems}개까지 입력할 수 있어요.`;
      else if (items.some((i) => charLength(i) > maxLen)) errors[name] = `${label}의 각 줄은 ${maxLen}자 이하로 입력해주세요.`;
      return items;
    },
    url(fd: FormData, name: string, label: string, opts: { required?: boolean; fetchable?: boolean } = {}) {
      const value = cleanText(fd.get(name));
      if (!value) {
        if (opts.required) errors[name] = `${label}을(를) 입력해주세요.`;
        return '';
      }
      const valid = opts.fetchable ? isFetchableUrl(value) : isHttpUrl(value);
      if (!valid || value.length > 500) {
        errors[name] = opts.fetchable
          ? `${label}은(는) https:// 로 시작하는 주소여야 해요.`
          : `${label}은(는) http:// 또는 https:// 로 시작하는 주소여야 해요.`;
      }
      return value;
    },
    get failed() {
      return Object.keys(errors).length > 0;
    },
  };
}

const invalid = (fieldErrors: FieldErrors) => fail('입력값을 확인해주세요.', fieldErrors);

function handleError(label: string, err: unknown): ActionState {
  if (err instanceof FormError) return fail(err.message, err.fieldErrors);
  console.error(`[admin] ${label} 실패`, err);
  return fail('저장하지 못했습니다. 잠시 후 다시 시도해주세요.');
}

// ===================== 방명록 =====================

export async function setGuestbookHiddenAction(id: string, hidden: boolean) {
  await requireAdmin();
  if (!isObjectId(id)) return;
  await setGuestbookHidden(id, hidden);
  revalidatePath('/admin', 'layout');
  refreshSite();
}

export async function deleteGuestbookEntryAdminAction(id: string) {
  await requireAdmin();
  if (!isObjectId(id)) return;
  await deleteGuestbookEntry(id);
  revalidatePath('/admin', 'layout');
  refreshSite();
}

export async function markGuestbookSeenAction(id?: string) {
  await requireAdmin();
  if (id !== undefined && !isObjectId(id)) return;
  await markGuestbookSeen(id);
  revalidatePath('/admin', 'layout');
}

export async function saveReplyAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  if (!isObjectId(id)) return fail('잘못된 요청입니다.');
  const message = cleanText(formData.get('reply'), true);
  if (!message) return invalid({ reply: '답글 내용을 입력해주세요.' });
  if (charLength(message) > REPLY_MAX) return invalid({ reply: `답글은 ${REPLY_MAX}자 이하로 입력해주세요.` });
  try {
    if (!(await setGuestbookReply(id, message))) return fail('글을 찾을 수 없습니다.');
  } catch (err) {
    return handleError('답글 저장', err);
  }
  revalidatePath('/admin', 'layout');
  refreshSite();
  return ok('답글을 저장했어요.');
}

export async function deleteReplyAction(id: string) {
  await requireAdmin();
  if (!isObjectId(id)) return;
  await setGuestbookReply(id, null);
  revalidatePath('/admin', 'layout');
  refreshSite();
}

// ===================== 프로젝트 =====================

function readProjectForm(fd: FormData) {
  const c = collector();
  const title = c.text(fd, 'title', '제목', 100, { required: true });
  const slug = cleanText(fd.get('slug')).toLowerCase();
  if (!slug) c.errors.slug = '주소 이름을 입력해주세요.';
  else if (!SLUG_RE.test(slug)) c.errors.slug = '영문 소문자, 숫자, 하이픈(-)만 쓸 수 있어요. (최대 64자)';

  const tags = commaList(fd.get('tags'));
  if (tags.length > 12) c.errors.tags = '태그는 12개까지 입력할 수 있어요.';
  else if (tags.some((t) => charLength(t) > 30)) c.errors.tags = '태그는 하나에 30자 이하로 입력해주세요.';

  const description = c.text(fd, 'description', '한 줄 소개', 400, { multiline: true });
  const period = c.text(fd, 'period', '기간', 50);
  const role = c.text(fd, 'role', '역할', 80);
  const results = c.list(fd, 'results', '결과', 20, 200);

  const linkRows = pipeLines(fd.get('links'), 2);
  if (linkRows.length > 8) c.errors.links = '링크는 8개까지 넣을 수 있어요.';
  else if (linkRows.some(([label, url]) => !label || charLength(label) > 40 || !isHttpUrl(url))) {
    c.errors.links = '한 줄에 "이름 | https://주소" 형식으로 입력해주세요. (이름 40자 이하)';
  }
  const links = linkRows.map(([label, url]) => ({ label, url }));

  const body = cleanMarkdown(fd.get('body'));
  if (charLength(body) > 20000) c.errors.body = '상세 내용은 20,000자 이하로 입력해주세요.';

  const published = fd.get('published') === 'on';
  return { c, value: { title, slug, tags, description, period, role, results, links, body, published } };
}

export async function saveProjectAction(
  originalSlug: string | null,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();
  if (originalSlug !== null && !SLUG_RE.test(originalSlug)) return fail('잘못된 요청입니다.');

  const { c, value } = readProjectForm(formData);
  if (c.failed) return invalid(c.errors);

  try {
    await connectDB();
    const clash = value.slug !== originalSlug && (await ProjectModel.exists({ slug: value.slug }));
    if (clash) return invalid({ slug: '이미 다른 프로젝트가 쓰고 있는 주소 이름이에요.' });

    if (originalSlug === null) {
      const last = await ProjectModel.findOne().sort({ order: -1 }).select('order').lean<{ order?: number }>();
      await ProjectModel.create({ ...value, order: (last?.order ?? 0) + 1, images: [], likes: 0 });
      refreshSite();
      revalidatePath('/admin', 'layout');
      return ok('프로젝트를 만들었어요. 이제 이미지를 올릴 수 있어요.', `/admin/projects/${value.slug}`);
    }

    const res = await ProjectModel.updateOne({ slug: originalSlug }, { $set: value });
    if (!res.matchedCount) return fail('프로젝트를 찾을 수 없습니다.');
    if (value.slug !== originalSlug) {
      // 주소 이름이 바뀌면 이 프로젝트를 가리키던 활동도 함께 바꾼다
      await ActivityModel.updateMany({ projectSlug: originalSlug }, { $set: { projectSlug: value.slug } });
    }
  } catch (err) {
    return handleError('프로젝트 저장', err);
  }

  refreshSite();
  revalidatePath('/admin', 'layout');
  return value.slug !== originalSlug
    ? ok('저장했어요. 주소 이름이 바뀌어 새 주소로 이동합니다.', `/admin/projects/${value.slug}`)
    : ok('저장했어요.');
}

export async function deleteProjectAction(slug: string) {
  await requireAdmin();
  if (!SLUG_RE.test(slug)) return;
  await connectDB();
  const doc = await ProjectModel.findOneAndDelete({ slug }).lean<{ images?: ProjectImage[] }>();
  if (doc) {
    await Promise.all((doc.images ?? []).map((img) => deleteImageBySrc(img.src)));
    await ActivityModel.updateMany({ projectSlug: slug }, { $unset: { projectSlug: '' } });
  }
  refreshSite();
  revalidatePath('/admin', 'layout');
  redirect('/admin/projects');
}

// 목록 순서 바꾸기: 바로 위 / 아래 항목과 order 값을 맞바꾼다
async function swapOrder(
  model: typeof ProjectModel | typeof SkillGroupModel,
  filter: Record<string, string>,
  direction: 'up' | 'down',
) {
  await connectDB();
  const current = await model.findOne(filter).select('order').lean<{ _id: unknown; order: number }>();
  if (!current) return;
  const neighbor = await model
    .findOne(direction === 'up' ? { order: { $lt: current.order } } : { order: { $gt: current.order } })
    .sort({ order: direction === 'up' ? -1 : 1 })
    .select('order')
    .lean<{ _id: unknown; order: number }>();
  if (!neighbor) return;
  await model.bulkWrite([
    { updateOne: { filter: { _id: current._id }, update: { $set: { order: neighbor.order } } } },
    { updateOne: { filter: { _id: neighbor._id }, update: { $set: { order: current.order } } } },
  ]);
}

export async function moveProjectAction(slug: string, direction: 'up' | 'down') {
  await requireAdmin();
  if (!SLUG_RE.test(slug) || (direction !== 'up' && direction !== 'down')) return;
  await swapOrder(ProjectModel, { slug }, direction);
  refreshSite();
  revalidatePath('/admin', 'layout');
}

// ---------- 프로젝트 이미지 ----------

export async function uploadProjectImageAction(slug: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  if (!SLUG_RE.test(slug)) return fail('잘못된 요청입니다.');
  const file = formData.get('image');
  const alt = cleanText(formData.get('alt'));
  const errors: FieldErrors = {};
  if (!(file instanceof File) || file.size === 0) errors.image = '이미지 파일을 선택해주세요.';
  if (!alt) errors.alt = '이미지 설명을 입력해주세요. (화면을 볼 수 없는 방문자가 듣는 내용)';
  else if (charLength(alt) > 200) errors.alt = '이미지 설명은 200자 이하로 입력해주세요.';
  if (Object.keys(errors).length) return invalid(errors);

  try {
    await connectDB();
    if (!(await ProjectModel.exists({ slug }))) return fail('프로젝트를 찾을 수 없습니다.');
    const saved = await saveImage(file as File);
    await ProjectModel.updateOne({ slug }, { $push: { images: { ...saved, alt } } });
  } catch (err) {
    if (err instanceof FormError) return invalid({ image: err.message });
    return handleError('이미지 업로드', err);
  }
  refreshSite();
  revalidatePath('/admin', 'layout');
  return ok('이미지를 올렸어요.');
}

export async function updateImageAltAction(slug: string, src: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  if (!SLUG_RE.test(slug) || typeof src !== 'string') return fail('잘못된 요청입니다.');
  const alt = cleanText(formData.get('alt'));
  if (!alt) return invalid({ alt: '이미지 설명을 입력해주세요.' });
  if (charLength(alt) > 200) return invalid({ alt: '이미지 설명은 200자 이하로 입력해주세요.' });
  await connectDB();
  await ProjectModel.updateOne({ slug, 'images.src': src }, { $set: { 'images.$.alt': alt } });
  refreshSite();
  return ok('저장했어요.');
}

export async function deleteProjectImageAction(slug: string, src: string) {
  await requireAdmin();
  if (!SLUG_RE.test(slug) || typeof src !== 'string') return;
  await connectDB();
  const res = await ProjectModel.updateOne({ slug }, { $pull: { images: { src } } });
  if (res.modifiedCount) await deleteImageBySrc(src);
  refreshSite();
  revalidatePath('/admin', 'layout');
}

export async function moveProjectImageAction(slug: string, src: string, direction: 'up' | 'down') {
  await requireAdmin();
  if (!SLUG_RE.test(slug) || typeof src !== 'string') return;
  await connectDB();
  const doc = await ProjectModel.findOne({ slug }).select('images').lean<{ images: ProjectImage[] }>();
  if (!doc) return;
  const images = [...doc.images];
  const i = images.findIndex((img) => img.src === src);
  const j = direction === 'up' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= images.length) return;
  [images[i], images[j]] = [images[j], images[i]];
  await ProjectModel.updateOne({ slug }, { $set: { images } });
  refreshSite();
  revalidatePath('/admin', 'layout');
}

// ===================== 활동 =====================

const CATEGORIES: ActivityCategory[] = ['external', 'contest', 'campus', 'ctf'];

export async function saveActivityAction(key: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  if (key !== null && !/^[\w-]{1,80}$/.test(key)) return fail('잘못된 요청입니다.');

  const c = collector();
  const category = cleanText(formData.get('category')) as ActivityCategory;
  if (!CATEGORIES.includes(category)) c.errors.category = '분류를 선택해주세요.';
  const title = c.text(formData, 'title', '활동 이름', 80, { required: true });
  const period = c.text(formData, 'period', '기간', 40);
  const sortKey = cleanText(formData.get('sortKey'));
  if (sortKey && (!/^\d{4}-\d{2}-\d{2}$/.test(sortKey) || Number.isNaN(new Date(sortKey).getTime()))) {
    c.errors.sortKey = '날짜 형식이 올바르지 않아요.';
  }
  const description = c.text(formData, 'description', '설명', 300, { multiline: true });
  const ongoing = formData.get('ongoing') === 'on';
  const projectSlug = cleanText(formData.get('projectSlug'));

  try {
    await connectDB();
    if (projectSlug && !(SLUG_RE.test(projectSlug) && (await ProjectModel.exists({ slug: projectSlug })))) {
      c.errors.projectSlug = '없는 프로젝트예요.';
    }
    if (c.failed) return invalid(c.errors);

    const value = { category, title, period, sortKey, description, ongoing };
    const update = projectSlug ? { $set: { ...value, projectSlug } } : { $set: value, $unset: { projectSlug: '' } };
    if (key === null) {
      await ActivityModel.create({ ...value, key: newKey('act'), ...(projectSlug ? { projectSlug } : {}) });
    } else {
      const res = await ActivityModel.updateOne({ key }, update);
      if (!res.matchedCount) return fail('활동을 찾을 수 없습니다.');
    }
  } catch (err) {
    return handleError('활동 저장', err);
  }
  refreshSite();
  revalidatePath('/admin', 'layout');
  return ok(key === null ? '활동을 추가했어요.' : '저장했어요.');
}

export async function deleteActivityAction(key: string) {
  await requireAdmin();
  if (!/^[\w-]{1,80}$/.test(key)) return;
  await connectDB();
  await ActivityModel.deleteOne({ key });
  refreshSite();
  revalidatePath('/admin', 'layout');
}

// ===================== 기술 =====================

export async function saveSkillGroupAction(key: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  if (key !== null && !/^[\w-]{1,80}$/.test(key)) return fail('잘못된 요청입니다.');
  const c = collector();
  const title = c.text(formData, 'title', '분류 이름', 60, { required: true });
  const description = c.text(formData, 'description', '설명', 120);
  const items = c.list(formData, 'items', '항목', 30, 40);
  if (!items.length) c.errors.items = '항목을 한 줄에 하나씩 입력해주세요.';
  if (c.failed) return invalid(c.errors);

  const value = { title, description, items: items.map((name) => ({ name })) };
  try {
    await connectDB();
    if (key === null) {
      const last = await SkillGroupModel.findOne().sort({ order: -1 }).select('order').lean<{ order?: number }>();
      await SkillGroupModel.create({ ...value, key: newKey('skill'), order: (last?.order ?? 0) + 1 });
    } else {
      const res = await SkillGroupModel.updateOne({ key }, { $set: value });
      if (!res.matchedCount) return fail('분류를 찾을 수 없습니다.');
    }
  } catch (err) {
    return handleError('기술 저장', err);
  }
  refreshSite();
  revalidatePath('/admin', 'layout');
  return ok(key === null ? '분류를 추가했어요.' : '저장했어요.');
}

export async function deleteSkillGroupAction(key: string) {
  await requireAdmin();
  if (!/^[\w-]{1,80}$/.test(key)) return;
  await connectDB();
  await SkillGroupModel.deleteOne({ key });
  refreshSite();
  revalidatePath('/admin', 'layout');
}

export async function moveSkillGroupAction(key: string, direction: 'up' | 'down') {
  await requireAdmin();
  if (!/^[\w-]{1,80}$/.test(key) || (direction !== 'up' && direction !== 'down')) return;
  await swapOrder(SkillGroupModel, { key }, direction);
  refreshSite();
  revalidatePath('/admin', 'layout');
}

// ===================== 프로필 =====================

export async function saveProfileAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const c = collector();
  const fd = formData;

  const handle = c.text(fd, 'handle', '이름', 30, { required: true });
  const tagline = c.text(fd, 'tagline', '소속 · 학년', 60);
  const headline = c.list(fd, 'headline', '제목 앞부분', 4, 30);
  const headlineEm = c.text(fd, 'headlineEm', '강조 문구', 30, { required: true });
  const headlineTail = c.text(fd, 'headlineTail', '끝맺음', 20);
  const summary = c.text(fd, 'summary', '요약', 200, { multiline: true });

  // About: 빈 줄로 문단을 나눈다
  const about = cleanText(fd.get('about'), true)
    .split(/\n\s*\n/)
    .map((p) => cleanText(p))
    .filter(Boolean);
  if (about.length > 6) c.errors.about = '문단은 6개까지 쓸 수 있어요.';
  else if (about.some((p) => charLength(p) > 600)) c.errors.about = '문단 하나는 600자 이하로 입력해주세요.';

  const facts = pipeLines(fd.get('facts'), 2).map(([label, value]) => ({ label, value }));
  if (facts.length > 10) c.errors.facts = '10줄까지 입력할 수 있어요.';
  else if (facts.some((f) => !f.label || !f.value || charLength(f.label) > 20 || charLength(f.value) > 60)) {
    c.errors.facts = '한 줄에 "항목 | 내용" 형식으로 입력해주세요. (항목 20자, 내용 60자 이하)';
  }

  const now = pipeLines(fd.get('now'), 3).map(([label, detail, href]) => ({ label, detail, ...(href ? { href } : {}) }));
  if (now.length > 6) c.errors.now = '6줄까지 입력할 수 있어요.';
  else if (
    now.some((n) => !n.label || charLength(n.label) > 40 || charLength(n.detail) > 80 || (n.href && !isSafeHref(n.href)))
  ) {
    c.errors.now = '한 줄에 "이름 | 설명 | 링크(선택)" 형식으로 입력해주세요. 링크는 /로 시작하는 사이트 안 주소나 https:// 주소만 돼요.';
  }

  const github = c.url(fd, 'github', 'GitHub 주소');
  const blog = c.url(fd, 'blog', '블로그 주소');
  const rss = c.url(fd, 'rss', 'RSS 주소', { fetchable: true });

  const course = {
    course: c.text(fd, 'courseName', '수업 이름', 60),
    title: c.text(fd, 'courseTitle', '프로젝트 이름', 60),
    description: c.text(fd, 'courseDescription', '설명', 400, { multiline: true }),
    repoUrl: c.url(fd, 'repoUrl', '저장소 주소'),
    repoName: cleanText(fd.get('repoName')),
    demoUrl: c.url(fd, 'demoUrl', '배포 주소'),
    stack: c.list(fd, 'stack', '사용 기술', 12, 40),
    features: c.list(fd, 'features', '구현한 기능', 12, 120),
  };
  if (course.repoName && !/^[\w.-]+\/[\w.-]+$/.test(course.repoName)) {
    c.errors.repoName = '"사용자/저장소" 형식으로 입력해주세요. (예: cucu-ground/my-repo)';
  }

  if (c.failed) return invalid(c.errors);

  try {
    await connectDB();
    await ProfileModel.updateOne(
      { key: 'main' },
      {
        $set: {
          key: 'main',
          handle,
          tagline,
          headline,
          headlineEm,
          headlineTail,
          summary,
          about,
          facts,
          now,
          links: { github, blog, rss },
          course,
        },
      },
      { upsert: true },
    );
  } catch (err) {
    return handleError('프로필 저장', err);
  }
  refreshSite();
  return ok('저장했어요. 공개 화면에 바로 반영됩니다.');
}

// ===================== 설정 · 계정 =====================

export async function saveSettingsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  try {
    await updateSettings({ notifyOnGuestbook: formData.get('notifyOnGuestbook') === 'on' });
  } catch (err) {
    return handleError('설정 저장', err);
  }
  revalidatePath('/admin/settings');
  return ok('알림 설정을 저장했어요.');
}

export async function sendTestNotificationAction(): Promise<ActionState> {
  const admin = await requireAdmin();
  const results = await sendNotification('test', {
    subject: '[포트폴리오] 알림 테스트',
    title: '알림 설정이 잘 되었어요',
    fields: [
      { label: '보낸 계정', value: admin.username },
      { label: '보낸 시각', value: new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) },
    ],
    body: '관리자 페이지의 "테스트 알림 보내기"로 보낸 메시지입니다. 새 방명록이 등록되면 이런 형식으로 알림이 와요.',
    link: `${siteUrl}/admin/settings`,
  });
  revalidatePath('/admin/settings');
  if (!results.length) {
    return fail('설정된 알림 채널이 없어요. 배포 환경변수(GMAIL_USER · GMAIL_APP_PASSWORD 또는 NOTIFY_WEBHOOK_URL)를 넣고 다시 배포해주세요.');
  }
  const failed = results.filter((r) => !r.ok);
  const label = (ch: string) => (ch === 'email' ? '이메일' : '웹훅');
  if (failed.length) return fail(`보내지 못한 채널: ${failed.map((r) => `${label(r.channel)} (${r.detail})`).join(', ')}`);
  return ok(`테스트 알림을 보냈어요: ${results.map((r) => label(r.channel)).join(', ')}`);
}

export async function changePasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const current = String(formData.get('currentPassword') ?? '');
  const next = String(formData.get('newPassword') ?? '');
  const confirm = String(formData.get('confirmPassword') ?? '');

  const errors: FieldErrors = {};
  if (!current) errors.currentPassword = '지금 비밀번호를 입력해주세요.';
  if (next.length < 10) errors.newPassword = '새 비밀번호는 10자 이상으로 정해주세요.';
  else if (next.length > 200) errors.newPassword = '새 비밀번호는 200자 이하로 정해주세요.';
  else if (next === current) errors.newPassword = '지금 비밀번호와 다른 비밀번호로 정해주세요.';
  if (next !== confirm) errors.confirmPassword = '새 비밀번호가 서로 달라요.';
  if (Object.keys(errors).length) return invalid(errors);

  try {
    await connectDB();
    const doc = await AdminModel.findById(admin.id).select('+passwordHash').lean<{ passwordHash: string }>();
    if (!doc || !(await bcrypt.compare(current, doc.passwordHash))) {
      return invalid({ currentPassword: '지금 비밀번호가 맞지 않아요.' });
    }
    // passwordChangedAt보다 먼저 로그인한 세션(다른 기기 포함)은 모두 무효가 된다.
    await AdminModel.updateOne(
      { _id: admin.id },
      { $set: { passwordHash: await bcrypt.hash(next, 12), passwordChangedAt: new Date() } },
    );
  } catch (err) {
    return handleError('비밀번호 변경', err);
  }
  // 세션 쿠키를 지우고 바로 로그인 화면으로 보낸다 (안내 문구는 ?changed=1로 표시)
  await signOut({ redirect: false });
  redirect('/admin/login?changed=1');
}

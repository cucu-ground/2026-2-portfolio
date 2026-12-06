// 포트폴리오 데이터 접근 계층 (공개 화면용 읽기)
// - 모든 읽기는 MongoDB에서 한다. 내용 수정은 관리자 페이지(/admin)에서 한다.
// - DB가 비어 있으면 처음 한 번만 lib/content.ts의 초기 데이터를 넣는다.
// - DB 연결이 안 되면 사이트가 통째로 죽지 않도록 초기 데이터로 대신 보여주고,
//   /api/portfolio 응답의 source 값으로 현재 데이터 출처(mongodb / fallback)를 확인할 수 있다.

import { cache } from 'react';
import { connection } from 'next/server';
import { connectDB, hasMongoUri } from './mongodb';
import { activities, profile, projects, skillGroups } from './content';
import type {
  Activity,
  ActivityCategory,
  DataSource,
  Profile,
  ProjectWithStats,
  SkillGroup,
} from './types';
import { ProfileModel } from '@/models/Profile';
import { ProjectModel } from '@/models/Project';
import { ActivityModel } from '@/models/Activity';
import { SkillGroupModel } from '@/models/SkillGroup';
import { MetaModel } from '@/models/Meta';

// ---------- 초기 데이터 넣기 (DB가 비어 있을 때 한 번) ----------

type SeedCache = { promise: Promise<void> | null };

declare global {
  var portfolioSeed: SeedCache | undefined;
}

async function seedIfEmpty() {
  await connectDB();
  if (await MetaModel.exists({ key: 'seed' })) return;

  const [profileCount, projectCount, activityCount, skillCount] = await Promise.all([
    ProfileModel.countDocuments(),
    ProjectModel.countDocuments(),
    ActivityModel.countDocuments(),
    SkillGroupModel.countDocuments(),
  ]);

  // $setOnInsert + upsert: 여러 서버 인스턴스가 동시에 실행해도 같은 문서가 두 번 생기지 않는다.
  // 이미 데이터가 있는 컬렉션(예전 버전에서 동기화된 DB)은 건드리지 않는다.
  if (!profileCount) {
    await ProfileModel.updateOne({ key: 'main' }, { $setOnInsert: { key: 'main', ...profile } }, { upsert: true });
  }
  if (!projectCount) {
    await ProjectModel.bulkWrite(
      projects.map((p) => ({
        updateOne: { filter: { slug: p.slug }, update: { $setOnInsert: { ...p, likes: 0 } }, upsert: true },
      })),
    );
  }
  if (!activityCount) {
    await ActivityModel.bulkWrite(
      activities.map((a) => ({ updateOne: { filter: { key: a.key }, update: { $setOnInsert: a }, upsert: true } })),
    );
  }
  if (!skillCount) {
    await SkillGroupModel.bulkWrite(
      skillGroups.map((g) => ({ updateOne: { filter: { key: g.key }, update: { $setOnInsert: g }, upsert: true } })),
    );
  }

  await MetaModel.updateOne(
    { key: 'seed' },
    { $setOnInsert: { key: 'seed', seededAt: new Date() } },
    { upsert: true },
  );
}

export function ensureSeeded() {
  global.portfolioSeed ??= { promise: null };
  const state = global.portfolioSeed;
  if (!state.promise) {
    state.promise = seedIfEmpty().catch((err) => {
      state.promise = null; // 다음 요청에서 다시 시도
      throw err;
    });
  }
  return state.promise;
}

// DB에서 읽고, 실패하면 초기 데이터로 대신한다.
async function readWithFallback<T>(label: string, read: () => Promise<T>, fallback: () => T) {
  await connection(); // 요청 시점에 렌더링 (빌드 때 DB에 접근하지 않음)
  if (!hasMongoUri()) return fallback();
  try {
    await ensureSeeded();
    return await read();
  } catch (err) {
    console.error(`[portfolio] ${label}: MongoDB 읽기 실패, 초기 데이터로 대체합니다.`, err);
    return fallback();
  }
}

// ---------- 문서 → 화면용 객체 변환 (ObjectId 등 직렬화 안 되는 값 제거) ----------

export type Doc = Record<string, unknown>;

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const strArr = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const docs = (v: unknown) => (Array.isArray(v) ? (v as Doc[]) : []);

const CATEGORIES: ActivityCategory[] = ['external', 'contest', 'campus', 'ctf'];

export function toProject(doc: Doc): ProjectWithStats {
  return {
    slug: str(doc.slug),
    order: Number(doc.order ?? 0),
    title: str(doc.title),
    tags: strArr(doc.tags),
    description: str(doc.description),
    results: strArr(doc.results),
    images: docs(doc.images).map((img) => ({
      src: str(img.src),
      alt: str(img.alt),
      width: Number(img.width ?? 0),
      height: Number(img.height ?? 0),
    })),
    period: str(doc.period),
    role: str(doc.role),
    links: docs(doc.links).map((l) => ({ label: str(l.label), url: str(l.url) })),
    body: str(doc.body),
    // 예전 문서에는 이 필드가 없으므로 false로 명시된 경우만 비공개
    published: doc.published !== false,
    likes: Number(doc.likes ?? 0),
  };
}

export function toActivity(doc: Doc): Activity {
  const category = str(doc.category) as ActivityCategory;
  return {
    key: str(doc.key),
    category: CATEGORIES.includes(category) ? category : 'external',
    title: str(doc.title),
    period: str(doc.period),
    sortKey: str(doc.sortKey),
    ongoing: Boolean(doc.ongoing),
    description: str(doc.description),
    ...(doc.projectSlug ? { projectSlug: str(doc.projectSlug) } : {}),
  };
}

export function toSkillGroup(doc: Doc): SkillGroup {
  return {
    key: str(doc.key),
    order: Number(doc.order ?? 0),
    title: str(doc.title),
    description: str(doc.description),
    items: docs(doc.items).map((i) => ({ name: str(i.name) })),
  };
}

// 예전 문서에는 rss 값이 없으므로, 티스토리 블로그면 주소에서 RSS 주소를 만든다.
function deriveRss(blog: string) {
  try {
    const url = new URL(blog);
    if (url.hostname.endsWith('.tistory.com')) return `${url.origin}/rss`;
  } catch {
    // 잘못된 주소면 RSS 없음
  }
  return '';
}

export function toProfile(doc: Doc): Profile {
  const links = (doc.links ?? {}) as Doc;
  const course = (doc.course ?? {}) as Doc;
  const blog = str(links.blog);
  return {
    handle: str(doc.handle),
    tagline: str(doc.tagline),
    headline: strArr(doc.headline),
    headlineEm: str(doc.headlineEm),
    headlineTail: str(doc.headlineTail),
    summary: str(doc.summary),
    about: strArr(doc.about),
    facts: docs(doc.facts).map((f) => ({ label: str(f.label), value: str(f.value) })),
    now: docs(doc.now).map((n) => ({
      label: str(n.label),
      detail: str(n.detail),
      ...(n.href ? { href: str(n.href) } : {}),
    })),
    links: {
      github: str(links.github),
      blog,
      rss: typeof links.rss === 'string' ? links.rss : deriveRss(blog),
    },
    course: {
      course: str(course.course),
      title: str(course.title),
      description: str(course.description),
      repoUrl: str(course.repoUrl),
      repoName: str(course.repoName),
      demoUrl: str(course.demoUrl),
      stack: strArr(course.stack),
      features: strArr(course.features),
    },
  };
}

const byOrder = <T extends { order: number }>(list: T[]) => [...list].sort((a, b) => a.order - b.order);
const byDateDesc = (list: Activity[]) =>
  [...list].sort((a, b) => b.sortKey.localeCompare(a.sortKey) || a.title.localeCompare(b.title));

const fallbackProjects = () => byOrder(projects).map((p) => ({ ...p, likes: 0 }));

// 공개 화면에 보여줄 프로젝트 조건 (published 필드가 없는 예전 문서도 공개로 취급)
const PUBLIC_PROJECT = { published: { $ne: false } };

// ---------- 공개 함수 (React cache로 한 요청 안에서는 한 번만 실행) ----------

export const getDataSource = cache(async (): Promise<DataSource> => {
  await connection();
  if (!hasMongoUri()) return 'fallback';
  try {
    await ensureSeeded();
    return 'mongodb';
  } catch {
    return 'fallback';
  }
});

export const getProfile = cache(() =>
  readWithFallback(
    'profile',
    async () => {
      const doc = await ProfileModel.findOne({ key: 'main' }).lean<Doc>();
      if (!doc) throw new Error('profile 문서가 없습니다.');
      return toProfile(doc);
    },
    () => profile,
  ),
);

export const getProjects = cache(() =>
  readWithFallback(
    'projects',
    async () => {
      const list = await ProjectModel.find(PUBLIC_PROJECT).sort({ order: 1, createdAt: 1 }).lean<Doc[]>();
      return list.map(toProject);
    },
    fallbackProjects,
  ),
);

export const getProject = cache(async (slug: string) => {
  const list = await getProjects();
  return list.find((p) => p.slug === slug) ?? null;
});

export const getActivities = cache(() =>
  readWithFallback(
    'activities',
    async () => {
      const list = await ActivityModel.find().sort({ sortKey: -1, title: 1 }).lean<Doc[]>();
      return list.map(toActivity);
    },
    () => byDateDesc(activities),
  ),
);

export const getSkillGroups = cache(() =>
  readWithFallback(
    'skills',
    async () => {
      const list = await SkillGroupModel.find().sort({ order: 1 }).lean<Doc[]>();
      return list.map(toSkillGroup);
    },
    () => byOrder(skillGroups),
  ),
);

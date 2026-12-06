'use server';

// 공개 화면에서 쓰는 Server Action (방명록, 좋아요)
// Server Action은 브라우저에서 직접 호출할 수 있는 공개 엔드포인트라서
// 화면의 입력 제한(maxLength 등)과 상관없이 여기서 다시 검증한다.

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import {
  createGuestbookEntry,
  deleteGuestbookEntryByAuthor,
  getGuestbookPage,
  updateGuestbookEntryByAuthor,
} from './guestbook';
import { notifyNewGuestbookEntry } from './notify';
import { consumeRateLimit } from './rate-limit';
import { connectDB, hasMongoUri } from './mongodb';
import { ProjectModel } from '@/models/Project';
import { GB_PASSWORD_MAX, GB_PASSWORD_MIN, MESSAGE_MAX, NAME_MAX } from './limits';
import { LIKED_COOKIE, SLUG_PATTERN, readLikedSlugs } from './likes';
import { charLength, cleanText, isObjectId } from './validation';
import type { GuestbookEntry, GuestbookPage } from './types';

// ---------- 방명록 작성 ----------

export type GuestbookFormState = {
  status: 'idle' | 'success' | 'error';
  message: string;
  submittedAt?: number;
  fieldErrors?: { name?: string; message?: string; password?: string };
  values?: { name: string; message: string };
};

function readPassword(value: FormDataEntryValue | null) {
  return typeof value === 'string' ? value.normalize('NFC') : '';
}

function passwordError(password: string) {
  const len = charLength(password);
  if (len < GB_PASSWORD_MIN) return `비밀번호는 ${GB_PASSWORD_MIN}자 이상 입력해주세요.`;
  if (len > GB_PASSWORD_MAX) return `비밀번호는 ${GB_PASSWORD_MAX}자 이하로 입력해주세요.`;
  return '';
}

function messageError(message: string) {
  if (!message) return '메시지를 입력해주세요.';
  if (charLength(message) > MESSAGE_MAX) return `메시지는 ${MESSAGE_MAX}자 이하로 입력해주세요.`;
  return '';
}

export async function createGuestbookEntryAction(
  _prev: GuestbookFormState,
  formData: FormData,
): Promise<GuestbookFormState> {
  const name = cleanText(formData.get('name'));
  const message = cleanText(formData.get('message'), true);
  const password = readPassword(formData.get('password'));
  const values = { name, message };
  const submittedAt = Date.now();

  // 사람에게는 보이지 않는 입력칸. 채워져 있으면 봇으로 보고 저장하지 않는다.
  if (cleanText(formData.get('website'))) {
    return { status: 'success', message: '방명록이 등록되었습니다.', submittedAt };
  }

  const fieldErrors: GuestbookFormState['fieldErrors'] = {};
  if (!name) fieldErrors.name = '이름을 입력해주세요.';
  else if (charLength(name) > NAME_MAX) fieldErrors.name = `이름은 ${NAME_MAX}자 이하로 입력해주세요.`;
  const msgErr = messageError(message);
  if (msgErr) fieldErrors.message = msgErr;
  const pwErr = passwordError(password);
  if (pwErr) fieldErrors.password = pwErr;

  if (Object.keys(fieldErrors).length) {
    return { status: 'error', message: '입력값을 확인해주세요.', fieldErrors, values, submittedAt };
  }

  if (!hasMongoUri()) {
    return { status: 'error', message: '데이터베이스가 연결되지 않아 지금은 작성할 수 없습니다.', values, submittedAt };
  }

  try {
    const allowed = await consumeRateLimit('guestbook', 3);
    if (!allowed) {
      return {
        status: 'error',
        message: '도배 방지를 위해 10분에 3개까지 작성할 수 있어요. 잠시 후 다시 시도해주세요.',
        values,
        submittedAt,
      };
    }
    const entry = await createGuestbookEntry({ name, message, password });
    // 알림(메일 · 웹훅)은 응답을 보낸 뒤에 보낸다: 메일 서버가 느려도 방문자는 기다리지 않는다.
    after(() => notifyNewGuestbookEntry(entry));
  } catch (err) {
    console.error('[guestbook] 저장 실패', err);
    return { status: 'error', message: '저장하지 못했습니다. 잠시 후 다시 시도해주세요.', values, submittedAt };
  }

  revalidatePath('/guestbook');
  revalidatePath('/');
  return { status: 'success', message: '방명록이 등록되었습니다. 남겨주셔서 고마워요!', submittedAt };
}

// ---------- 방명록 더 보기 ----------

export async function loadMoreGuestbookAction(cursor: string): Promise<GuestbookPage | null> {
  if (typeof cursor !== 'string' || !hasMongoUri()) return null;
  try {
    return await getGuestbookPage(cursor);
  } catch (err) {
    console.error('[guestbook] 더 보기 실패', err);
    return null;
  }
}

// ---------- 방명록 수정 · 삭제 (작성할 때 정한 비밀번호로) ----------

export type AuthorActionResult =
  | { ok: true; entry?: GuestbookEntry }
  | { ok: false; message: string; field?: 'password' | 'message' };

async function guardAuthorAction(id: unknown, password: string): Promise<AuthorActionResult | null> {
  if (!isObjectId(id)) return { ok: false, message: '잘못된 요청입니다.' };
  if (!password) return { ok: false, message: '비밀번호를 입력해주세요.', field: 'password' };
  if (charLength(password) > GB_PASSWORD_MAX) return { ok: false, message: '비밀번호가 맞지 않습니다.', field: 'password' };
  if (!hasMongoUri()) return { ok: false, message: '데이터베이스가 연결되지 않았습니다.' };
  // 비밀번호를 계속 바꿔 넣어보는 공격을 막는다.
  if (!(await consumeRateLimit('guestbook-author', 10))) {
    return { ok: false, message: '시도가 너무 많아요. 10분 뒤에 다시 시도해주세요.' };
  }
  return null;
}

export async function editGuestbookEntryAction(id: string, password: string, rawMessage: string): Promise<AuthorActionResult> {
  const pw = readPassword(password);
  const message = cleanText(rawMessage, true);
  const msgErr = messageError(message);
  if (msgErr) return { ok: false, message: msgErr, field: 'message' };

  try {
    const blocked = await guardAuthorAction(id, pw);
    if (blocked) return blocked;
    const entry = await updateGuestbookEntryByAuthor(id, pw, message);
    if (!entry) return { ok: false, message: '비밀번호가 맞지 않습니다.', field: 'password' };
    revalidatePath('/guestbook');
    revalidatePath('/');
    return { ok: true, entry };
  } catch (err) {
    console.error('[guestbook] 수정 실패', err);
    return { ok: false, message: '저장하지 못했습니다. 잠시 후 다시 시도해주세요.' };
  }
}

export async function deleteGuestbookEntryAction(id: string, password: string): Promise<AuthorActionResult> {
  const pw = readPassword(password);
  try {
    const blocked = await guardAuthorAction(id, pw);
    if (blocked) return blocked;
    const deleted = await deleteGuestbookEntryByAuthor(id, pw);
    if (!deleted) return { ok: false, message: '비밀번호가 맞지 않습니다.', field: 'password' };
    revalidatePath('/guestbook');
    revalidatePath('/');
    return { ok: true };
  } catch (err) {
    console.error('[guestbook] 삭제 실패', err);
    return { ok: false, message: '삭제하지 못했습니다. 잠시 후 다시 시도해주세요.' };
  }
}

// ---------- 프로젝트 좋아요 ----------

export type LikeResult = { ok: boolean; likes: number; liked: boolean; message?: string };

// 좋아요 / 좋아요 취소 (같은 버튼을 다시 누르면 취소)
export async function toggleLikeAction(slug: string): Promise<LikeResult> {
  if (typeof slug !== 'string' || !SLUG_PATTERN.test(slug)) {
    return { ok: false, likes: 0, liked: false, message: '잘못된 요청입니다.' };
  }
  if (!hasMongoUri()) {
    return { ok: false, likes: 0, liked: false, message: '데이터베이스가 연결되지 않았습니다.' };
  }

  try {
    await connectDB();
    const likedSlugs = await readLikedSlugs();
    const wasLiked = likedSlugs.includes(slug);

    // 누르기 · 취소 모두 도배 방지 횟수에 포함
    if (!(await consumeRateLimit('like', 30))) {
      return { ok: false, likes: 0, liked: wasLiked, message: '잠시 후 다시 시도해주세요.' };
    }

    type LikesDoc = { likes?: number };
    const options = { returnDocument: 'after' as const, projection: { likes: 1 } };
    // 비공개 프로젝트에는 좋아요를 누를 수 없다
    const base = { slug, published: { $ne: false } };
    let doc: LikesDoc | null;
    if (wasLiked) {
      // 0 아래로는 내려가지 않게, 1 이상일 때만 감소
      doc = await ProjectModel.findOneAndUpdate({ ...base, likes: { $gt: 0 } }, { $inc: { likes: -1 } }, options).lean<LikesDoc>();
      doc ??= await ProjectModel.findOne(base).select('likes').lean<LikesDoc>();
    } else {
      doc = await ProjectModel.findOneAndUpdate(base, { $inc: { likes: 1 } }, options).lean<LikesDoc>();
    }
    if (!doc) return { ok: false, likes: 0, liked: false, message: '프로젝트를 찾을 수 없습니다.' };

    const nextSlugs = wasLiked ? likedSlugs.filter((s) => s !== slug) : [...likedSlugs, slug].slice(-50);
    const store = await cookies();
    store.set(LIKED_COOKIE, JSON.stringify(nextSlugs), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 365,
      path: '/',
    });

    revalidatePath('/');
    revalidatePath(`/projects/${slug}`);
    return { ok: true, likes: doc.likes ?? 0, liked: !wasLiked };
  } catch (err) {
    console.error('[like] 실패', err);
    return { ok: false, likes: 0, liked: false, message: '저장하지 못했습니다.' };
  }
}

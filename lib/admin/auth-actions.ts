'use server';

import { AuthError } from 'next-auth';
import { signIn, signOut } from '@/auth';
import { consumeRateLimit } from '../rate-limit';
import { hasMongoUri } from '../mongodb';
import { cleanText } from '../validation';

export type LoginState = { error: string; username?: string; at?: number };

// 로그인 후 돌아갈 주소는 관리자 화면 안쪽만 허용 (외부 사이트로 보내는 오픈 리다이렉트 방지)
function safeNext(value: FormDataEntryValue | null) {
  const next = typeof value === 'string' ? value : '';
  return /^\/admin(?:[/?#]|$)/.test(next) && !next.startsWith('//') ? next : '/admin';
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = cleanText(formData.get('username')).toLowerCase().slice(0, 50);
  const raw = formData.get('password');
  const password = typeof raw === 'string' ? raw.slice(0, 200) : '';
  const redirectTo = safeNext(formData.get('next'));

  if (!username || !password) return { error: '아이디와 비밀번호를 입력해주세요.', username, at: Date.now() };
  if (!hasMongoUri()) return { error: '데이터베이스가 연결되지 않아 로그인할 수 없습니다.', username, at: Date.now() };

  // 비밀번호를 계속 바꿔 넣어보는 공격 방지: 10분에 5번
  if (!(await consumeRateLimit('login', 5))) {
    return { error: '로그인 시도가 너무 많아요. 10분 뒤에 다시 시도해주세요.', username, at: Date.now() };
  }

  try {
    await signIn('credentials', { username, password, redirectTo });
  } catch (err) {
    // 아이디가 없든 비밀번호가 틀리든 같은 메시지 (계정 존재 여부를 알려주지 않음)
    if (err instanceof AuthError) return { error: '아이디 또는 비밀번호가 올바르지 않습니다.', username, at: Date.now() };
    throw err; // 로그인 성공 시의 redirect
  }
  return { error: '' };
}

export async function logoutAction() {
  await signOut({ redirectTo: '/admin/login' });
}

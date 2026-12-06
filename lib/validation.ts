// 입력값 정리 · 검증 도우미 (Server Action에서 사용)
// Server Action은 브라우저에서 직접 호출할 수 있는 공개 엔드포인트라서
// 화면의 입력 제한(maxLength 등)과 상관없이 서버에서 다시 검증한다.

import { Types } from 'mongoose';

// 제어문자 제거 + 공백 정리 (multiline이면 줄바꿈만 허용, 3줄 이상 빈 줄은 2줄로)
export function cleanText(value: unknown, multiline = false) {
  const text = typeof value === 'string' ? value.normalize('NFC') : '';
  const withoutControl = multiline
    ? text
        .replace(/\r\n?/g, '\n')
        .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '')
        .replace(/\n{3,}/g, '\n\n')
    : text.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ');
  return withoutControl.trim();
}

// Markdown 본문용: 줄바꿈 · 공백 구조는 그대로 두고 제어문자만 제거
export function cleanMarkdown(value: unknown) {
  const text = typeof value === 'string' ? value.normalize('NFC') : '';
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
    .trim();
}

// 글자 수 (이모지 · 한글 조합을 한 글자로 셈)
export const charLength = (s: string) => [...s].length;

// 한 줄에 하나씩 적은 목록
export function lines(value: unknown) {
  return cleanText(value, true)
    .split('\n')
    .map((l) => cleanText(l))
    .filter(Boolean);
}

// "앞 | 뒤" 형식의 줄 목록 → 칸 배열
export function pipeLines(value: unknown, columns: number) {
  return lines(value).map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    // 칸 수보다 많으면 마지막 칸에 합친다 (예: 설명에 | 가 들어간 경우)
    const head = parts.slice(0, columns - 1);
    const tail = parts.slice(columns - 1).join(' | ');
    return [...head, tail].concat(Array(columns).fill('')).slice(0, columns);
  });
}

// 쉼표로 구분한 목록 (중복 제거)
export function commaList(value: unknown) {
  return [
    ...new Set(
      cleanText(value)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
}

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

export function isObjectId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{24}$/.test(value) && Types.ObjectId.isValid(value);
}

// 링크로 쓸 수 있는 주소인지: http(s)만 허용 (javascript: 같은 위험한 주소 차단)
export function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

// 사이트 안 경로(/로 시작, //로 시작하지 않음) 또는 http(s) 주소
export function isSafeHref(value: string) {
  if (value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\')) return true;
  if (value.startsWith('#')) return true;
  return isHttpUrl(value);
}

// 서버가 직접 요청을 보낼 주소: https, 또는 개발용 localhost에 한해 http
export function isFetchableUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:') return true;
    return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  } catch {
    return false;
  }
}

// 폼 오류 모음
export type FieldErrors = Record<string, string>;

export class FormError extends Error {
  constructor(
    message: string,
    public fieldErrors: FieldErrors = {},
  ) {
    super(message);
  }
}

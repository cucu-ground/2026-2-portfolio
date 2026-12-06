import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';

export const ADMIN = { email: 'demo@example.com', password: 'demo-admin-1234' };
export const INBOX = 'http://127.0.0.1:3001';
export const NO_AUTH = { cookies: [], origins: [] };

// 일반 브라우저처럼 보이는 User-Agent (Playwright 기본값의 'HeadlessChrome'은 봇으로 분류되어 방문 기록에서 빠진다)
export const HUMAN_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';

// 테스트마다 다른 방문자(IP)로 요청한다. 도배 방지 · 로그인 시도 제한은 IP별로 세기 때문에
// 같은 IP로 여러 테스트를 연달아 돌려도 서로 영향을 주지 않게 한다.
export const randomIp = () => `10.${rnd()}.${rnd()}.${rnd()}`;
const rnd = () => Math.floor(Math.random() * 250) + 1;

export const test = base.extend({
  // (Playwright fixture의 두 번째 인자 이름 'use'를 React Hook 규칙이 오인하지 않게 provide로 쓴다)
  extraHTTPHeaders: async ({}, provide) => {
    await provide({ 'x-forwarded-for': randomIp() });
  },
});

export { expect };

export type InboxItem =
  | { id: string; kind: 'email'; subject: string; from: string; to: string; text: string; html: string; receivedAt: string }
  | { id: string; kind: 'webhook'; body: Record<string, unknown>; receivedAt: string };

export async function inbox(request: APIRequestContext): Promise<InboxItem[]> {
  const res = await request.get(`${INBOX}/api/messages`);
  return res.json();
}

export async function clearInbox(request: APIRequestContext) {
  await request.delete(`${INBOX}/api/messages`);
}

export async function login(page: Page, password = ADMIN.password) {
  await page.goto('/admin/login');
  await page.getByLabel('이메일').fill(ADMIN.email);
  await page.getByLabel('비밀번호').fill(password);
  await page.getByRole('button', { name: '로그인' }).click();
  await page.waitForURL(/\/admin(\?.*)?$/);
}

// 방명록에 글 남기기 (공개 화면)
export async function postGuestbook(page: Page, entry: { name: string; message: string; password: string }) {
  await page.goto('/guestbook');
  await page.locator('#gb-name').fill(entry.name);
  await page.locator('#gb-password').fill(entry.password);
  await page.locator('#gb-message').fill(entry.message);
  await page.getByRole('button', { name: '남기기' }).click();
  await expect(page.getByRole('status').filter({ hasText: '방명록' })).toContainText('등록되었습니다');
}

export const entryItem = (page: Page, name: string) => page.locator('ol[aria-busy] > li').filter({ hasText: name });

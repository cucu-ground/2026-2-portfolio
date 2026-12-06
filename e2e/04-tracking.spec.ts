import type { Browser, Page } from '@playwright/test';
import { HUMAN_UA, NO_AUTH, expect, randomIp, test } from './helpers';

// 대시보드의 '오늘 페이지 조회' 숫자
async function todayViews(page: Page) {
  await page.goto('/admin');
  const text = await page.locator('section[aria-label="요약"] > div').filter({ hasText: '페이지 조회' }).textContent();
  return Number(/오늘 (\d+)/.exec(text ?? '')?.[1]);
}

async function browse(browser: Browser, userAgent: string, paths: string[], ip = randomIp()) {
  const context = await browser.newContext({ baseURL: 'http://localhost:3000', storageState: NO_AUTH, userAgent, extraHTTPHeaders: { 'x-forwarded-for': ip } });
  const page = await context.newPage();
  for (const path of paths) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
  }
  await context.close();
}

test('⑧ 방문 기록: 사람 방문만 세고, 30분 안의 새로고침 · 봇 · 관리자 본인은 세지 않는다', async ({ page, browser }) => {
  const before = await todayViews(page);

  // 같은 사람이 홈을 두 번(새로고침), 프로젝트 상세를 한 번 → 2회
  const ip = randomIp();
  await browse(browser, HUMAN_UA, ['/', '/', '/projects/board-pentest'], ip);
  // 검색엔진 봇 → 세지 않음
  await browse(browser, 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', ['/']);
  // 없는 페이지 → 세지 않음
  await browse(browser, HUMAN_UA, ['/projects/not-exists']);
  // 관리자 본인(로그인 쿠키 있음) → 세지 않음
  await page.goto('/');
  await page.waitForLoadState('networkidle');

  await expect.poll(() => todayViews(page), { timeout: 10_000 }).toBe(before + 2);
});

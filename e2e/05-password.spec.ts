import { ADMIN, NO_AUTH, expect, login, test } from './helpers';

// 비밀번호를 바꾸면 그 전에 로그인한 세션이 모두 풀리므로 가장 마지막에 실행한다.
test.use({ storageState: NO_AUTH });

test('비밀번호 변경: 이전 세션 무효화 → 새 비밀번호로 로그인 → 원래대로 복구', async ({ page, browser }) => {
  const NEW_PASSWORD = 'changed-password-5678';

  // 다른 기기에서 로그인해 둔 세션
  const other = await browser.newContext({ baseURL: 'http://localhost:3000', storageState: 'e2e/.auth/admin.json' });
  const otherPage = await other.newPage();
  await otherPage.goto('/admin');
  await expect(otherPage.getByRole('heading', { name: '대시보드' })).toBeVisible();

  await login(page);
  await page.goto('/admin/settings');
  await page.locator('input[name="currentPassword"]').fill(ADMIN.password);
  await page.locator('input[name="newPassword"]').fill('short');
  await page.locator('input[name="confirmPassword"]').fill('short');
  await page.getByRole('button', { name: '비밀번호 바꾸기' }).click();
  await expect(page.getByText('새 비밀번호는 10자 이상으로 정해주세요.')).toBeVisible();

  await page.locator('input[name="newPassword"]').fill(NEW_PASSWORD);
  await page.locator('input[name="confirmPassword"]').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: '비밀번호 바꾸기' }).click();
  await page.waitForURL(/\/admin\/login\?changed=1/);
  await expect(page.getByText('비밀번호를 바꿨어요.')).toBeVisible();

  // 다른 기기의 세션도 풀렸다
  await otherPage.goto('/admin');
  await expect(otherPage).toHaveURL(/\/admin\/login/);
  await other.close();

  // 새 비밀번호로 로그인 → 원래 비밀번호로 되돌리기 (다음 실행을 위해)
  await login(page, NEW_PASSWORD);
  await page.goto('/admin/settings');
  await page.locator('input[name="currentPassword"]').fill(NEW_PASSWORD);
  await page.locator('input[name="newPassword"]').fill(ADMIN.password);
  await page.locator('input[name="confirmPassword"]').fill(ADMIN.password);
  await page.getByRole('button', { name: '비밀번호 바꾸기' }).click();
  await page.waitForURL(/\/admin\/login\?changed=1/);
  await login(page);
  await expect(page.getByRole('heading', { name: '대시보드' })).toBeVisible();
});

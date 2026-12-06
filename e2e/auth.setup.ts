import { test as setup } from '@playwright/test';
import { login, randomIp } from './helpers';

// 관리자로 한 번 로그인해서 세션 쿠키를 저장해 둔다. (관리자 테스트가 매번 로그인하지 않게)
setup.use({ extraHTTPHeaders: { 'x-forwarded-for': randomIp() } });

setup('관리자 로그인', async ({ page }) => {
  await login(page);
  await page.context().storageState({ path: 'e2e/.auth/admin.json' });
});

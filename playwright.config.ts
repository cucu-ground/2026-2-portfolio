import { defineConfig, devices } from '@playwright/test';

// E2E 테스트: `npm run test:e2e`
// 데모 환경(scripts/demo.mjs)을 띄운 뒤 실제 브라우저로 사이트 · 관리자 화면 · 알림을 확인한다.
// 이미 `npm run demo`가 켜져 있으면 그것을 그대로 쓴다.
export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // 테스트끼리 같은 데모 DB를 쓰므로 순서대로 하나씩 실행
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: 'http://localhost:3000',
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'e2e',
      testMatch: /\.spec\.ts$/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
    },
  ],
  webServer: {
    command: 'node scripts/demo.mjs --sample-rss',
    url: 'http://127.0.0.1:3001/ready',
    reuseExistingServer: true,
    timeout: 600_000,
    stdout: 'pipe',
  },
});

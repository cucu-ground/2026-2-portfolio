import { NO_AUTH, expect, test } from './helpers';

test.use({ storageState: NO_AUTH });

test.describe('공개 화면', () => {
  test('홈: 프로젝트 · 블로그 최신 글(RSS) · 방명록 미리보기', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#projects')).toContainText('게시판 구현 및 취약점 보고서 작성');
    // ⑦ 블로그 RSS에서 최근 글 4개
    const blog = page.locator('#blog');
    await expect(blog.getByRole('heading', { level: 3 })).toHaveCount(4);
    await expect(blog).toContainText('[예시] SQL Injection 정리');
    await expect(blog.getByRole('link', { name: '블로그 가기' })).toHaveAttribute('target', '_blank');
    // 프로젝트 카드 → 상세 페이지 링크
    await expect(page.locator('#projects a[href="/projects/board-pentest"]').first()).toBeVisible();
  });

  test('② 프로젝트 상세 페이지', async ({ page }) => {
    const res = await page.goto('/projects/board-pentest');
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('게시판 구현 및 취약점 보고서 작성');
    await expect(page).toHaveTitle(/게시판 구현 및 취약점 보고서 작성/);
    await expect(page.getByRole('link', { name: /이미지 크게 보기/ })).toHaveCount(2);
  });

  test('② 이미지를 누르면 모달로 크게 보기 (← → 이동, Esc 닫기)', async ({ page }) => {
    await page.goto('/projects/board-pentest');
    await page.getByRole('link', { name: /이미지 크게 보기/ }).first().click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\/projects\/board-pentest\/images\/0$/);
    await expect(dialog.getByRole('img')).toHaveAttribute('alt', /글쓰기 화면/);

    await page.keyboard.press('ArrowRight');
    await expect(page).toHaveURL(/\/images\/1$/);
    await expect(dialog.getByRole('img')).toHaveAttribute('alt', /취약점 분석 보고서/);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/projects\/board-pentest$/);
    // 모달 뒤의 상세 페이지는 그대로
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('게시판 구현 및 취약점 보고서 작성');
  });

  test('② 이미지 주소로 바로 들어오면(새로고침 · 공유 링크) 전체 페이지로 보인다', async ({ page }) => {
    const res = await page.goto('/projects/board-pentest/images/1');
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('img', { name: /취약점 분석 보고서/ })).toBeVisible();
    expect((await page.goto('/projects/board-pentest/images/9'))?.status()).toBe(404);
  });

  test('③ OG 이미지 (사이트 · 프로젝트별)', async ({ page, request }) => {
    for (const path of ['/', '/projects/board-pentest']) {
      await page.goto(path);
      const og = await page.locator('meta[property="og:image"]').first().getAttribute('content');
      expect(og).toBeTruthy();
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
      const res = await request.get(og!);
      expect(res.status()).toBe(200);
      expect(res.headers()['content-type']).toBe('image/png');
      expect((await res.body()).byteLength).toBeGreaterThan(10_000);
    }
  });

  test('없는 프로젝트는 404, 사이트맵 · robots', async ({ page, request }) => {
    expect((await page.goto('/projects/not-exists'))?.status()).toBe(404);
    await expect(page.getByText('404')).toBeVisible();

    const sitemap = await (await request.get('/sitemap.xml')).text();
    expect(sitemap).toContain('/projects/board-pentest');
    const robots = await (await request.get('/robots.txt')).text();
    expect(robots).toMatch(/Disallow: \/admin/);
  });
});

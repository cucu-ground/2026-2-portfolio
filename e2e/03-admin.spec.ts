import type { Browser } from '@playwright/test';
import { ADMIN, NO_AUTH, clearInbox, entryItem, expect, inbox, postGuestbook, randomIp, test } from './helpers';

// 관리자 세션이 없는 새 브라우저 (방문자 역할)
async function visitor(browser: Browser) {
  const context = await browser.newContext({
    baseURL: 'http://localhost:3000',
    storageState: NO_AUTH,
    extraHTTPHeaders: { 'x-forwarded-for': randomIp() },
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
  });
  return { context, page: await context.newPage() };
}

test.describe('⑥ 관리자 로그인 보호', () => {
  test.use({ storageState: NO_AUTH });

  test('로그인하지 않으면 로그인 화면으로 보내고, 틀린 비밀번호는 거절한다', async ({ page, request }) => {
    await page.goto('/admin/guestbook?filter=new');
    await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fguestbook%3Ffilter%3Dnew/);
    await expect(page.getByRole('heading', { name: '관리자 로그인' })).toBeVisible();

    const res = await request.get('/admin/login');
    expect(res.headers()['x-robots-tag']).toBe('noindex, nofollow');

    await page.getByLabel('아이디').fill(ADMIN.username);
    await page.getByLabel('비밀번호').fill('wrong-password-123');
    await page.getByRole('button', { name: '로그인' }).click();
    await expect(page.locator('form').getByRole('alert')).toHaveText('아이디 또는 비밀번호가 올바르지 않습니다.');

    // 로그인하면 원래 가려던 화면으로
    await page.getByLabel('비밀번호').fill(ADMIN.password);
    await page.getByRole('button', { name: '로그인' }).click();
    await expect(page).toHaveURL(/\/admin\/guestbook\?filter=new$/);

    // 로그인 후 돌아갈 주소로 외부 사이트를 넣어도 관리자 화면 안으로만 이동 (오픈 리다이렉트 방지)
    await page.goto('/admin/login?next=https://evil.example.com');
    await expect(page).toHaveURL(/\/admin$/);
  });
});

test.describe('⑥ 관리자 화면', () => {
  test('⑧ 대시보드: 방문 통계 · 차트 툴팁 · 기간 전환', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: '대시보드' })).toBeVisible();
    await expect(page.getByText('오늘 방문자')).toBeVisible();
    const bars = page.locator('svg[aria-label^="최근 7일"] g[tabindex="0"]');
    await expect(bars).toHaveCount(7);

    await bars.last().hover();
    await expect(page.locator('[class*="tooltip"]')).toContainText('방문자');

    await page.getByRole('link', { name: '최근 30일' }).click();
    await expect(page).toHaveURL(/days=30/);
    await expect(page.locator('svg[aria-label^="최근 30일"] g[tabindex="0"]')).toHaveCount(30);
    await page.getByText('표로 보기').click();
    await expect(page.locator('details[open] tbody tr')).toHaveCount(30);
    await expect(page.getByRole('heading', { name: '많이 본 페이지 (조회)' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '기기 (조회)' })).toBeVisible();
  });

  test('방명록 관리: 새 글 확인 → ⑪ 답글 → 숨기기 → 다시 보이기 → 삭제', async ({ page, browser }) => {
    const name = `관리테스트${Date.now() % 100000}`;
    const guest = await visitor(browser);
    await postGuestbook(guest.page, { name, message: '관리자 기능 테스트용 글', password: 'pw-5678' });

    await page.goto('/admin/guestbook?filter=new');
    const card = page.getByTestId('admin-entry').filter({ hasText: name });
    await expect(card).toContainText('새 글');
    const badge = page.getByRole('navigation', { name: '관리자 메뉴' }).getByRole('link', { name: /방명록/ });
    const unseenBefore = Number((await badge.textContent())?.match(/\d+/)?.[0] ?? 0);
    expect(unseenBefore).toBeGreaterThan(0);

    // 답글
    await card.getByText('답글 달기').click();
    await card.getByLabel('답글').fill('남겨줘서 고마워요!');
    await card.getByRole('button', { name: '답글 저장' }).click();
    // 답글을 달면 '확인함'으로 바뀌어 '확인 안 함' 목록에서 빠지고, 메뉴의 새 글 수도 줄어든다
    await expect(card).toHaveCount(0);
    await expect(badge).not.toContainText(String(unseenBefore));

    await page.goto('/admin/guestbook');
    const card2 = page.getByTestId('admin-entry').filter({ hasText: name });
    await expect(card2).not.toContainText('새 글');
    await expect(card2).toContainText('남겨줘서 고마워요!');

    await guest.page.goto('/guestbook');
    const publicEntry = entryItem(guest.page, name);
    await expect(publicEntry).toContainText('주인장');
    await expect(publicEntry).toContainText('남겨줘서 고마워요!');

    // 숨기기 → 공개 화면에서 사라짐
    await card2.getByRole('button', { name: '숨기기' }).click();
    await expect(card2).toContainText('숨김');
    await guest.page.reload();
    await expect(entryItem(guest.page, name)).toHaveCount(0);

    // 다시 보이기
    await card2.getByRole('button', { name: '다시 보이기' }).click();
    await expect(card2).not.toContainText('숨김');
    await guest.page.reload();
    await expect(entryItem(guest.page, name)).toBeVisible();

    // 삭제 (확인 창)
    page.once('dialog', (d) => d.accept());
    await card2.getByRole('button', { name: '삭제', exact: true }).click();
    await expect(page.getByTestId('admin-entry').filter({ hasText: name })).toHaveCount(0);
    await guest.context.close();
  });

  test('프로젝트 상세 내용 편집 → 공개 페이지에 Markdown으로 표시', async ({ page, browser }) => {
    await page.goto('/admin/projects/board-pentest');
    await page.getByLabel('기간').fill('2025.03 – 2025.06');
    await page.getByLabel('역할').fill('개인 프로젝트');
    await page.getByLabel('링크').fill('보고서 | https://example.com/report');
    const body = [
      '## 만든 이유',
      '직접 만든 게시판을 **직접 공격**해보고 싶었습니다.',
      '',
      '| 취약점 | 위험도 |',
      '| --- | --- |',
      '| SQL Injection | 높음 |',
      '',
      '<script>alert(1)</script>',
      '![외부 이미지](https://evil.example.com/x.png)',
    ].join('\n');
    await page.getByRole('textbox', { name: '상세 내용 (Markdown)' }).fill(body);
    await page.getByRole('tab', { name: '미리보기' }).click();
    await expect(page.getByRole('heading', { name: '만든 이유' })).toBeVisible();
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: '저장했어요' })).toBeVisible();

    const guest = await visitor(browser);
    let dialogOpened = false;
    guest.page.on('dialog', (d) => {
      dialogOpened = true;
      return d.dismiss();
    });
    await guest.page.goto('/projects/board-pentest');
    await expect(guest.page.getByText('2025.03 – 2025.06')).toBeVisible();
    await expect(guest.page.getByText('개인 프로젝트')).toBeVisible();
    await expect(guest.page.getByRole('link', { name: '보고서', exact: true })).toHaveAttribute('href', 'https://example.com/report');
    await expect(guest.page.getByRole('heading', { level: 2, name: '만든 이유' })).toBeVisible();
    await expect(guest.page.getByRole('cell', { name: 'SQL Injection' })).toBeVisible();
    // HTML 태그와 외부 이미지는 그리지 않는다
    await expect(guest.page.locator('img[src*="evil.example.com"]')).toHaveCount(0);
    expect(dialogOpened).toBe(false);
    await guest.context.close();
  });

  test('이미지 올리기 · 설명 수정 · 순서 바꾸기 · 삭제 (파일 내용 검사 포함)', async ({ page, browser }) => {
    await page.goto('/admin/projects/sudo-cve-fuzzing');
    await expect(page.getByRole('heading', { name: /이미지 \(0\)/ })).toBeVisible();

    // 이미지가 아닌 파일 → 거절
    await page.getByLabel('이미지 파일').setInputFiles({ name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('<?php echo 1; ?>') });
    await page.getByRole('textbox', { name: '이미지 설명', exact: true }).fill('가짜 이미지');
    await page.getByRole('button', { name: '올리기' }).click();
    await expect(page.getByText('PNG, JPG, WEBP, GIF 이미지만 올릴 수 있어요.')).toBeVisible();

    // 진짜 PNG 두 장 (화면 캡처)
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 640, height: 400 } });
    for (const alt of ['퍼징 결과 화면', 'AFL++ 상태 화면']) {
      await page.getByLabel('이미지 파일').setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: png });
      await page.getByRole('textbox', { name: '이미지 설명', exact: true }).fill(alt);
      await page.getByRole('button', { name: '올리기' }).click();
      await expect(page.getByRole('status').filter({ hasText: '이미지를 올렸어요.' })).toBeVisible();
    }
    await expect(page.getByRole('heading', { name: /이미지 \(2\)/ })).toBeVisible();

    // 순서 바꾸기
    await page.getByRole('button', { name: '2번 이미지 앞으로' }).click();
    await expect(page.getByLabel('1번 이미지 설명')).toHaveValue('AFL++ 상태 화면');

    // 설명 수정
    await page.getByLabel('1번 이미지 설명').fill('AFL++ 퍼징 상태 화면');
    await page.getByRole('button', { name: '설명 저장' }).first().click();
    await expect(page.getByRole('status').filter({ hasText: '저장했어요.' }).first()).toBeVisible();

    // 공개 화면: 이미지가 /media 주소로 제공되고, 모달로 열린다
    const guest = await visitor(browser);
    await guest.page.goto('/projects/sudo-cve-fuzzing');
    const links = guest.page.getByRole('link', { name: /이미지 크게 보기/ });
    await expect(links).toHaveCount(2);
    await expect(links.first()).toHaveAccessibleName(/AFL\+\+ 퍼징 상태 화면/);
    const src = await page.locator('li img').first().getAttribute('src');
    const mediaPath = decodeURIComponent(/url=([^&]+)/.exec(src ?? '')?.[1] ?? src ?? '');
    expect(mediaPath).toMatch(/^\/media\/[a-f0-9]{24}$/);
    const media = await guest.page.request.get(mediaPath);
    expect(media.headers()['content-type']).toBe('image/png');
    expect(media.headers()['cache-control']).toContain('immutable');
    await links.first().click();
    await expect(guest.page.getByRole('dialog')).toBeVisible();

    // 삭제 → 파일도 지워진다
    page.on('dialog', (d) => d.accept());
    for (let i = 0; i < 2; i += 1) {
      await page.locator('ul li').filter({ has: page.getByLabel(/번 이미지 설명/) }).first().getByRole('button', { name: '삭제' }).click();
      await expect(page.getByRole('heading', { name: new RegExp(`이미지 \\(${1 - i}\\)`) })).toBeVisible();
    }
    expect((await guest.page.request.get(mediaPath)).status()).toBe(404);
    await guest.context.close();
  });

  test('새 프로젝트: 비공개로 만들기 → 공개 → 삭제', async ({ page, browser }) => {
    const slug = `e2e-${Date.now() % 100000}`;
    await page.goto('/admin/projects/new');
    await page.getByLabel('제목').fill('E2E 테스트 프로젝트');
    await page.getByLabel('주소 이름').fill('Bad Slug!');
    await page.getByLabel('사이트에 공개').uncheck();
    await page.getByRole('button', { name: '프로젝트 만들기' }).click();
    await expect(page.getByText('영문 소문자, 숫자, 하이픈(-)만')).toBeVisible();
    // 실패해도 입력한 제목은 남아 있다
    await expect(page.getByLabel('제목')).toHaveValue('E2E 테스트 프로젝트');

    await page.getByLabel('주소 이름').fill(slug);
    await page.getByLabel('태그').fill('Playwright, E2E');
    await page.getByRole('button', { name: '프로젝트 만들기' }).click();
    await page.waitForURL(`**/admin/projects/${slug}`);
    await expect(page.getByText('비공개 상태라 사이트에 보이지 않아요.')).toBeVisible();

    const guest = await visitor(browser);
    expect((await guest.page.goto(`/projects/${slug}`))?.status()).toBe(404);

    await page.getByLabel('사이트에 공개').check();
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: '저장했어요' })).toBeVisible();
    expect((await guest.page.goto(`/projects/${slug}`))?.status()).toBe(200);
    await guest.page.goto('/');
    await expect(guest.page.locator('#projects')).toContainText('E2E 테스트 프로젝트');

    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: '이 프로젝트 삭제' }).click();
    await page.waitForURL('**/admin/projects');
    await expect(page.getByText('E2E 테스트 프로젝트')).toHaveCount(0);
    expect((await guest.page.goto(`/projects/${slug}`))?.status()).toBe(404);
    await guest.context.close();
  });

  test('프로필 · 활동 · 기술 편집이 공개 화면에 반영된다', async ({ page, browser }) => {
    const guest = await visitor(browser);

    // 프로필 요약
    await page.goto('/admin/profile');
    const summary = page.getByLabel('요약');
    const original = await summary.inputValue();
    await summary.fill('E2E 테스트로 바꾼 요약입니다.');
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: '저장했어요' })).toBeVisible();
    await guest.page.goto('/');
    await expect(guest.page.getByText('E2E 테스트로 바꾼 요약입니다.')).toBeVisible();
    await summary.fill(original);
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: '저장했어요' })).toBeVisible();

    // 활동 추가 → /activity → 삭제
    await page.goto('/admin/activities');
    const addForm = page.locator('section').filter({ has: page.getByRole('heading', { name: '새 활동 추가' }) });
    await addForm.getByLabel('활동 이름').fill('E2E 테스트 활동');
    await addForm.getByLabel('기간 (표시용)').fill('2026.12');
    await addForm.getByLabel('정렬 기준 날짜').fill('2026-12-01');
    await addForm.getByRole('button', { name: '활동 추가' }).click();
    await expect(addForm.getByRole('status')).toHaveText('활동을 추가했어요.');
    await guest.page.goto('/activity');
    await expect(guest.page.getByText('E2E 테스트 활동')).toBeVisible();
    page.once('dialog', (d) => d.accept());
    await page.locator('li').filter({ hasText: 'E2E 테스트 활동' }).getByRole('button', { name: '삭제' }).click();
    await expect(page.locator('li').filter({ hasText: 'E2E 테스트 활동' })).toHaveCount(0);

    // 기술 분류 추가 → 홈 → 삭제
    await page.goto('/admin/skills');
    const skillForm = page.locator('section').filter({ has: page.getByRole('heading', { name: '새 분류 추가' }) });
    await skillForm.getByLabel('분류 이름').fill('E2E 분류');
    await skillForm.getByLabel('항목').fill('Playwright\nMongoDB Memory Server');
    await skillForm.getByRole('button', { name: '분류 추가' }).click();
    await expect(skillForm.getByRole('status')).toHaveText('분류를 추가했어요.');
    await guest.page.goto('/');
    await expect(guest.page.getByText('MongoDB Memory Server')).toBeVisible();
    page.once('dialog', (d) => d.accept());
    await page.locator('li').filter({ hasText: 'E2E 분류' }).getByRole('button', { name: '삭제' }).click();
    await expect(page.locator('li').filter({ hasText: 'E2E 분류' })).toHaveCount(0);
    await guest.context.close();
  });

  test('알림 설정: 테스트 알림 보내기 · 알림 끄면 새 방명록 알림이 가지 않는다', async ({ page, browser, request }) => {
    await clearInbox(request);
    await page.goto('/admin/settings');
    await expect(page.getByText('연결됨', { exact: true })).toHaveCount(2);
    await page.getByRole('button', { name: '테스트 알림 보내기' }).click();
    await expect(page.getByRole('status').filter({ hasText: '테스트 알림을 보냈어요' })).toBeVisible();
    await expect.poll(async () => (await inbox(request)).length, { timeout: 15_000 }).toBe(2);
    const mail = (await inbox(request)).find((m) => m.kind === 'email');
    expect(mail?.kind === 'email' && mail.subject).toBe('[포트폴리오] 알림 테스트');
    await page.reload();
    await expect(page.locator('tbody tr').filter({ hasText: '테스트' }).filter({ hasText: '✓ 보냄' })).toHaveCount(2);

    // 알림 끄기
    const toggle = page.getByLabel('새 방명록이 등록되면 알림 보내기');
    await toggle.uncheck();
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: '알림 설정을 저장했어요.' })).toBeVisible();

    await clearInbox(request);
    const guest = await visitor(browser);
    const name = `알림끔${Date.now() % 100000}`;
    await postGuestbook(guest.page, { name, message: '알림이 가지 않아야 하는 글', password: 'pw-5678' });
    await guest.page.waitForTimeout(3000);
    expect(await inbox(request)).toHaveLength(0);

    // 다시 켜기 + 글 정리
    await page.reload();
    await toggle.check();
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: '알림 설정을 저장했어요.' })).toBeVisible();
    const entry = entryItem(guest.page, name);
    await entry.getByRole('button', { name: '삭제' }).click();
    await entry.locator('input[name="password"]').fill('pw-5678');
    await entry.locator('form').getByRole('button', { name: '삭제' }).click();
    await expect(entryItem(guest.page, name)).toHaveCount(0);
    await guest.context.close();
  });

  test('관리자 기능(Server Action)은 로그인하지 않은 요청이면 실행되지 않는다', async ({ page, browser }) => {
    // 관리자 화면에서 '숨기기' 요청을 그대로 복사해, 로그인하지 않은 브라우저에서 다시 보낸다.
    await page.goto('/admin/guestbook');
    const card = page.getByTestId('admin-entry').filter({ hasText: '옆 연구실' });
    const [req] = await Promise.all([
      page.waitForRequest((r) => r.method() === 'POST' && Boolean(r.headers()['next-action'])),
      card.getByRole('button', { name: '숨기기' }).click(),
    ]);
    await expect(card).toContainText('숨김');
    await card.getByRole('button', { name: '다시 보이기' }).click();
    await expect(card).not.toContainText('숨김');

    const guest = await visitor(browser);
    const replay = (url: string, cookie?: string) =>
      guest.page.request.post(url, {
        headers: {
          'next-action': req.headers()['next-action'],
          'content-type': req.headers()['content-type'],
          accept: 'text/x-component',
          ...(cookie ? { cookie } : {}),
        },
        data: req.postDataBuffer() ?? '',
        maxRedirects: 0,
      });
    // 1) 관리자 주소가 아닌 곳으로 보내 proxy.ts의 1차 확인을 피해도 → 액션 안의 requireAdmin()이 막는다
    await replay(new URL('/guestbook', req.url()).toString());
    // 2) 위조한 세션 쿠키로 proxy.ts를 통과해도 → 쿠키를 복호화할 수 없어 막힌다
    await replay(req.url(), 'authjs.session-token=forged-session-value');
    await guest.page.goto('/guestbook');
    await expect(entryItem(guest.page, '옆 연구실')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('admin-entry').filter({ hasText: '옆 연구실' })).not.toContainText('숨김');

    // 대조군: 똑같은 요청을 로그인한 관리자 세션으로 보내면 실행된다 (= 위에서 막힌 이유가 요청 형식이 아니라 권한)
    await page.request.post(req.url(), {
      headers: { 'next-action': req.headers()['next-action'], 'content-type': req.headers()['content-type'], accept: 'text/x-component' },
      data: req.postDataBuffer() ?? '',
    });
    await page.reload();
    const again = page.getByTestId('admin-entry').filter({ hasText: '옆 연구실' });
    await expect(again).toContainText('숨김');
    await again.getByRole('button', { name: '다시 보이기' }).click();
    await expect(again).not.toContainText('숨김');
    await guest.context.close();
  });

  test('로그아웃', async ({ browser }) => {
    // 저장된 세션을 쓰지 않고 새로 로그인한 뒤 로그아웃 (다른 테스트의 세션에 영향 없게)
    const context = await browser.newContext({ baseURL: 'http://localhost:3000', storageState: NO_AUTH, extraHTTPHeaders: { 'x-forwarded-for': randomIp() } });
    const page = await context.newPage();
    await page.goto('/admin/login');
    await page.getByLabel('아이디').fill(ADMIN.username);
    await page.getByLabel('비밀번호').fill(ADMIN.password);
    await page.getByRole('button', { name: '로그인' }).click();
    await page.waitForURL(/\/admin$/);
    await page.getByRole('button', { name: '로그아웃' }).click();
    await page.waitForURL(/\/admin\/login/);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login/);
    await context.close();
  });
});

import { NO_AUTH, clearInbox, entryItem, expect, inbox, postGuestbook, randomIp, test } from './helpers';

test.use({ storageState: NO_AUTH });

test.describe('방명록', () => {
  test('⑨ 더 보기: 10개씩 불러오고, 관리자가 숨긴 글은 보이지 않는다', async ({ page }) => {
    await page.goto('/guestbook');
    const items = page.locator('ol[aria-busy] > li');
    await expect(items).toHaveCount(10);
    const heading = await page.locator('h2.kicker').first().textContent();
    const total = Number(/(\d+)개의 글/.exec(heading ?? '')?.[1]);
    expect(total).toBeGreaterThan(10);

    await page.getByRole('button', { name: '더 보기' }).click();
    await expect(items).toHaveCount(total);
    await expect(page.getByRole('button', { name: '더 보기' })).toHaveCount(0);
    await expect(page.getByText('광고봇')).toHaveCount(0);
    // ⑪ 주인장 답글
    await expect(entryItem(page, '같은 과 동기').getByText('주인장')).toBeVisible();
  });

  test('글을 남기면 이메일 · 웹훅 알림이 온다 → ⑩ 비밀번호로 수정 · 삭제', async ({ page, request }) => {
    await clearInbox(request);
    const name = `테스터${Date.now() % 100000}`;
    await postGuestbook(page, { name, message: '자동 테스트로 남기는 글입니다.', password: 'pw-5678' });
    const entry = entryItem(page, name);
    await expect(entry).toBeVisible();

    // 알림 (응답을 보낸 뒤 after()로 보내므로 잠깐 기다린다)
    await expect.poll(async () => (await inbox(request)).map((m) => m.kind).sort(), { timeout: 15_000 }).toEqual(['email', 'webhook']);
    const items = await inbox(request);
    const mail = items.find((m) => m.kind === 'email');
    const hook = items.find((m) => m.kind === 'webhook');
    if (mail?.kind !== 'email' || hook?.kind !== 'webhook') throw new Error('알림이 오지 않았습니다');
    expect(mail.subject).toBe(`[포트폴리오] 새 방명록: ${name}`);
    expect(mail.to).toContain('owner@example.com');
    expect(mail.text).toContain('자동 테스트로 남기는 글입니다.');
    expect(mail.text).toContain('/admin/guestbook?filter=new');
    expect(hook.body).toMatchObject({ title: '새 방명록이 등록되었어요', body: '자동 테스트로 남기는 글입니다.' });

    // 틀린 비밀번호로 수정 → 거절
    await entry.getByRole('button', { name: '수정' }).click();
    await entry.locator('textarea[name="message"]').fill('수정한 내용입니다.');
    await entry.locator('input[name="password"]').fill('wrong-password');
    await entry.getByRole('button', { name: '저장' }).click();
    await expect(entry.getByRole('alert')).toContainText('비밀번호');
    await expect(entry.locator('p').filter({ hasText: '자동 테스트로 남기는 글입니다.' })).toBeVisible();

    // 맞는 비밀번호 → 수정됨
    await entry.locator('input[name="password"]').fill('pw-5678');
    await entry.getByRole('button', { name: '저장' }).click();
    await expect(entry).toContainText('수정한 내용입니다.');
    await expect(entry).toContainText('(수정됨)');
    await page.reload();
    await expect(entryItem(page, name)).toContainText('수정한 내용입니다.');

    // 삭제
    const again = entryItem(page, name);
    await again.getByRole('button', { name: '삭제' }).click();
    await again.locator('input[name="password"]').fill('pw-5678');
    await again.locator('form').getByRole('button', { name: '삭제' }).click();
    await expect(entryItem(page, name)).toHaveCount(0);
    await page.reload();
    await expect(entryItem(page, name)).toHaveCount(0);
  });

  test('HTML · 멘션을 넣어도 글자로만 보이고 실행되지 않는다', async ({ page, request }) => {
    await clearInbox(request);
    let dialogOpened = false;
    page.on('dialog', async (d) => {
      dialogOpened = true;
      await d.dismiss();
    });
    const name = `XSS${Date.now() % 100000}`;
    const payload = '<img src=x onerror=alert(1)> <script>alert(2)</script> @everyone';
    await postGuestbook(page, { name, message: payload, password: 'pw-5678' });
    const entry = entryItem(page, name);
    await expect(entry.locator('p').filter({ hasText: '<img src=x onerror=alert(1)>' })).toBeVisible();
    await expect(entry.locator('img')).toHaveCount(0);
    expect(dialogOpened).toBe(false);

    await expect.poll(async () => (await inbox(request)).length, { timeout: 15_000 }).toBe(2);
    const mail = (await inbox(request)).find((m) => m.kind === 'email');
    if (mail?.kind !== 'email') throw new Error('메일이 오지 않았습니다');
    expect(mail.html).not.toContain('<img src=x');
    expect(mail.html).toContain('&lt;img src=x onerror=alert(1)&gt;');

    // 정리
    await entry.getByRole('button', { name: '삭제' }).click();
    await entry.locator('input[name="password"]').fill('pw-5678');
    await entry.locator('form').getByRole('button', { name: '삭제' }).click();
    await expect(entryItem(page, name)).toHaveCount(0);
  });

  test('입력 검증과 도배 방지 (10분에 3개)', async ({ browser }) => {
    // 같은 IP로 연달아 작성
    const context = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': randomIp() }, storageState: NO_AUTH });
    const page = await context.newPage();
    await page.goto('/guestbook');
    await page.getByRole('button', { name: '남기기' }).click();
    await expect(page.locator('#gb-name')).toHaveAttribute('aria-invalid', 'true');

    const names: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const name = `도배${i}-${Date.now() % 10000}`;
      names.push(name);
      await postGuestbook(page, { name, message: `연속 작성 ${i}`, password: 'pw-5678' });
    }
    await page.locator('#gb-name').fill('도배3');
    await page.locator('#gb-password').fill('pw-5678');
    await page.locator('#gb-message').fill('네 번째 글');
    await page.getByRole('button', { name: '남기기' }).click();
    await expect(page.getByText('10분에 3개까지')).toBeVisible();
    // 실패해도 입력한 내용은 남아 있다
    await expect(page.locator('#gb-message')).toHaveValue('네 번째 글');

    // 정리 (다른 IP로 삭제 · 작성자 비밀번호 사용)
    for (const name of names) {
      const entry = entryItem(page, name);
      await entry.getByRole('button', { name: '삭제' }).click();
      await entry.locator('input[name="password"]').fill('pw-5678');
      await entry.locator('form').getByRole('button', { name: '삭제' }).click();
      await expect(entryItem(page, name)).toHaveCount(0);
    }
    await context.close();
  });
});

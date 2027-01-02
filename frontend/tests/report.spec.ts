import { test, expect, type Page } from '@playwright/test';

async function start(page: Page) {
  const start = page.getByText('내 결과지 확인하기');
  await expect(start).toBeDisabled();
  await page.getByLabel(/만 19/).check();
  await expect(start).toBeDisabled();
  await page.getByLabel(/동의해요/).check();
  await start.click();
}

for (const [width, height] of [[1366, 900], [834, 1194], [1194, 834], [390, 844]]) {
  test(`결과지 한 건 확인·수정·종료 ${width}×${height}`, async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, viewport: { width, height }, hasTouch: width < 1300 });
    const sent: string[] = [];
    page.on('request', r => { if (r.method() !== 'GET' || r.url().includes('/api/')) sent.push(r.url()); });
    await page.goto('/#exercise');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('인바디 결과지 확인');
    await expect(page.getByText(/체성분 없이|운동 상담 시작|운동계획|기록 보기|다음 주/)).toHaveCount(0);
    await page.getByText('결과지가 없거나 양식이 달라요').click();
    await expect(page.getByText(/다른 기종, 써멀/)).toBeVisible();
    await expect(page.locator('input[type=file]')).toHaveCount(0);
    await page.getByText('119 긴급 안내').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('가슴 압박감');
    await expect(dialog).toContainText('한쪽 팔');
    await expect(dialog).toContainText('말이 어눌');
    await expect(dialog).toContainText('방금 사라져도');
    await expect(dialog).toContainText('운동 중 실신');
    await expect(dialog.getByRole('link')).toHaveAttribute('href', 'tel:119');
    await page.getByText('안내 닫기').click();
    await start(page);
    const action = page.getByRole('button', { name: /확인하고 설명 보기/ });
    const field = (label: string) => page.getByLabel(label, { exact: true });
    const check = (label: string) => field(label + ' 대조 완료');
    await expect(action).toBeDisabled();
    await field('측정일').fill('2025-01-05');
    await page.getByLabel(/기종과 상단/).check();
    await expect(action).toBeDisabled();
    for (const [label, value] of [['체중', '72.0'], ['골격근량', '28.0'], ['체지방량', '18.0'], ['체지방률', '24.0']]) {
      await field(label + ' 값').fill(value);
    }
    await expect(check('체중')).toBeDisabled();
    await expect(action).toBeDisabled();
    await expect(page.getByRole('alert')).toContainText('맞지 않아요');
    await check('골격근량').check();
    await action.click();
    await expect(page.locator('.summary')).toContainText('28.0 kg');
    await expect(page.locator('.summary')).not.toContainText('24.0');
    await page.getByText('결과지 입력 수정').click();
    await field('체지방률 값').fill('25.0');
    await expect(check('골격근량')).toBeChecked();
    await expect(check('체지방률')).not.toBeChecked();
    await field('체중 단위').selectOption('lb');
    await expect(page.getByRole('alert')).toContainText('kg');
    await expect(check('체중')).toBeDisabled();
    await field('체중 단위').selectOption('kg');
    for (const label of ['체중','체지방량','체지방률']) await check(label).check();
    await page.getByText('이 결과지의 정정 내역').click();
    await expect(page.getByText(/24.0 → 25.0/)).toBeVisible();
    if (width < 1300) await action.tap();
    else await action.press('Enter');
    const summary = page.locator('.summary');
    await expect(summary).toContainText('25.0 %');
    await expect(summary).toContainText('72.0 kg');
    await expect(page.locator('body')).not.toContainText('PDF 받기');
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', width);
    await page.getByText('결과지 입력 수정').click();
    await expect(summary).toHaveCount(0);
    await field('골격근량 값').fill('29.00');
    await expect(check('골격근량')).not.toBeChecked();
    await check('골격근량').check();
    await action.click();
    await expect(summary).toContainText('29.00 kg');
    await page.getByRole('button', { name: '마치고 입력 지우기' }).click();
    await start(page);
    await expect(field('체중 값')).toHaveValue('');
    await expect(field('측정일')).toHaveValue('');
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', width);
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
    expect(sent).toEqual([]);
    await page.close();
  });
}

for (const [weight, fat, percent] of [['59.1','21.5','36.3'], ['60.1','18.1','30.2'], ['72','18','24']]) {
  test('표시 정밀도에 따라 구간이 겹치면 인쇄값 유지 ' + percent, async ({ page }) => {
    await page.goto('/');
    await start(page);
    await page.getByLabel('측정일', { exact: true }).fill('2025-01-05');
    await page.getByLabel(/기종과 상단/).check();
    for (const [label, raw] of [['체중',weight],['체지방량',fat],['체지방률',percent]]) {
      await page.getByLabel(label + ' 값').fill(raw);
      await page.getByLabel(label + ' 대조 완료').check();
    }
    await page.getByText(/확인하고 설명 보기/).click();
    await expect(page.locator('.summary')).toContainText(percent + ' %');
  });
}

test('미래일·잘못된 수치와 제지방량 상충은 대조할 수 없다', async ({ page }) => {
  await page.goto('/');
  await start(page);
  await page.getByLabel('측정일', { exact: true }).fill('2099-01-05');
  await expect(page.getByLabel(/기종과 상단/)).toBeDisabled();
  for (const raw of ['1e2','0','-1','1.','1,3']) {
    await page.getByLabel('체중 값').fill(raw);
    await expect(page.getByLabel('체중 대조 완료')).toBeDisabled();
  }
  await page.getByLabel('체중 값').fill('72');
  await page.getByLabel('골격근량 값').fill('60');
  await page.getByLabel('체지방률 값').fill('25');
  await expect(page.getByLabel('골격근량 대조 완료')).toBeDisabled();
  await expect(page.getByRole('button', { name: /확인하고 설명 보기/ })).toBeDisabled();
});

test('긴 소수를 유효한 접두사로 줄이지 않고 네 지표의 동시 성립 여부를 확인한다', async ({ page }) => {
  await page.goto('/');
  await start(page);
  const percent = page.getByLabel('체지방률 값');
  await percent.fill('100.0001');
  await expect(percent).toHaveValue('100.0001');
  await expect(page.getByLabel('체지방률 대조 완료')).toBeDisabled();
  await percent.fill('25.2');
  await page.getByLabel('체중 값').fill('72');
  await page.getByLabel('체지방량 값').fill('18.0');
  await page.getByLabel('골격근량 값').fill('54.2');
  await expect(page.getByRole('alert')).toContainText('맞지 않아요');
  await expect(page.getByLabel('골격근량 대조 완료')).toBeDisabled();
  await page.getByLabel('골격근량 값').fill('53.5');
  await expect(page.getByLabel('골격근량 대조 완료')).toBeEnabled();
});

test('체중이 없어도 비율·지방량과 골격근량이 상충하면 확인을 보류한다', async ({ page }) => {
  await page.goto('/');
  await start(page);
  await page.getByLabel('체지방률 값').fill('50.0');
  await page.getByLabel('체지방량 값').fill('18.0');
  await page.getByLabel('골격근량 값').fill('28.0');
  await expect(page.getByRole('alert')).toContainText('맞지 않아요');
  await expect(page.getByLabel('체중 값')).toHaveValue('');
  for (const label of ['골격근량','체지방률','체지방량']) {
    await expect(page.getByLabel(label + ' 대조 완료')).toBeDisabled();
  }
});

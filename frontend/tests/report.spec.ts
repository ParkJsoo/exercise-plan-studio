import { test, expect } from '@playwright/test';

for (const [width, height] of [[1366, 900], [834, 1194], [1194, 834], [390, 844]]) {
  test(`결과지 한 건 확인·수정·종료 ${width}×${height}`, async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, viewport: { width, height }, hasTouch: width < 1300 });
    const sent: string[] = [];
    page.on('request', r => { if (r.method() !== 'GET' || r.url().includes('/api/')) sent.push(r.url()); });
    await page.goto('/#exercise');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('인바디 결과지 확인');
    await expect(page.getByText(/체성분 없이|운동 상담 시작|운동계획|기록 보기|다음 주/)).toHaveCount(0);
    const action = page.getByRole('button', { name: '확인하고 설명 보기' });
    const field = (label: string) => page.getByLabel(label, { exact: true });
    const box = page.getByRole('checkbox');
    await expect(action).toBeDisabled();
    await field('측정일').fill('2026-01-05');
    await expect(action).toBeDisabled();
    for (const [label, value] of [['체중', '72'], ['골격근량', '28'], ['체지방량', '18'], ['체지방률', '24']]) {
      await field(label + ' 값').fill(value);
    }
    await box.check();
    await expect(action).toBeDisabled();
    await expect(page.getByRole('alert')).toContainText('맞지 않아요');
    await field('체지방률 값').fill('25');
    await expect(box).not.toBeChecked();
    await field('체중 단위').selectOption('lb');
    await expect(page.getByRole('alert')).toContainText('kg');
    await field('체중 단위').selectOption('kg');
    await box.check();
    if (width < 1300) await action.tap();
    else await action.click();
    const summary = page.locator('.summary');
    await expect(summary).toContainText('골격근량');
    await expect(summary).toContainText('25 %');
    await expect(page.locator('body')).not.toContainText('PDF 받기');
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', width);
    await page.getByRole('button', { name: '결과지 입력 수정' }).click();
    await expect(summary).toHaveCount(0);
    await expect(action).toBeDisabled();
    await expect(field('체중 값')).toHaveValue('72');
    await field('골격근량 값').fill('29');
    await box.check();
    await action.click();
    await expect(summary).toContainText('29 kg');
    await page.getByRole('button', { name: '마치고 입력 지우기' }).click();
    await expect(field('체중 값')).toHaveValue('');
    await expect(field('측정일')).toHaveValue('');
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', width);
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
    expect(sent).toEqual([]);
    await page.close();
  });
}

test('표시 반올림이 가능한 차이를 오류로 처리하지 않고 인쇄값을 유지한다', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('측정일', { exact: true }).fill('2026-01-05');
  await page.getByLabel('체중 값').fill('60.1');
  await page.getByLabel('체지방량 값').fill('18.1');
  await page.getByLabel('체지방률 값').fill('30.2');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: '확인하고 설명 보기' }).click();
  await expect(page.locator('.summary')).toContainText('30.2 %');
});

test('체지방량이 비어도 골격근량이 제지방량보다 크면 확인을 막는다', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('측정일', { exact: true }).fill('2026-01-05');
  await page.getByLabel('체중 값').fill('72');
  await page.getByLabel('골격근량 값').fill('60');
  await page.getByLabel('체지방률 값').fill('25');
  await page.getByRole('checkbox').check();
  await expect(page.getByRole('button', { name: '확인하고 설명 보기' })).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText('맞지 않아요');
});

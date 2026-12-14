import { test, expect } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { readFile } from 'node:fs/promises';

test.use({ isMobile: true, hasTouch: true, acceptDownloads: true });

for (const width of [390, 820]) {
  test(width + 'px 터치 모사 · 시간 초과를 수정하고 확정한 2주 계획을 PDF로 받는다', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const tap = (name: string) => button(name).tap();
    const field = (name: string) => page.getByLabel(name, { exact: true });
    const checkWidth = async () => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    };

    await page.goto('/');
    await tap('케이스로 계획 만들기');
    await field('실제 나이').fill('35');
    await tap('2회');
    await tap('30분');
    await field('운동 경험·수행 가능한 동작').fill('걷기와 맨몸 스쿼트 경험');
    await field('현재 활동·확인한 기능').fill('출퇴근 걷기 주 3회 20분');
    await page.getByRole('checkbox', { name: '맨몸', exact: true }).check();
    const start = '2026-12-14';
    for (const [label, value] of [
      ['기본 정보·환경', '실내 맨몸 운동 가능'], ['현재 증상·건강 확인', '현재 증상 없음'], ['운동 제한', ''],
    ]) {
      await field('확인 상태 · ' + label).selectOption(value ? 'confirmed' : 'not_applicable');
      if (value) await field('내용 · ' + label).fill(value);
      await field('출처 · ' + label).fill('교육용 합성 사례');
      await field('확인일 · ' + label).fill(start);
    }
    await tap('계획 준비');
    await field('계획 시작일').fill(start);
    await field('계획 기간 (주)').fill('2');
    await tap('초안 구성하기');

    await field('5번 걷기 시간 (분)').fill('25');
    await tap('검토·확정');
    await tap('현재 계획 재검토');
    await expect(page.getByText('회당 시간 제한 초과', { exact: true })).toBeVisible();
    await expect(button('회원용 계획 확정')).toBeDisabled();
    await tap('계획·대안');
    await tap('세션 대안');
    await field('단축 후 목표 시간 (분 이하)').fill('30');
    await tap('운동 시간 부족');
    await tap('대안 찾기');
    const choice = page.locator('.alternative-card');
    await expect(choice).toContainText('6세트 유지');
    await expect(choice).toContainText('17분 6초');
    await checkWidth();
    await tap('적용하고 검토로 이동');
    await expect(page.getByText('확인한 명시 조건에서 충돌 없음', { exact: true })).toBeVisible();
    await field('계획 확인자').fill('교육용 합성 사례');
    await page.getByRole('checkbox', { name: /실행량·제한·부하/ }).tap();
    await tap('회원용 계획 확정');
    await expect(page.locator('.member-output')).toContainText('17분 6초');
    await checkWidth();
    const ready = page.waitForEvent('download');
    await tap('PDF 파일 받기');
    const download = await ready;
    expect(await download.failure()).toBeNull();
    expect(download.suggestedFilename()).toContain(start);
    const pdf = await PDFDocument.load(await readFile(await download.path()));
    expect(pdf.getPageCount()).toBe(5);
  });
}

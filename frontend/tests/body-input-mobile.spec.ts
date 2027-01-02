import { expect, test, type Page } from '@playwright/test';
import { parseReading } from '../src/studio/bodyReader';

const phoneUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';

async function openBodyInput(page: Page) {
  await page.goto('/');
  await expect(page.locator('.body-input')).toBeVisible();
}
async function syntheticImage(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 900; canvas.height = 650;
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'white'; context.fillRect(0, 0, 900, 650); context.fillStyle = 'black'; context.font = '36px sans-serif';
    ['SYNTHETIC RESULT', 'Date 2026-12-11', 'Weight 72.3 kg', 'Body Fat 23.8 %'].forEach((line, i) => context.fillText(line, 40, 90 + i * 110));
    return canvas.toDataURL('image/png').split(',')[1];
  });
  return { name: 'synthetic-mobile.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}

function syntheticPdf(): Buffer {
  const content = 'BT /F1 20 Tf 40 160 Td (SYNTHETIC RESULT) Tj 0 -40 Td (Weight 72.3 kg) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 240] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n'; const offsets = [0];
  for (let index = 0; index < objects.length; index++) { offsets.push(pdf.length); pdf += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`; }
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}

for (const width of [360, 390]) {
  test(`체성분 ${width}px: 원본 확대·왕복·회전·수기 확인, 자동 전송 없음`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 844 }, userAgent: phoneUA, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const readings: string[] = [];
    page.on('request', request => { if (request.url().includes('/api/v1/body-input/read')) readings.push(request.url()); });
    await openBodyInput(page);
    await expect(page.getByText('이 기기에서는 결과지를 보면서 수치를 직접 입력해 주세요.', { exact: true })).toBeVisible();
    await page.getByLabel('결과지 선택', { exact: true }).setInputFiles(await syntheticImage(page));
    await expect(page.getByRole('region', { name: '결과지 원본 대조', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: '체성분 확인값 입력', exact: true })).toBeHidden();
    await expect(page.getByRole('button', { name: '결과지에서 값 읽기', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: '원본 확대', exact: true }).click();
    await page.getByRole('button', { name: '원본 확대', exact: true }).click();
    await expect(page.locator('.body-zoom-controls output')).toHaveText('200%');
    const dimensions = await page.locator('.body-image-viewport').evaluate(element => ({ scroll: element.scrollWidth, client: element.clientWidth }));
    expect(dimensions.scroll).toBeGreaterThan(dimensions.client * 1.9);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    if (width === 390) await page.locator('.body-input').screenshot({ path: '../.cache/body-mobile-source.png' });
    await page.getByRole('button', { name: '확인값으로 돌아가기', exact: true }).click();
    await page.getByLabel('측정일', { exact: true }).fill('2026-12-11');
    await page.getByLabel('체중 값', { exact: true }).fill('72.3');
    await page.getByLabel('체중 원본 위치', { exact: true }).fill('1페이지 Weight 행');
    await page.getByRole('button', { name: '체중 원본 대조', exact: true }).click();
    await expect(page.locator('.body-zoom-controls output')).toHaveText('200%');
    await page.getByRole('button', { name: '확인값으로 돌아가기', exact: true }).click();
    await expect(page.getByLabel('체중 값', { exact: true })).toHaveValue('72.3');
    await expect(page.locator('.body-values-pane fieldset').filter({ has: page.getByLabel('체중 값', { exact: true }) })).toBeFocused();
    await page.setViewportSize({ width: 844, height: width });
    await expect(page.getByLabel('체중 값', { exact: true })).toHaveValue('72.3');
    await expect(page.getByRole('region', { name: '결과지 원본 대조', exact: true })).toBeVisible();
    await page.setViewportSize({ width, height: 844 });
    await expect(page.getByLabel('체중 값', { exact: true })).toHaveValue('72.3');
    await page.getByRole('checkbox', { name: /한 측정일의 지표명/ }).check();
    await page.getByRole('button', { name: '확인하고 설명 보기', exact: true }).click();
    await expect(page.locator('.body-source-pane')).toBeHidden();
    await expect(page.getByText(/2026-12-11 · 1개 항목 확인/)).toBeVisible();
    expect(readings).toHaveLength(0);
    await context.close();
  });
}

test('미지원 HEIC는 기존 확인 입력과 원본을 보존하고 변환 안내를 표시한다', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: phoneUA, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await openBodyInput(page);
  await page.getByLabel('결과지 선택', { exact: true }).setInputFiles(await syntheticImage(page));
  const original = await page.locator('.body-image-viewport img').getAttribute('src');
  await page.getByRole('button', { name: '확인값으로 돌아가기', exact: true }).click();
  await page.getByLabel('체중 값', { exact: true }).fill('72.3');
  await page.getByLabel('결과지 선택', { exact: true }).setInputFiles({ name: 'synthetic.heic', mimeType: 'image/heic', buffer: Buffer.from('unsupported synthetic format') });
  await expect(page.getByText(/HEIC·HEIF 사진은 현재 지원하지 않습니다/)).toBeVisible();
  await expect(page.getByLabel('체중 값', { exact: true })).toHaveValue('72.3');
  expect(await page.locator('.body-image-viewport img').getAttribute('src')).toBe(original);
  await context.close();
});

test('모바일 PDF는 로컬 원본 별도 뷰어 경로와 수기 입력 왕복을 제공한다', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: phoneUA, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await openBodyInput(page);
  // UI contract only: actual iOS/Android PDF rendering is not validated by a Chromium viewport.
  await page.getByLabel('결과지 선택', { exact: true }).setInputFiles({ name: 'synthetic.pdf', mimeType: 'application/pdf', buffer: syntheticPdf() });
  await expect(page.getByRole('link', { name: '원본 PDF 크게 보기 (새 탭)', exact: true })).toHaveAttribute('href', /^blob:/);
  await expect(page.getByRole('link', { name: '원본 PDF 크게 보기 (새 탭)', exact: true })).toHaveAttribute('target', '_blank');
  await page.getByRole('button', { name: '확인값으로 돌아가기', exact: true }).click();
  await page.getByLabel('체중 값', { exact: true }).fill('72.3');
  await page.getByRole('button', { name: '체중 원본 대조', exact: true }).click();
  await expect(page.getByRole('link', { name: '원본 PDF 크게 보기 (새 탭)', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '확인값으로 돌아가기', exact: true }).click();
  await expect(page.getByLabel('체중 값', { exact: true })).toHaveValue('72.3');
  await context.close();
});

async function localReaderInput(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { value: 'MacIntel' });
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 0 });
  });
  await openBodyInput(page);
  await page.getByLabel('결과지 선택', { exact: true }).setInputFiles(await syntheticImage(page));
}

function readingCandidate(metric: string, value: number, unit: string) {
  return { metric, label: metric, value, unit, page: 1, region: [.1,.2,.3,.025], reading: `${metric} ${value} ${unit}` };
}

test('여러 측정일에서는 읽은 후보로 서로 다른 날짜의 입력을 자동으로 섞지 않는다', async ({ page }) => {
  const weight = readingCandidate('weight', 72.3, 'kg');
  const fatPercent = readingCandidate('fatPercent', 23.8, '%');
  let mixed = false;
  await page.route('**/api/v1/body-input/read', route => route.fulfill({ json: {
    candidates: mixed ? [weight, fatPercent, readingCandidate('weight', 158.1, 'lb')] : [weight],
    dates: mixed ? ['2026-12-09','2026-12-11'] : ['2026-12-11'],
    confirmed: false,
  } }));
  await localReaderInput(page);
  const read = page.getByRole('button', { name: '결과지에서 값 읽기', exact: true });
  const weightInput = page.getByLabel('체중 값', { exact: true });
  const fatInput = page.getByLabel('체지방률 값', { exact: true });
  const date = page.getByLabel('측정일', { exact: true });
  await read.click();
  await expect(weightInput).toHaveValue('72.3');
  await expect(date).toHaveValue('2026-12-11');
  mixed = true;
  await read.click();
  await expect(page.getByRole('alert')).toContainText('하루치 자료를 다시 첨부하거나');
  await expect(date).toHaveValue('');
  await expect(weightInput).toHaveValue('');
  await expect(fatInput).toHaveValue('');
  await expect(page.getByText('읽힌 후보:', { exact: false })).toHaveCount(3);
  await expect(page.getByRole('button', { name: /^이 후보 선택/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '확인하고 설명 보기', exact: true })).toBeDisabled();
});

test('재읽기 결과가 바뀌거나 없을 때 수기 수정·선택·제외한 지표는 유지한다', async ({ page }) => {
  let attempt = 0;
  await page.route('**/api/v1/body-input/read', route => {
    attempt++;
    return route.fulfill({ json: {
      dates: attempt === 1 ? [] : ['2026-12-13'],
      confirmed: false,
      candidates: attempt === 3 ? [] : [
        readingCandidate('weight', attempt === 1 ? 72.3 : 73.9, 'kg'),
        readingCandidate('height', 172, 'cm'),
        readingCandidate('fatMass', attempt === 1 ? 17.2 : 17.8, 'kg'),
        ...[23.8, 24.1].map(value => readingCandidate('fatPercent', value, '%')),
      ],
    } });
  });
  await localReaderInput(page);
  const read = page.getByRole('button', { name: '결과지에서 값 읽기', exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  await read.click();
  const summary = page.getByText(/자동 읽기로 찾지 못한 지표/);
  await expect(summary).toContainText('골격근량');
  await expect(summary).not.toContainText('체지방률');
  await expect(summary).toContainText('측정일을 읽지 못했습니다');
  await expect(field('체중 값')).toHaveValue('72.3');
  await expect(field('키 값')).toHaveValue('172');
  await field('체중 값').fill('72.8');
  await field('체중 원본 위치').fill('직접 대조한 1쪽 체중 행');
  await field('측정일').fill('2026-12-13');
  await field('키 값').fill('');
  await page.getByRole('button', { name: '이 후보 선택 (24.1 %)', exact: true }).click();
  await read.click();
  await expect(field('체지방량 값')).toHaveValue('17.8');
  await expect(summary).not.toContainText('측정일을 읽지 못했습니다');
  await read.click();
  await expect(summary).toHaveCount(0);
  await expect(page.getByText(/지표·값·단위를 읽지 못했습니다/)).toBeVisible();
  await expect(field('체중 값')).toHaveValue('72.8');
  await expect(field('체중 원본 위치')).toHaveValue('직접 대조한 1쪽 체중 행');
  await expect(field('측정일')).toHaveValue('2026-12-13');
  await expect(field('체지방률 값')).toHaveValue('24.1');
  await expect(field('키 값')).toHaveValue('');
  await expect(field('체지방량 값')).toHaveValue('');
  await expect(page.getByText(/확인값 사용 중/)).toHaveCount(0);
});

test('자동 읽기의 빈 지표를 수기 값과 구분하고 원본을 교체하면 안내를 지운다', async ({ page }) => {
  const candidates = [readingCandidate('height', 67.9, 'in'), readingCandidate('fatPercent', 23.5, '%')];
  await page.route('**/api/v1/body-input/read', route => route.fulfill({ json: {
    candidates, dates: ['2026-11-23'], confirmed: false,
  } }));
  await localReaderInput(page);
  const read = page.getByRole('button', { name: '결과지에서 값 읽기' });
  await read.click();
  const summary = page.getByText(/자동 읽기로 찾지 못한 지표/);
  await expect(summary).toContainText('체중, 골격근량, 체지방량');
  const weight = page.getByLabel('체중 값', { exact: true });
  await expect(weight).toHaveValue('');
  await page.getByLabel('체중 단위', { exact: true }).selectOption('lb');
  await weight.fill('142.9');
  await read.click();
  await expect(summary).toContainText('체중, 골격근량, 체지방량');
  await expect(weight).toHaveValue('142.9');
  await expect(page.getByLabel('체중 단위', { exact: true })).toHaveValue('lb');
  await expect(page.getByRole('button', { name: '확인하고 설명 보기' })).toBeDisabled();
  page.once('dialog', dialog => dialog.accept());
  await page.getByLabel('결과지 선택', { exact: true }).setInputFiles(await syntheticImage(page));
  await expect(summary).toHaveCount(0);
  await expect(weight).toHaveValue('');
});

test('원본 수정으로 날짜나 단위가 바뀌면 수기 수치와 OCR 후보의 출처를 구분한다', async ({ page }) => {
  await page.route('**/api/v1/body-input/read', route => route.fulfill({ json: {
    dates: ['2026-12-11'], confirmed: false, candidates: [
      readingCandidate('weight', 72.3, 'kg'),
      readingCandidate('height', 172, 'cm'),
      readingCandidate('fatMass', 16.2, 'kg'),
      ...[23.8, 24.1].map(value => readingCandidate('fatPercent', value, '%')),
    ],
  } }));
  await localReaderInput(page);
  const read = page.getByRole('button', { name: '결과지에서 값 읽기', exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  await read.click();
  await expect(field('체중 값')).toHaveValue('72.3');
  await field('체중 단위').selectOption('lb');
  await expect(field('체중 값')).toHaveValue('');
  await expect(page.getByText(/수치를 다시 입력하세요/)).toBeVisible();
  await field('키 원본 위치').fill('직접 대조한 키 위치');
  await field('체지방량 값').fill('16.9');
  await page.getByRole('button', { name: '이 후보 선택 (24.1 %)', exact: true }).click();
  await field('측정일').fill('2026-12-12');
  await expect(page.getByRole('alert')).toContainText('직접 입력한 측정일과 읽은 날짜');
  await expect(page.getByRole('button', { name: /^이 후보 선택/ })).toHaveCount(0);
  await expect(field('키 값')).toHaveValue('');
  await expect(field('키 원본 위치')).toHaveValue('직접 대조한 키 위치');
  await expect(field('체지방률 값')).toHaveValue('');
  await expect(field('체지방량 값')).toHaveValue('16.9');
  await expect(field('체지방량 원본 위치')).toHaveValue('');
  await read.click();
  await expect(page.getByText(/읽은 값은 아직 미확인/)).toBeVisible();
  await expect(field('측정일')).toHaveValue('2026-12-12');
  await expect(field('키 값')).toHaveValue('');
  await field('체지방량 원본 위치').fill('12일의 체지방량 측정 행');
  const checked = page.getByRole('checkbox', { name: /한 측정일의 지표명/ });
  const confirm = page.getByRole('button', { name: '확인하고 설명 보기', exact: true });
  await checked.check();
  await confirm.click();
  await expect(page.getByText(/2026-12-12 · 1개 항목 확인/)).toBeVisible();
  await page.getByRole('button',{name:'결과지 입력 수정'}).click();
  await expect(checked).not.toBeChecked();
  await expect(confirm).toBeDisabled();
});

test('그래프의 현재 측정값을 대조하고 재시도에서 구분되지 않는 후보는 지운다', async ({ page }) => {
  let found = true;
  await page.route('**/api/v1/body-input/read', route => route.fulfill({ json: {
    layout: 'graph', dates: ['2025-08-17'], confirmed: false,
    candidates: found ? [readingCandidate('height', 168, 'cm'), readingCandidate('weight', 62.7, 'kg'),
      readingCandidate('skeletalMuscle', 26.3, 'kg'), readingCandidate('fatMass', 18.3, 'kg'),
      readingCandidate('fatPercent', 29.2, '%')] : [],
  } }));
  await localReaderInput(page);
  const read = page.getByRole('button', { name: '결과지에서 값 읽기' });
  await read.click();
  await expect(page.getByText(/그래프 막대 끝에서 확인/)).toBeVisible();
  await expect(page.getByLabel('측정일', { exact: true })).toHaveValue('2025-08-17');
  await expect(page.getByLabel('골격근량 값')).toHaveValue('26.3');
  await expect(page.getByLabel('체지방률 단위')).toHaveValue('%');
  await expect(page.getByRole('button', { name: '확인하고 설명 보기' })).toBeDisabled();
  await page.getByLabel('골격근량 원본 위치').fill('그래프 행');
  found = false;
  await read.click();
  await expect(page.getByText(/현재 검사 수치를 구분하지 못했습니다/)).toBeVisible();
  await expect(page.getByLabel('골격근량 값')).toHaveValue('');
  await expect(page.getByLabel('골격근량 원본 위치')).toHaveValue('그래프 행');
  await expect(page.getByText(/그래프 막대 끝에서 확인/)).toHaveCount(0);
});

test('잘못된 읽기 응답 전체를 거절하고 같은 원본으로 재시도할 때 수기 입력을 보존한다', async ({ page }) => {
  const good = readingCandidate('weight', 72, 'kg');
  let attempt = 0;
  await page.route('**/api/v1/body-input/read', route => route.fulfill({ json: {
    dates: ['2026-01-01'], confirmed: false,
    candidates: ++attempt === 1 ? [good, { ...good, region: null }] : [good],
  } }));
  await localReaderInput(page);
  const height = page.getByLabel('키 값', { exact: true });
  const weight = page.getByLabel('체중 값', { exact: true });
  await height.fill('170');
  const read = page.getByRole('button', { name: '결과지에서 값 읽기', exact: true });
  await read.click();
  await expect(page.getByText(/읽은 결과의 형식을/)).toBeVisible();
  await expect(weight).toHaveValue('');
  await expect(height).toHaveValue('170');
  await read.click();
  await expect(weight).toHaveValue('72');
  await expect(height).toHaveValue('170');
});

test('결과지 응답을 미확인 자료로 검사하고 수치·단위·날짜·원본 위치 오류를 걸러낸다', () => {
  const candidate = readingCandidate('fatPercent', 25, '%');
  const input = { dates: ['2024-02-29'], candidates: [candidate], confirmed: false };
  expect(parseReading(input).candidates).toEqual([candidate]);
  for (const invalid of [null, [], { ...input, confirmed: true }, { ...input, layout: 'other' },
    { ...input, dates: ['2025-02-29'] }, { ...input, candidates: {} }])
    expect(() => parseReading(invalid)).toThrow();
  for (const invalid of [{ page: 2 }, { metric: 'other' }, { unit: 'kg' }, { value: Infinity }, { value: 101 },
    { reading: {} }, { region: [0, 0] }, { region: [0, 0, 0, 2] }])
    expect(() => parseReading({ ...input, candidates: [{ ...candidate, ...invalid }] })).toThrow();
});

test('같은 파일을 다시 읽어 날짜가 바뀌면 이전에 선택한 값과 새 후보를 섞지 않는다', async ({ page }) => {
  let retry = false;
  await page.route('**/api/v1/body-input/read', route => route.fulfill({ json: {
    confirmed: false,
    dates: [retry ? '2026-12-12' : '2026-12-11'],
    candidates: retry ? [readingCandidate('weight', 75, 'kg')] : [
      readingCandidate('fatMass', 17, 'kg'), readingCandidate('fatMass', 18, 'kg'),
      readingCandidate('height', 170, 'cm'),
    ],
  } }));
  await localReaderInput(page);
  const read = page.getByRole('button', { name: '결과지에서 값 읽기' });
  await read.click();
  await page.getByRole('button', { name: '이 후보 선택 (18 kg)' }).click();
  await page.getByLabel('키 값').fill('171');
  retry = true;
  await read.click();
  await expect(page.getByLabel('측정일', { exact: true })).toHaveValue('2026-12-11');
  await expect(page.getByRole('alert')).toContainText('2026-12-12');
  await expect(page.getByLabel('체지방량 값')).toHaveValue('');
  await expect(page.getByLabel('체중 값')).toHaveValue('');
  await expect(page.getByLabel('키 값')).toHaveValue('171');
  await expect(page.getByLabel('키 원본 위치')).toHaveValue('');
  await expect(page.getByRole('button', { name: '확인하고 설명 보기' })).toBeDisabled();
});

for (const dates of [[], ['2026-12-11', '2026-12-12']]) {
  test(`판독 날짜 상실 후 자동 병합을 중지한다 (중간 날짜 ${dates.length}개)`, async ({ page }) => {
    let attempt = 0;
    await page.route('**/api/v1/body-input/read', route => {
      const first = attempt === 0;
      return route.fulfill({ json: {
        confirmed: false,
        dates: [['2026-12-11'], dates, ['2026-12-12']][attempt++],
        candidates: first ? [readingCandidate('fatMass', 17, 'kg'), readingCandidate('fatMass', 18, 'kg')] :
          [readingCandidate('weight', 75, 'kg')],
      } });
    });
    await localReaderInput(page);
    const read = page.getByRole('button', { name: '결과지에서 값 읽기' });
    await read.click();
    await page.getByRole('button', { name: '이 후보 선택 (18 kg)' }).click();
    await page.getByLabel('키 값').fill('171');
    await read.click();
    await expect(page.getByLabel('측정일', { exact: true })).toHaveValue('');
    await read.click();
    await expect(page.getByLabel('측정일', { exact: true })).toHaveValue('');
    await expect(page.getByLabel('체지방량 값')).toHaveValue('');
    await expect(page.getByLabel('체중 값')).toHaveValue('');
    await expect(page.getByLabel('키 값')).toHaveValue('171');
    await expect(page.getByRole('alert')).toContainText('측정일을 직접');
    await expect(page.getByRole('button', { name: '확인하고 설명 보기' })).toBeDisabled();
  });
}

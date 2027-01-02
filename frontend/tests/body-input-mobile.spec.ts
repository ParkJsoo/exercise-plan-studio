import { execFileSync } from 'node:child_process';
import { expect, test, type Route, type Page } from '@playwright/test';
import { parseReading } from '../src/studio/bodyReader';

const phoneUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';

async function openBodyInput(page: Page) {
  await page.goto('/');
  await page.getByRole('button',{name:'내 결과지로 시작하기'}).click();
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
    await expect(page.getByLabel('측정일',{exact:true})).toBeVisible();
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
    await expect(field(page,'체중 값')).toHaveValue('72.3');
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
    await page.getByRole('button', { name: /결과 해석 보기/ }).click();
    await expect(page.locator('.body-source-pane')).toBeHidden();
    await expect(page.getByRole('heading',{name:'결과 해석',exact:true})).toBeVisible();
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


const identity = { sheet: 'a'.repeat(32), revision: 2, request: 'b'.repeat(32) };
const candidate = (raw: string, unit = 'kg') => ({
  status: 'candidate', raw, unit, source: 'full', region: [.03, .33, .4, .02],
});
function graph() {
  return { layout: 'ko-270s', confirmed: false, stamp: '2025.01.05. 09:20', region: [.45,.08,.14,.02],
    items: { height: candidate('170', 'cm'), weight: candidate('72.0'), skeletalMuscle: candidate('28.0'),
      fatMass: candidate('18.0'), fatPercent: candidate('25.0', '%') } };
}
const reader = '**/api/v1/body-input/read';
async function read(page: Page) {
  const button = page.getByText('결과지에서 값 읽기');
  await button.click();
  await expect(button).toBeEnabled();
}
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
function ids(route: Route) {
  const headers = route.request().headers();
  return { sheet: headers['x-sheet'], revision: Number(headers['x-revision']), request: headers['x-request'] };
}
function reply(route: Route, result: unknown) {
  return route.fulfill({ json: { identity: ids(route), result } });
}

test('서버가 생성한 판독 결과와 OpenAPI의 항목을 브라우저 계약과 대조한다', () => {
  const output = execFileSync('../.venv/bin/python', ['-B', '-c', `
import json, sys
sys.path.insert(0, '..')
from backend.tests.test_body_sheet import sheet
from backend.app.body_input import candidate_values, Reply
from backend.app.main import app
spec = app.openapi()['components']['schemas']
result = candidate_values(sheet())
assert set(result["items"]) == set(spec["Items"]["required"])
print(Reply(identity=dict(sheet="a"*32, revision=2, request="b"*32), result=result).model_dump_json())
`]);
  const data = JSON.parse(output.toString());
  expect(parseReading(data, identity)).toEqual(data.result);
});

test('규격 손상과 낡은 지면·판·요청은 응답 전체를 거부한다', () => {
  const result = graph(), weight = result.items.weight;
  const parse = (result: unknown) => parseReading({ identity, result }, identity);
  expect(parse(result)).toEqual(result);
  for (const bad of [null, [], { ...result, confirmed: true }, { ...result, layout: 'line' },
    { ...result, stamp: '2025.02.29. 12:34' }, { ...result, items: {} }, { ...result, extra: true }]) {
    expect(() => parse(bad)).toThrow();
  }
  for (const change of [{ sheet: 'z' }, { revision: 1 }, { request: 'old' }]) {
    expect(() => parseReading({ identity: { ...identity, ...change }, result }, identity)).toThrow();
  }
  for (const invalid of [{ status: 'conflict' }, { raw: '0.0' }, { raw: 72 }, { raw: '72' }, { unit: 'lb' },
    { source: 'typed' }, { region: [0,0,0,1] }, { region: [.8,.2,.3,.1] }, { region: null }]) {
    expect(() => parse({ ...result, items: { ...result.items, weight: { ...weight, ...invalid } } })).toThrow();
  }
});

test('항목 오류를 따로 표시하고 재판독해도 수기·명시적 삭제·독립 확인을 보존한다', async ({ page }) => {
  let result: unknown = graph();
  await page.route(reader, route => reply(route, result));
  await localReaderInput(page);
  await read(page);
  await expect(field(page, '체중 값')).toHaveValue('72.0');
  await field(page, '체지방량 값').fill('');
  await field(page, '체중 값').fill('72.00');
  for (const [status, text] of [['missing','미검출'], ['duplicate','중복'], ['conflict','상충'],
    ['invalid','범위 오류'], ['unit','단위 확인 필요'], ['unreadable','판독 불가']]) {
    result = { ...graph(), items: { ...graph().items, skeletalMuscle: { status } } };
    await read(page);
    await expect(page.locator('.issue').filter({ hasText: text })).toBeVisible();
    await expect(field(page, '골격근량 값')).toHaveValue('');
    await expect(field(page, '키 값')).toHaveValue('170');
    await expect(field(page, '체지방량 값')).toHaveValue('');
    await expect(field(page, '체중 값')).toHaveValue('72.00');
  }
  await field(page, '골격근량 값').fill('28.0');
  await page.getByText(/결과 해석 보기/).click();
  await expect(page.locator('.summary')).toContainText('28.0 kg');
  await expect(page.locator('.summary')).toContainText('72.00');
});

for (const middle of ['date_missing', 'date_conflict', 'date_invalid', 'date_future', 'layout', 'changed', 'time']) {
  test('검사일시 경계와 수기 보존 ' + middle, async ({ page }) => {
    let result: unknown = graph();
    await page.route(reader, route => reply(route, result));
    await localReaderInput(page);
    await read(page);
    await expect(field(page, '측정일')).toHaveValue('2025-01-05');
    await field(page, '키 값').fill('171');
    result = middle === 'changed' || middle === 'time'
      ? { ...graph(), stamp: middle === 'changed' ? '2025.01.06. 09:20' : '2025.01.05. 10:20' }
      : { layout: 'manual', reason: middle, confirmed: false };
    await read(page);
    await expect(page.getByRole('alert')).toContainText('자동 입력을 멈췄어요');
    result = graph();
    await read(page);
    await expect(field(page, '측정일')).toHaveValue('');
    await expect(field(page, '키 값')).toHaveValue('171');
    await expect(field(page, '키 값')).toHaveAttribute('data-confirmed','false');
    await expect(field(page, '체중 값')).toHaveValue('');
    await field(page, '측정일').fill('2025-01-05');
    await page.getByText(/결과 해석 보기/).click();
    await expect(page.locator('.summary')).toContainText('171 cm');
  });
}

test('통신 실패·판독 실패·깨진 응답을 구별하고 같은 원본으로 재시도한다', async ({ page }) => {
  const attempts: ReturnType<typeof ids>[] = [];
  await page.route(reader, route => {
    attempts.push(ids(route));
    if (attempts.length === 1) return route.abort();
    if (attempts.length === 2) return route.fulfill({ status: 422, json: { detail: 'PRIVATE' } });
    if (attempts.length === 3) return reply(route, { ...graph(), items: { ...graph().items, height: {} } });
    return reply(route, graph());
  });
  await localReaderInput(page);
  await field(page, '골격근량 값').fill('28.00');
  for (const text of ['연결하지 못했어요','판독에 실패했어요','형식이 잘못']) {
    await read(page);
    await expect(page.getByText(new RegExp(text))).toBeVisible();
    await expect(field(page, '체중 값')).toHaveValue('');
    await expect(page.locator('body')).not.toContainText('PRIVATE');
  }
  await read(page);
  await expect(field(page, '체중 값')).toHaveValue('72.0');
  await expect(field(page, '골격근량 값')).toHaveValue('28.00');
  expect(new Set(attempts.map(a => a.request)).size).toBe(4);
  expect(new Set(attempts.map(a => a.revision)).size).toBe(1);
  expect(new Set(attempts.map(a => a.sheet)).size).toBe(1);
});

test('자동 판독 미지원 양식은 수기로 확인하고 원본 교체는 취소할 수 있다', async ({ page }) => {
  await page.route(reader, route => reply(route, { layout: 'manual', reason: 'unsupported', confirmed: false }));
  await localReaderInput(page);
  const input = field(page, '결과지 선택');
  await field(page, '체중 값').fill('72.0');
  await page.getByText('결과지에서 값 읽기').click();
  await expect(page.getByRole('alert')).toContainText('직접 입력');
  await field(page,'측정일').fill('2025-01-05');
  await page.getByText(/결과 해석 보기/).click();
  await expect(page.locator('.summary')).toContainText('72.0 kg');
  await page.getByText('결과지 입력 수정').click();
  page.once('dialog', d => d.dismiss());
  await input.setInputFiles(await syntheticImage(page));
  await expect(field(page, '체중 값')).toHaveValue('72.0');
  page.once('dialog', d => d.accept());
  await input.setInputFiles(await syntheticImage(page));
  await expect(field(page, '체중 값')).toHaveValue('');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

for (const action of ['수정', '취소 후 재시도', '원본 교체', '뒤로 이동', '종료']) {
  test(action + ' 뒤 전송 중단이 실패해도 늦은 응답을 폐기한다', async ({ page }) => {
    await page.addInitScript(() => {
      const original = window.fetch;
      window.fetch = (input, options) => original(input, { ...options, signal: undefined });
    });
    let release!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    let calls = 0;
    await page.route(reader, async route => {
      if (++calls !== 1) return reply(route, graph());
      await waiting;
      const result = graph();
      result.items.height.raw = '171';
      return reply(route, result);
    });
    await localReaderInput(page);
    const first = page.waitForRequest(reader);
    await page.getByText('결과지에서 값 읽기').click();
    await first;
    if (action === '수정') await field(page,'체중 값').fill('72.00');
    if (action === '취소 후 재시도') {
      await page.getByText('읽기 중단').click();
      await read(page);
      await expect(field(page,'키 값')).toHaveValue('170');
    }
    if (action === '원본 교체') {
      page.once('dialog', d => d.accept());
      await field(page,'결과지 선택').setInputFiles(await syntheticImage(page));
    }
    if (action === '뒤로 이동') await page.goBack();
    if (action === '종료') await page.getByText('처음으로').click();
    const late = page.waitForResponse(reader);
    release();
    await (await late).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    if (action === '종료') await page.getByRole('button',{name:'내 결과지로 시작하기'}).click();
    if (action === '뒤로 이동') {
      await expect(page).toHaveURL(/\/$/);
      await page.goForward();
      await page.getByRole('button',{name:'내 결과지로 시작하기'}).click();
    }
    await expect(field(page,'키 값')).toHaveValue(action === '취소 후 재시도' ? '170' : '');
    await expect(field(page,'체중 값')).toHaveValue(action === '수정' ? '72.00' : action === '취소 후 재시도' ? '72.0' : '');
    await expect(page.locator('body')).not.toContainText('171');
  });
}

test('원시 JSON의 중복 키가 앞선 상충을 숨길 수 없다', async ({ page }) => {
  await page.route(reader, route => route.fulfill({ contentType: 'application/json',
    body: JSON.stringify({ identity: ids(route), result: graph() })
      .replace('"weight":', '"weight":{"status":"conflict"},"weight":') }));
  await localReaderInput(page);
  await read(page);
  await expect(page.getByText(/중복 항목이 있어/)).toBeVisible();
  await expect(field(page, '체중 값')).toHaveValue('');
});

test('지면 교체와 페이지 이탈은 미리보기와 확인값만 비운다', async ({ page }) => {
  await page.route(reader, route => reply(route, graph()));
  await localReaderInput(page);
  await page.evaluate(() => localStorage.setItem('exercise-plan-studio.personal.v1', 'synthetic'));
  await read(page);
  await field(page, '측정일').fill('2025-01-06');
  await expect(field(page, '체중 값')).toHaveValue('');
  await expect(field(page, '체중 값')).toHaveAttribute('data-confirmed','false');
  await field(page, '체중 값').fill('72.0');
  await page.reload();
  await expect(page.locator('.sheet-image img')).toBeAttached();
  await expect(field(page,'체중 값')).toHaveValue('72.0');
  page.once('dialog',d=>d.accept());
  await page.getByText('입력 초기화').click();
  await page.reload();
  await expect(page.locator('.sheet-image img')).toHaveCount(0);
  await expect(field(page,'체중 값')).toHaveValue('');
  expect(await page.evaluate(() => localStorage.getItem('exercise-plan-studio.personal.v1'))).toBe('synthetic');
});

test('태블릿에서 정정한 직후에도 첫 번째 터치로 대조한다', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 834, height: 1194 }, hasTouch: true, userAgent: phoneUA });
  await openBodyInput(page);
  await field(page, '결과지 선택').setInputFiles(await syntheticImage(page));
  await field(page, '측정일').fill('2025-01-05');
  for (const [label, raw] of [['체중','72.0'],['체지방량','80.0']]) {
    await field(page, label + ' 값').fill(raw);
  }
  await page.getByRole('alert').last().scrollIntoViewIfNeeded();
  await field(page, '체지방량 값').fill('18.0');
  await page.getByText(/결과 해석 보기/).tap();
  await expect(page.locator('.summary')).toContainText('25.0 %');
  await page.close();
});

test('판독 뒤 표시 정밀도 변경을 보존하고 입력 중 정정 목록을 쌓지 않는다', async ({ page }) => {
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  await page.route(reader, async route => { await waiting; return reply(route, graph()); });
  await localReaderInput(page);
  await page.getByText('결과지에서 값 읽기').click();
  const weight = field(page, '체중 값');
  await weight.focus();
  release();
  await expect(weight).toHaveValue('72.0');
  await weight.fill('72.00');
  await expect(weight).toHaveValue('72.00');
  await expect(page.getByText('이 결과지의 정정 내역')).toHaveCount(0);
});


test('서로 맞지 않는 판독 후보는 수기로 대조하고 재시도해도 직접 입력을 유지한다',async({page})=>{
  const result=graph();
  result.items.fatPercent=candidate('50.0','%');
  await page.route(reader,route=>reply(route,result));
  await localReaderInput(page);
  await read(page);
  const action=page.getByText('결과 해석 보기');
  await expect(action).toBeDisabled();
  for (const [name,value] of [['체중 값','72.0'],['체지방량 값','18.0']]) {
    await expect(field(page,name)).toHaveValue('');
    await expect(field(page,name)).toHaveAccessibleDescription(/판독값/);
    await field(page,name).fill(value);
  }
  await read(page);
  await expect(page.locator('#fat-ratio')).toHaveText('25.0%');
  await expect(action).toBeEnabled();
  await action.click();
  await expect(page.locator('.summary')).not.toContainText('50.0');
});

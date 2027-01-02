import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type schema from '../../shared/claims.json';
const raw = readFileSync(new URL('../../shared/claims.json', import.meta.url));
const catalog = JSON.parse(raw.toString()) as typeof schema;

const path = '**/api/v1/report/evidence';
const formula = '18.0 ÷ 72.0 × 100 = 25.0%';
const digest = createHash('sha256').update(raw).digest('hex');
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const search = (p: Page) => button(p, '로컬 근거 검색').click();
const ratio = (p: Page) => p.getByText(catalog.questions.ratio.title, { exact: true }).click();
const ranking = [{ id: 'C5', score: 6 }, { id: 'C1', score: 5 }, { id: 'C2', score: 4 }];
const citations = [catalog.claims[0], catalog.claims[4]];
type Ticket = { request: string; sheet: string; revision: number; edition: string; digest: string };
type Input = { identity: Ticket; measuredOn: string; facts: unknown[]; question: string };
function response({ identity, question, measuredOn, facts }: Input) {
  return { identity, question, measuredOn, facts, status: 'supported', citations, formula, ranking };
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByLabel(/만 19/).check();
  await page.getByLabel(/동의해요/).check();
  await button(page, '내 결과지 확인하기').click();
  await page.getByLabel('측정일', { exact: true }).fill('2025-01-05');
  await page.getByLabel(/기종과 상단/).check();
  for (const [k, v] of [['체중','72.0'],['골격근량','28.0'],['체지방량','18.0'],['체지방률','25.0']]) {
    await page.getByLabel(k + ' 값', { exact: true }).fill(v);
    await page.getByLabel(k + ' 대조 완료').check();
  }
  await page.getByText(/확인하고 설명 보기/).click();
});

test('검색은 선택 · 필요한 값만 전송 · 수치 수정 즉시 판 폐기', async ({page}) => {
  const sent: Input[] = [];
  await page.route(path, r => {
    const data = r.request().postDataJSON();
    sent.push(data);
    return r.fulfill({ json: response(data) });
  });
  await ratio(page);
  await expect(page.locator('.calculation')).toContainText(formula);
  expect(sent).toHaveLength(0);
  await search(page);
  await expect(page.locator('.claim')).toHaveCount(2);
  expect(sent[0]).toEqual({
    identity: { request: expect.any(String), sheet: expect.any(String), revision: expect.any(Number),
      edition: catalog.edition, digest },
    question: 'ratio', measuredOn: '2025-01-05', audience: catalog.audience,
    facts: [{metric:'weight',value:'72.0',unit:'kg',checked:true},
      {metric:'fatMass',value:'18.0',unit:'kg',checked:true},
      {metric:'fatPercent',value:'25.0',unit:'%',checked:true}],
  });
  await page.locator('.claim summary').last().click();
  await expect(page.locator('.claim a').last()).toHaveAttribute('href', citations[1].url);
  await page.locator('.trace summary').click();
  await expect(page.locator('.trace li').last()).toContainText('제외');
  await button(page,'결과지 입력 수정').click();
  await page.getByLabel('체지방률 값').fill('24.0');
  await page.getByText(/확인하고 설명 보기/).click();
  await expect(page.locator('article')).toContainText('수치 상충');
  await expect(page.locator('.claim, .trace, .lookup, .calculation')).toHaveCount(0);
  await button(page,'결과지 입력 수정').click();
  await expect(page.getByLabel('골격근량 대조 완료')).toBeChecked();
});

test('판·단위·수치·산식·인용 변조와 실패를 차단하고 새 요청으로 복구', async ({page}) => {
  const requests: string[] = [];
  await page.route(path, r => {
    const data = r.request().postDataJSON();
    const good = response(data);
    requests.push(data.identity.request);
    const changes = [
      { identity: {...good.identity, edition:'old'} }, {identity:{...good.identity, request:requests[0]}},
      { identity: {...good.identity, sheet:'other'} }, {identity:{...good.identity, revision:0}},
      { identity: {...good.identity, digest:'changed'} }, {measuredOn:'2020-04-03'},
      { question:'skeletalMuscle' }, {facts:[{...data.facts[0], unit:'lb'},...data.facts.slice(1)]},
      { facts:[{...data.facts[0],value:'72'},...data.facts.slice(1)] }, { formula:'25' },
      { citations:[citations[0], catalog.claims[1]] }, { citations:[{...citations[0],url:'https://example.org'},citations[1]] },
      { citations:[{...citations[0],sentence:'모델 문장'},citations[1]] }, {ranking:ranking.slice(1)},
      { status:'rejected' }, { text:'무단 추가' },
    ];
    if (requests.length === 1) return r.abort();
    if (requests.length < 5) return r.fulfill({status:[0,0,409,412,503][requests.length]});
    if (requests.length === 5) return r.fulfill({body:'{"status":"outside",'+JSON.stringify(good).slice(1)});
    return r.fulfill({json:{...good,...changes[requests.length-6]}});
  });
  await ratio(page);
  for (let i=0;i<21;i++) {
    await button(page, i ? '검색 다시 시도' : '로컬 근거 검색').click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.locator('article a,.claim,.calculation')).toHaveCount(0);
  }
  await button(page,'검색 다시 시도').click();
  await expect(page.locator('.claim')).toHaveCount(2);
  expect(new Set(requests).size).toBe(22);
  await button(page,'기본 설명 보기').click();
  await expect(page.locator('.evidence')).toHaveCount(1);
});

test('취소 불능 전송의 늦은 결과는 재시도·긴급·새 발화·종료에 적용하지 않는다', async ({page}) => {
  // Ignore abort at the transport boundary. Hold the already received reply
  // in the browser so retrying cannot release the first intercepted route.
  await page.evaluate(() => {
    const send = window.fetch;
    window.fetch = async (url, init) => {
      const reply = await send(url, { ...init, signal: undefined });
      if (reply.ok) await new Promise<void>(done => {
        window.addEventListener('deliver', () => done(), {once:true});
        document.body.dataset.waiting = 'true';
      });
      return reply;
    };
  });
  let attempt = 0;
  await page.route(path, r => ++attempt === 2 ? r.fulfill({status:503}) :
    r.fulfill({json: response(r.request().postDataJSON())}));
  await ratio(page);
  for (const action of ['검색 취소','119 긴급 안내','문장으로 질문하기','마치고 입력 지우기']) {
    const sent = page.waitForRequest(path);
    await search(page);
    await sent;
    await expect(page.locator('body')).toHaveAttribute('data-waiting', 'true');
    await button(page, action).click();
    if (action === '검색 취소') {
      await search(page);
      await expect(page.getByRole('alert')).toBeVisible();
    }
    await page.evaluate(async () => {
      delete document.body.dataset.waiting;
      window.dispatchEvent(new Event('deliver'));
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    await expect(page.locator('.claim')).toHaveCount(0);
    if (action === '검색 취소') await button(page,'기본 설명 보기').click();
    if (action === '119 긴급 안내') await button(page,'안내 닫기').click();
    if (action === '문장으로 질문하기') {
      await page.getByRole('textbox',{name:/결과지에서 무엇/}).fill('지금 가슴이 눌려요');
      await expect(page.getByRole('alert')).toContainText('119');
      await page.getByText(/오입력 또는/).click();
      await button(page,'관심사와 질문 직접 선택').click();
      await ratio(page);
    }
    await expect(page.locator('.claim')).toHaveCount(0);
  }
  await expect(button(page,'내 결과지 확인하기')).toBeDisabled();
});

test('검색 자료 밖 질문은 관련 후보가 있어도 인용하지 않는다', async ({page}) => {
  await page.route(path, r => {
    const data = r.request().postDataJSON();
    expect(data.facts).toEqual([]);
    return r.fulfill({json:{...response(data),status:'outside',citations:[],formula:null}});
  });
  await page.getByText('검색 자료의 한계 확인하기').click();
  await button(page,catalog.questions.conversion.title).click();
  await search(page);
  await expect(page.locator('article')).toContainText('근거가 없어요');
  await expect(page.locator('article a,article .facts')).toHaveCount(0);
});

test('근거 부족·충돌·모델 보류는 출처 없이 구분하며 다시 검색할 수 있다', async ({page}) => {
  await ratio(page);
  for (const [status, text] of [
    ['missing','모두 찾지'], ['conflict','서로 맞지'], ['abstained','선택하지 못'], ['rejected','제외했어요'],
  ]) {
    await page.route(path, r => r.fulfill({json:{...response(r.request().postDataJSON()),
      status, citations:[], formula:null, facts:[], ranking:status === 'missing' ? [] : ranking}}), {times:1});
    await button(page, status === 'missing' ? '로컬 근거 검색' : '검색 다시 시도').click();
    await expect(page.locator('article')).toContainText(text);
    await expect(page.locator('article a,.calculation')).toHaveCount(0);
  }
});

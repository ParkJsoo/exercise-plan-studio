import { test, expect, type Page } from '@playwright/test';

const path = '**/api/v1/report/intent';
const field = (page: Page) => page.getByRole('textbox', { name: /결과지에서 무엇/ });
const enter = (page: Page) => page.getByText('문장으로 질문하기').click();
const submit = (page: Page) => page.getByRole('button', { name: /^(문장 분석|다시 시도)$/ }).click();
const item = (intent: string, quote: string, stance = 'self') => ({ intent, quote, stance });
const question = '내장지방레벨은요?';
const answer = (identity: unknown, items = [item('visceral', question)]) =>
  ({ identity, confirmed: false, result: { items, followup: 'confirm' } });

async function start(page: Page) {
  await page.getByRole('button',{name:'내 결과지로 시작하기'}).click();
  await page.getByLabel('측정일', { exact: true }).fill('2025-01-05');
  for (const [label, value] of [['체중','72.0'],['골격근량','28.0'],['체지방량','18.0']]) {
    await page.getByLabel(label + ' 값', { exact: true }).fill(value);
  }
  await page.getByText(/결과 해석 보기/).click();
  await enter(page);
}

test.beforeEach(async ({page}) => { await page.goto('/'); await start(page); });

test('복수 의도 · 원문만 전달 · 확인 후 고정 설명 · 기존 시간 보호', async ({page}) => {
  const q = '두 숫자가 왜 달라요?', goal = '허벅지를 키우고 싶어요.';
  const text = q + ' ' + goal + ' 월·금 집에서 20분';
  const requests: string[] = [];
  await page.route(path, route => {
    const data = route.request().postDataJSON();
    requests.push(...Object.keys(data).sort(), ...Object.keys(data.identity).sort(), data.text);
    return route.fulfill({ json: answer(data.identity, data.text === text ?
      [item('ratio',q), item('thigh',goal), item('days','월·금'), item('home','집에서'), item('minutes','20분')] :
      [item('minutes','12분')]) });
  });
  await field(page).fill(text);
  expect(requests).toEqual([]);
  await submit(page);
  await expect(page.locator('.span')).toHaveCount(5);
  expect(requests).toEqual(['identity','text','request','revision','sheet','utterance','version',text]);
  await expect(page.locator('.context, article')).toHaveCount(0);
  await page.getByText('확인하고 설명 열기').click();
  await expect(page.locator('.context')).toContainText('허벅지 근육 키우기 · 월·금 · 집 · 20분');
  await expect(page.locator('article')).toContainText('18.0 ÷ 72.0 × 100 = 25.0%');
  await enter(page);
  await expect(page.locator('article')).toHaveCount(0);
  await field(page).fill('12분');
  await submit(page);
  await expect(page.locator('.suggestion')).toContainText('기존 선택과 달라요');
  await page.getByText('관심사와 질문 직접 선택').click();
  await expect(page.locator('.context')).toContainText('20분');
  await page.getByText(/질문에 관심사/).click();
  await page.getByLabel(/한 번에/).selectOption('12분');
  await expect(page.locator('.context')).toContainText('12분');
});

test('연결 실패와 규격 오류 후 재시도 · 대상이 다른 수치 사용 금지', async ({page}) => {
  const ids: string[] = [];
  await page.route(path, route => {
    const { identity } = route.request().postDataJSON();
    ids.push(identity.request);
    const good = answer(identity);
    switch (ids.length) {
      case 1: return route.fulfill({status:503});
      case 2: return route.fulfill({json:{...good,confirmed:true}});
      case 3: return route.fulfill({json:answer({...identity,utterance:'x'})});
      case 4: return route.fulfill({json:answer({...identity,revision:1})});
      case 5: return route.fulfill({json:answer(identity,[item('weight','체중')])});
      case 6: return route.fulfill({body:JSON.stringify(good).replace('{','{"confirmed":true,')});
      case 7: return route.fulfill({json:answer({...identity,request:ids[0]})});
      default: return route.fulfill({json:good});
    }
  });
  await field(page).fill(question);
  for (let i=0;i<7;i++) {
    await submit(page);
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(field(page)).toHaveValue(question);
    await expect(page.locator('.suggestion, article')).toHaveCount(0);
  }
  await submit(page);
  await page.getByText('확인하고 설명 열기').click();
  expect(new Set(ids).size).toBe(8);
  await expect(page.locator('article')).toContainText('지원 밖');
  await expect(page.locator('article')).not.toContainText('25.0');
});

test('분석 실패 시에도 정정 항목만 확인 해제 · 원본 교체', async ({page}) => {
  await page.route(path, r => r.abort());
  await field(page).fill('체지방률 25가 아니라 24예요.');
  await submit(page);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByText('관심사와 질문 직접 선택')).toHaveCount(0);
  await page.getByText('체지방률 다시 대조').click();
  await expect(page.locator('output')).toHaveText('25.0%');
  await expect(page.getByLabel('체지방량 값')).toHaveAttribute('data-confirmed','false');
  await expect(page.getByLabel('골격근량 값')).toHaveAttribute('data-confirmed','true');
  await page.getByText(/결과 해석 보기/).click();
  await expect(page.locator('article, .suggestion')).toHaveCount(0);
  await enter(page);
  await field(page).fill(question);
  await submit(page);
  await page.getByText('관심사와 질문 직접 선택').click();
  await enter(page);
  await expect(field(page)).toHaveValue(question);
  await page.getByText('관심사와 질문 직접 선택').click();
  await page.getByText('결과지 입력 수정').click();
  page.once("dialog", dialog => dialog.accept());
  await page.getByLabel('결과지 선택').setInputFiles({
    name:'sample.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
  });
  await expect(page.getByLabel('체중 값')).toHaveValue('');
  await expect(page.locator('textarea')).toHaveCount(0);
});

test('취소 · 뒤로 이동 · 증상 추가 · 종료 후 전송 중단을 무시한 응답 폐기', async ({page}) => {
  await page.evaluate(() => {
    const send = window.fetch;
    window.fetch = (url, init) => {
      if (!String(url).endsWith('/intent')) return send(url, init);
      const {identity, text} = JSON.parse(String(init?.body));
      return new Promise(resolve => {
        window.addEventListener('late', () => resolve(Response.json({identity, confirmed:false,
          result:{followup:'confirm', items:[{intent:'visceral',quote:text,stance:'self'}]}})), {once:true});
      });
    };
  });
  const late = async () => {
    await page.evaluate(() => window.dispatchEvent(new Event('late')));
    await expect(page.locator('article,.suggestion')).toHaveCount(0);
  };
  await field(page).fill(question);
  await submit(page);
  await page.getByText('분석 취소').click();
  await submit(page);
  await page.goBack();
  await late();
  await page.goForward();
  await expect(field(page)).toHaveValue(question);
  await submit(page);
  await field(page).fill('저는 흉통이 없어요. 갑자기 말이 어눌해요');
  await late();
  await expect(page.getByRole('alert')).toContainText('즉시');
  await field(page).fill('지금은 괜찮아요');
  await expect(page.getByRole('alert')).toContainText('즉시 구급차');
  await expect(page.getByText('관심사와 질문 직접 선택')).toHaveCount(0);
  await page.getByText(/오입력 또는/).click();
  await field(page).fill(question);
  await submit(page);
  await page.getByRole('button',{name:'처음으로'}).click();
  await late();
  await expect(field(page)).toHaveCount(0);
  expect(await page.evaluate(()=>sessionStorage.length)).toBe(0);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test('증상과 과거력은 기기에서 구분 · 철회와 부정은 직접 확인', async ({page}) => {
  let calls = 0;
  await page.route(path, r => {
    calls++;
    const {identity} = r.request().postDataJSON();
    return r.fulfill({json:answer(identity, [item('minutes','20분','withdraw'), item('minutes','12분')])});
  });
  for (const [s,expected] of [['운동하면 눈앞이 까매져요','의료진'],['아버지가 예전에 흉통이 있었어요','누구에게'],
    ['흉통은 없어요','누구에게'],['갑자기 한쪽 팔에 힘이 빠져요','구급차를 요청하세요'],['방금 실신했어요','구급차를 요청하세요'],
    ['방금 한쪽 팔을 못 움직였는데 나아졌어요','구급차를 요청하세요'],
    ['갑자기 말이 나오지 않아요','구급차를 요청하세요'],
    ['방금 갑자기 한쪽 팔을 못 써요','구급차를 요청하세요'],
    ['지금 갑자기 한쪽 눈이 안 보여요','구급차를 요청하세요'],
    ['방금 갑자기 머리가 깨질 듯 아파요','구급차를 요청하세요'],
    ['갑자기 말이 전혀 안돼요. 체중은요?', '구급차를 요청하세요'],['지금 갑자기 말 안돼요', '구급차를 요청하세요'],
    ['지금 갑자기 아주 말이 어눌해요. 체중은요?','구급차를 요청하세요'],
    ['저는 지금 흉통이 없어요. 지금 20분 될 것 같아요','누구에게'],
    ['갑자기 어지러워요','구급차를 요청하세요'],
    ['지금 뇌졸중이 의심돼요','응급 상황이 의심되면 즉시 구급차'],
    ['지금 뇌졸중이 의심되는 상황입니다','응급 상황이 의심되면 즉시 구급차'],
    ['심근경색이 의심됩니다','응급 상황이 의심되면 즉시 구급차'],
    ['작년에 아버지가 뇌졸중이 의심돼서 병원에 갔어요','누구에게'],
    ['아버지가 예전에 뇌졸중이 있었어요','누구에게'],
    ['작년에 운동 중 실신했어요','의료진'],['운동할 때 가슴이 불편해요','의료진'],
    ['작년에 운동 중 실신했어요. 방금 말이 꼬였어요','구급차를 요청하세요'],
    ['예전에 어머니가 흉통이 있으셨어요','누구에게'],['당뇨가 있어요','누구에게'],
    ['갑자기 말을 전혀 못해요. 체중은요?', '구급차를 요청하세요']]) {
    await field(page).fill(s);
    await expect(page.getByRole('alert')).toContainText(expected);
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
    await expect(page.getByRole('alert')).not.toContainText('119');
    if (expected==='누구에게') await expect(page.getByRole('alert')).not.toContainText('활동을 멈추고 즉시');
    await expect(page.getByText('문장 분석',{exact:true})).toHaveCount(0);
    await page.getByText(/오입력 또는/).click();
  }
  expect(calls).toBe(0);
  await field(page).fill('월·금 20분은 취소하고 둘 다 12분이요.');
  await submit(page);
  await expect(page.locator('.suggestion')).toContainText('철회');
  await expect(page.locator('.suggestion button')).toHaveCount(0);
});

test('순차 입력과 긴 붙여넣기 · 별도 서버 경고도 안내 우선', async ({page}) => {
  await page.route(path, r => r.fulfill({json:{identity:r.request().postDataJSON().identity,confirmed:false,result:'urgent'}}));
  for (const phrase of ['흉통은 없어요','아버지가 예전에 흉통이 있었어요']) {
    await field(page).pressSequentially(phrase);
    await expect(page.getByRole('alert')).toContainText('누구에게');
    await page.getByText(/오입력 또는/).click();
  }
  for (const phrase of ['흉통은 없어','흉통은 없엉','흉통은 없어요']) await field(page).fill(phrase);
  await expect(page.getByRole('alert')).toContainText('누구에게');
  await page.getByText(/오입력 또는/).click();
  await field(page).pressSequentially('작년에 운동 중 실신했어요');
  await expect(page.getByRole('alert')).toContainText('의료진');
  await page.getByText(/오입력 또는/).click();
  await field(page).pressSequentially('아파트에서 20분 운동하려고요. 주말 안되고 목요일만 가능해요');
  await expect(page.getByRole('alert')).toHaveCount(0);
  const long = '체중은요?'.repeat(61);
  await field(page).fill(long);
  await expect(page.getByText('문장 분석',{exact:true})).toBeDisabled();
  await field(page).fill(long + '방금 실신했어요');
  await expect(field(page)).toHaveValue(long + '방금 실신했어요');
  await expect(page.getByRole('alert')).toContainText('즉시 구급차');
  await page.getByText(/오입력 또는/).click();
  await field(page).fill(question);
  await submit(page);
  await expect(page.getByRole('alert')).toContainText('즉시 구급차');
  await expect(page.getByText('관심사와 질문 직접 선택')).toHaveCount(0);
});

test('체중 질문과 같은 절의 시간 변경 · 결과지 숫자 부정 구분', async ({page}) => {
  await page.route(path, r => r.fulfill({json:answer(r.request().postDataJSON().identity,[item('weight','체중'),item('exercise','운동')])}));
  await field(page).fill('체중은요? 운동은 안 합니다');
  await submit(page);
  await expect(page.locator('.suggestion')).toContainText('어떤 내용을 남길까요');
  await field(page).fill('체중 질문이고 20분을 12분으로 바꿀게요');
  await expect(page.getByText('관심사와 질문 직접 선택')).toBeVisible();
  await field(page).fill('체지방률 25가 아니에요. 체중 알려줘');
  await expect(page.getByText('체지방률 다시 대조')).toBeVisible();
});

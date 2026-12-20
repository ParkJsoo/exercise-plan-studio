import {expect,test} from '@playwright/test';

const api='**/api/v1/consultation/wording';
const library='**/api/v1/consultation/library';
const ask='WHO는 성인에게 근력 운동을 일주일에 며칠 권하나요?';
const memo=ask+' 퇴근 후에 집에서 운동해요.';
const practical='라켓 반납은 어디에서 하나요? 출근 전에 들르려고 해요.';
const write='AI로 안내문 작성';
const choose='답변과 확인 방법 가져오기';
const empty={json:{draft:{question:'',summary:'  ',check:'',evidence:'',fallback:[]}}};

test.beforeEach(async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-20T00:00:00Z'));
  await page.goto('/');
  await page.getByRole('button',{name:'메모로 상담 시작'}).click();
});

test('빈 작성 결과에서는 질문을 유지하고 성인 지침을 한 번 찾아 선택과 대조를 기다린다',async({page})=>{
  const d=page.getByRole('dialog');
  const field=(name:string)=>d.getByLabel(name,{exact:true});
  let calls=0;
  await page.route(api,r=>r.fulfill(empty));
  await page.route(library,r=>{
    calls++;
    expect(r.request().method()).toBe('GET');
    expect(r.request().postData()).toBeNull();
    expect(r.request().url()).toMatch(/\/consultation\/library$/);
    return r.continue();
  });
  await field('회원이 한 말').fill(memo);
  await d.getByText(write,{exact:true}).click();
  await expect(d.getByText(/기본 정리를 유지했습니다/)).toBeVisible();
  await expect(d.getByText(choose)).toBeVisible();
  await expect(field('회원용 질문')).toHaveValue(ask);
  await expect(field('회원의 질문')).toHaveCount(0);
  await d.getByText('현재 운동 조절',{exact:true}).click();
  await d.getByText(choose).click();
  await expect(field('상담 요점')).toHaveValue(/퇴근 후에 집에서 운동해요.*주 2일/);
  await expect(d.getByText('실천 미정 · 설명 안내 검토')).toBeDisabled();
  expect(calls).toBe(1);
});

test('먼저 찾은 근거는 빈 작성과 재시도 뒤에도 유지하고 원문이나 기존 방문 이유가 바뀌면 거둔다',async({page})=>{
  const d=page.getByRole('dialog');
  let calls=0;
  await page.route(library,r=>{calls++;return r.continue();});
  await page.route(api,r=>r.fulfill(empty));
  await d.getByLabel('회원이 한 말',{exact:true}).fill(memo);
  await d.getByText('현재 운동 조절',{exact:true}).click();
  await d.getByText('이 질문의 근거 찾기').click();
  await expect(d.getByText(choose)).toBeVisible();
  for(let i=0;i<2;i++){
    await d.getByText(write,{exact:true}).click();
    await expect(d.getByText(/기본 정리를 유지했습니다/)).toBeVisible();
    await expect(d.getByText(choose)).toBeVisible();
  }
  expect(calls).toBe(1);
  await d.getByText('운동 시작',{exact:true}).click();
  await expect(d.getByText(choose)).toHaveCount(0);
  await d.getByLabel('회원이 한 말',{exact:true}).fill('다른 질문이에요.');
  await expect(d.locator('article')).toHaveCount(0);
  expect(calls).toBe(1);
});

test('작성 중 답변을 선택하면 늦은 AI 문장이 수동 수정을 덮지 않는다',async({page})=>{
  const d=page.getByRole('dialog');
  let release!:()=>void;
  const gate=new Promise<void>(done=>{release=done;});
  await page.route(api,async r=>{
    await gate;
    await r.fulfill({json:{draft:{question:'늦은 질문',summary:'늦은 요점',check:'늦은 확인',evidence:'라켓',fallback:[]}}});
  });
  await d.getByLabel('회원이 한 말',{exact:true}).fill(practical);
  await d.getByText(write,{exact:true}).click();
  await expect(d.getByText('정리 중단')).toBeVisible();
  const aborted=page.waitForEvent('requestfailed',r=>r.url().endsWith('/wording'));
  await d.getByText(choose).click();
  await aborted;
  const field=d.getByLabel('상담 요점',{exact:true});
  await expect(field).toHaveValue(/출근 전.*대여처/);
  await field.fill('직접 확인한 내용');
  release();
  await expect(d.getByText('정리 중단')).toHaveCount(0);
  await expect(field).toHaveValue('직접 확인한 내용');
  await expect(d.getByLabel('회원이 한 말',{exact:true})).toHaveValue(practical);
});

test('중단한 검색은 빈 응답 뒤에 다시 요청하지 않으며 직접 재검색할 수 있다',async({page})=>{
  const d=page.getByRole('dialog');
  let calls=0;
  let release!:()=>void;
  const gate=new Promise<void>(done=>{release=done;});
  await page.route(api,r=>r.fulfill(empty));
  await page.route(library,async r=>{
    if(++calls===1) await gate;
    await r.continue();
  });
  await d.getByLabel('회원이 한 말',{exact:true}).fill(memo);
  await d.getByText(write,{exact:true}).click();
  await d.getByText('검색 중단',{exact:true}).click();
  release();
  await d.getByText(write,{exact:true}).click();
  await expect(d.getByText(/기본 정리를 유지했습니다/)).toBeVisible();
  await expect(d.getByText(/검색을 중단했습니다/)).toBeVisible();
  expect(calls).toBe(1);
  await d.getByText('이 질문의 근거 찾기').click();
  await expect(d.getByText(choose)).toBeVisible();
  expect(calls).toBe(2);
});

test('변경한 메모에는 이전 검색을 적용하지 않고 일부만 작성한 응답과 주의 메모는 자동 검색하지 않는다',async({page})=>{
  const d=page.getByRole('dialog');
  const note=d.getByLabel('회원이 한 말',{exact:true});
  let release!:()=>void;
  const gate=new Promise<void>(done=>{release=done;});
  let calls=0;
  await page.route(library,async r=>{calls++;await gate;await r.continue();});
  await page.route(api,r=>r.fulfill(empty));
  await note.fill(memo);
  const search=page.waitForRequest(library);
  await d.getByText(write,{exact:true}).click();
  await search;
  await note.fill('팔이 부었어요. '+ask);
  release();
  await d.getByText(write,{exact:true}).click();
  await expect(d.getByText(/기본 정리를 유지했습니다/)).toBeVisible();
  await expect(d.getByText(choose)).toHaveCount(0);
  await expect(d.locator('article')).toHaveCount(0);
  await page.route(api,r=>r.fulfill({json:{draft:{question:ask,summary:'',check:'',evidence:ask,fallback:[]}}}));
  await note.fill(memo);
  await d.getByText(write,{exact:true}).click();
  await expect(d.getByLabel('회원의 질문',{exact:true})).toHaveValue(ask);
  await expect(d.getByText('이 질문의 근거 찾기')).toBeVisible();
  expect(calls).toBe(1);
});

test('검색 실패 뒤 다른 AI 기능이나 방문 이유로 전환해도 같은 원문은 자동 재검색하지 않는다',async({page})=>{
  const d=page.getByRole('dialog');
  const note=d.getByLabel('회원이 한 말',{exact:true});
  let calls=0;
  await page.route(library,r=>{calls++;return r.abort();});
  await page.route(api,r=>r.fulfill(empty));
  await page.route('**/api/v1/consultation/locate',r=>r.abort());
  await note.fill(memo);
  await d.getByText('운동 시작',{exact:true}).click();
  await d.getByText('이 질문의 근거 찾기').click();
  await expect(d.getByText(/문헌 자료를 불러오지/)).toBeVisible();
  await d.getByText('AI로 원문 질문 찾기',{exact:true}).click();
  await expect(d.getByText(/로컬 AI에 연결하지/)).toBeVisible();
  await d.getByText('현재 운동 조절',{exact:true}).click();
  await d.getByText(write,{exact:true}).click();
  await expect(d.getByText(/기본 정리를 유지했습니다/)).toBeVisible();
  await expect(d.getByText('이 질문의 근거 찾기')).toBeVisible();
  await note.fill(ask+' 저녁에 수영해요.');
  await d.getByText(write,{exact:true}).click();
  await expect(d.getByText(/문헌 자료를 불러오지/)).toBeVisible();
  expect(calls).toBe(2);
});

test('청소년 지침이나 성인 강습 가격은 빈 응답 뒤 자동 조회하지 않는다',async({page})=>{
  const d=page.getByRole('dialog');
  let calls=0;
  await page.route(api,r=>r.fulfill(empty));
  await page.route(library,r=>{calls++;return r.abort();});
  for(const text of ['WHO는 청소년에게 근력 운동을 며칠 권하나요?', '성인 근력 운동 수업은 얼마인가요?']){
    await d.getByLabel('회원이 한 말',{exact:true}).fill(text);
    await d.getByText(write,{exact:true}).click();
    await expect(d.getByText(/기본 정리를 유지했습니다/)).toBeVisible();
    await expect(d.getByText('이 질문의 근거 찾기')).toBeVisible();
  }
  expect(calls).toBe(0);
});

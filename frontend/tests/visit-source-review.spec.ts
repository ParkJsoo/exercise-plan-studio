import {test,expect} from '@playwright/test';

const url='**/api/v1/consultation/locate';
const model='qwen3:4b-instruct-2507-q4_K_M';
const question='WHO 성인 중강도 유산소 활동 시간은 몇 분인가요?';
const note={before:'평소에 걷고 있어요. ',question,after:' 주말에는 쉬어요.'};
const text=note.before+question+note.after;
const summary='“평소에 걷고 있어요. 주말에는 쉬어요.”';

test.beforeEach(async({page})=>{
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'메모로 상담 시작'}).click();
  await page.getByRole('button',{name:'AI · 원문 인용 · 문헌 근거'}).click();
  await page.getByLabel('회원이 한 말',{exact:true}).fill(text);
});

for(const width of [1366,820,390]){
  test('원문 질문을 검토하고 근거와 분리해 초안으로 옮긴다 '+width,async({page})=>{
    await page.setViewportSize({width,height:920});
    const dialog=page.getByRole('dialog');
    await page.route(url,route=>{
      expect(route.request().postData()).toBe(text);
      return route.fulfill({json:{model,note}});
    });
    // Freeze only the browser date for the catalogue validity window.
    await page.clock.setFixedTime(new Date('2026-12-19T00:00:00Z'));
    await dialog.getByText('AI로 원문 질문 찾기').click();
    await expect(dialog.locator('mark')).toHaveText(question);
    await expect(dialog.getByLabel('상담 요점',{exact:true})).toHaveCount(0);
    await dialog.getByText('선택한 구절로 초안 채우기').click();
    await expect(dialog.getByLabel('상담 요점',{exact:true})).toHaveValue(summary);
    const panel=dialog.getByLabel('문헌 검토');
    const request=page.waitForRequest('**/api/v1/consultation/library');
    await panel.getByText('이 질문의 근거 찾기').click();
    expect((await request).postData()).toBeNull();
    await expect(panel.locator('article')).toContainText(['who-moderate@v1']);
    await expect(panel.getByRole('link')).toContainText('PDF 42');
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
    await dialog.getByText('생활 속 활동 방법',{exact:true}).click();
    const check=dialog.getByLabel('먼저 확인할 내용',{exact:true});
    await check.fill('평일과 주말의 활동 시간을 먼저 확인합니다.');
    await expect(panel.locator('article')).toHaveCount(0);
    const submit=dialog.getByText('실천 미정 · 설명 안내 검토');
    await expect(submit).toBeDisabled();
    await dialog.getByRole('checkbox').check();
    await dialog.getByLabel('회원의 질문',{exact:true}).fill('중강도 활동 시간은 몇 분인가요?');
    await expect(submit).toBeDisabled();
    await dialog.getByRole('checkbox').check();
    await submit.click();
    await expect(page.getByLabel('오늘 상담의 요점')).toHaveValue(summary);
    await expect(page.getByLabel('먼저 확인하거나 다시 상담할 내용')).toHaveValue('평일과 주말의 활동 시간을 먼저 확인합니다.');
    expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('who-moderate@v1');
  });
}

test('중단과 실패 뒤 직접 고친 질문을 늦은 응답이 덮지 않는다',async({page})=>{
  const dialog=page.getByRole('dialog');
  const start=dialog.getByText('AI로 원문 질문 찾기');
  let calls=0;
  let resume!:()=>void;
  const gate=new Promise<void>(ok=>{resume=ok;});
  await page.route(url,async route=>{
    calls++;
    if(calls===1) return route.fulfill({status:503});
    if(calls===2) return route.fulfill({json:{model,note:null}});
    if(calls===3) return route.fulfill({json:{model,note:{...note,question:'없는 질문'}}});
    await gate;
    await route.fulfill({json:{model,note}});
  });
  await start.click();
  await expect(dialog.getByText(/연결하지 못했습니다/)).toBeVisible();
  await start.click();
  await expect(dialog.getByText(/분리하지 못했습니다/)).toBeVisible();
  await start.click();
  await expect(dialog.getByText(/연결하지 못했습니다/)).toBeVisible();
  const wait=page.waitForRequest(url);
  await start.click();
  await wait;
  await dialog.getByText('정리 중단').click();
  await expect(dialog.getByLabel('회원이 한 말')).toHaveValue(text);
  await dialog.getByLabel('회원용 질문',{exact:true}).fill('직접 고친 질문');
  resume();
  await expect(dialog.locator('mark')).toHaveCount(0);
  await expect(dialog.getByLabel('회원용 질문',{exact:true})).toHaveValue('직접 고친 질문');
  await expect(start).toHaveCount(0);
});

test('자료 연결 실패 후 재검색하고 대상 연령과 원문 변경을 반영한다',async({page})=>{
  const dialog=page.getByRole('dialog');
  await page.clock.setFixedTime(new Date('2026-12-19T00:00:00Z'));
  const memo=dialog.getByLabel('회원이 한 말',{exact:true});
  await memo.fill('지금 70세입니다. '+question);
  await page.route(url,route=>route.fulfill({json:{model,note:{before:'지금 70세입니다. ',question,after:''}}}));
  await dialog.getByText('AI로 원문 질문 찾기').click();
  await expect(dialog.locator('mark')).toBeVisible();
  await page.route('**/api/v1/consultation/library',route=>route.abort(),{times:1});
  await dialog.getByText('이 질문의 근거 찾기').click();
  await expect(dialog.getByText(/문헌 자료를 불러오지/)).toBeVisible();
  await dialog.getByText('이 질문의 근거 찾기').click();
  await expect(dialog.getByText(/연령 조건과 맞지 않습니다/)).toBeVisible();
  await memo.fill('주말에는 쉬어요.');
  await expect(dialog.locator('mark')).toHaveCount(0);
  await expect(dialog.getByText(/연령 조건과 맞지 않습니다/)).toHaveCount(0);
});

test('직접 입력한 대상 조건과 취소 뒤의 늦은 문헌 응답을 확인한다',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-19T00:00:00Z'));
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('회원용 질문',{exact:true}).fill(question);
  const panel=dialog.getByLabel('문헌 검토');
  const search=panel.getByText('이 질문의 근거 찾기');
  let release!:()=>void;
  const gate=new Promise<void>(done=>{release=done;});
  await page.route('**/api/v1/consultation/library',async route=>{
    await gate;
    await route.continue();
  },{times:1});
  const pending=page.waitForRequest('**/api/v1/consultation/library');
  await search.click();
  await pending;
  await panel.getByText('검색 중단').click();
  await dialog.getByLabel('정리한 현재 활동',{exact:true}).fill('임신 중');
  release();
  await search.click();
  await expect(panel.getByText(/연령 조건과 맞지/)).toBeVisible();
  await expect(panel.locator('article')).toHaveCount(0);
  await dialog.getByLabel('정리한 현재 활동',{exact:true}).fill('평소 산책');
  await search.click();
  await expect(panel.locator('article')).toHaveCount(1);
  await dialog.getByLabel('정리한 안내문에 넣을 확인 사항',{exact:true}).fill('수술 후 운동 제한 확인');
  await expect(panel.locator('article')).toHaveCount(0);
  await search.click();
  await expect(panel.getByText(/연령 조건과 맞지/)).toBeVisible();
});

test('담당자 표기를 포함한 메모는 원문 찾기 요청 전에 멈춘다',async({page})=>{
  const dialog=page.getByRole('dialog');
  let count=0;
  await page.route(url,route=>{count++;return route.abort();});
  await dialog.getByLabel('회원이 한 말',{exact:true}).fill('담당: 합성담당자. '+text);
  await dialog.getByText('AI로 원문 질문 찾기').click();
  await expect(dialog.getByText(/이름, 연락처, 내부 기록을 빼고/)).toBeVisible();
  expect(count).toBe(0);
});

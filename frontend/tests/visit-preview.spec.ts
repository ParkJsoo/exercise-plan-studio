import {expect,test} from '@playwright/test';

const practical='오전에 체육관에서 라켓을 빌려요. 점심 전에 반납해도 되나요?';
const guideline='WHO는 성인에게 근력운동을 일주일에 며칠 권하나요? 토요일에 집에서 아령을 들어요.';
const search='이 질문의 근거 찾기';
const take='답변과 확인 방법 가져오기';

test.beforeEach(async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-20T00:00:00Z'));
  await page.goto('/');
  await page.getByRole('button',{name:'메모로 상담 시작'}).click();
});

for(const [width,height] of [[1366,768],[820,1024],[390,844]]){
  test('메모에서 바로 예시와 근거를 검토하고 방문 이유와 원문 대조를 마친다 '+width,async({page})=>{
    await page.setViewportSize({width,height});
    const dialog=page.getByRole('dialog');
    const memo=dialog.getByLabel('회원이 한 말',{exact:true});
    const button=(name:string)=>dialog.getByRole('button',{name,exact:true});
    const calls:string[]=[];
    page.on('request',r=>{
      if(r.url().includes('/api/v1/consultation/')) calls.push(new URL(r.url()).pathname.split('/').pop()!);
    });
    await memo.fill(practical);
    await expect(button(take)).toBeInViewport({ratio:1});
    await page.keyboard.press('Tab');
    await expect(button(take)).toBeFocused();
    await memo.fill(guideline);
    await expect(button(take)).toHaveCount(0);
    await expect(button(search)).toBeInViewport({ratio:1});
    await page.keyboard.press('Tab');
    await expect(button(search)).toBeFocused();
    expect(calls).toEqual([]);
    await page.keyboard.press('Enter');
    await expect(button(take)).toBeInViewport({ratio:1});
    await expect(dialog.getByLabel('회원의 질문',{exact:true})).toHaveCount(0);
    await button(take).click();
    await expect(dialog.getByText('회원용 안내문 초안',{exact:true})).toBeFocused();
    await expect(button('현재 운동 조절')).toBeInViewport({ratio:1});
    const submit=button('실천 미정 · 설명 안내 검토');
    await expect(submit).toBeDisabled();
    await button('현재 운동 조절').click();
    await expect(submit).toBeDisabled();
    await dialog.getByRole('checkbox').check();
    await expect(submit).toBeEnabled();
    await expect(memo).toHaveValue(guideline);
    expect(calls).toEqual(['library']);
  });
}

for(const [width,height] of [[1366,768],[820,1024],[390,844]]){
  test('검색 중 다음 버튼으로 이동하면 결과가 나타나도 버튼이 보인다 '+width,async({page})=>{
    await page.setViewportSize({width,height});
    const d=page.getByRole('dialog');
    const write=d.getByRole('button',{name:'AI로 안내문 작성'});
    let release!:()=>void;
    const gate=new Promise<void>(done=>{release=done;});
    await page.route('**/api/v1/consultation/library',async route=>{
      await gate;
      await route.continue();
    });
    await d.getByLabel('회원이 한 말',{exact:true}).fill(guideline);
    await d.getByText(search).click();
    await page.keyboard.press('Tab');
    await expect(write).toBeFocused();
    release();
    await expect(d.getByText(take)).toBeVisible();
    await expect(write).toBeFocused();
    await expect(write).toBeInViewport({ratio:1});
  });
}

test('검색을 기다리는 동안 원문으로 돌아오면 결과로 초점을 옮기지 않는다',async({page})=>{
  const d=page.getByRole('dialog');
  const memo=d.getByLabel('회원이 한 말',{exact:true});
  let release!:()=>void;
  const gate=new Promise<void>(done=>{release=done;});
  await page.route('**/api/v1/consultation/library',async route=>{
    await gate;
    await route.continue();
  });
  await memo.fill(guideline);
  await d.getByText(search).click();
  await expect(d.getByText('검색 중단',{exact:true})).toBeVisible();
  await memo.focus();
  release();
  await expect(d.getByText(take)).toBeVisible();
  await expect(memo).toBeFocused();
  await expect(memo).toBeInViewport();
});

test('AI 작성을 기다리는 동안 고른 방문 이유에 초점을 유지한다',async({page})=>{
  const d=page.getByRole('dialog');
  let release!:()=>void;
  const gate=new Promise<void>(done=>{release=done;});
  await page.route('**/api/v1/consultation/wording',async route=>{
    await gate;
    await route.fulfill({json:{draft:{question:'점심 전에 반납해도 되나요?',summary:'라켓 대여',
      check:'반납 시각 확인',evidence:'라켓',fallback:[]}}});
  });
  await d.getByLabel('회원이 한 말',{exact:true}).fill(practical);
  await d.getByText('AI로 안내문 작성').click();
  const reason=d.getByRole('button',{name:'현재 운동 조절'});
  await reason.focus();
  await page.keyboard.press('Space');
  release();
  await expect(d.getByLabel('상담 요점',{exact:true})).toHaveValue('라켓 대여');
  await expect(reason).toBeFocused();
  await expect(reason).toHaveAttribute('aria-pressed','true');
  await expect(reason).toBeInViewport({ratio:1});
});

import { expect, test } from '@playwright/test';

test('데이터 절약 중에는 작업 선택만 읽고 백업 화면에서 상담으로 전환해도 처음 요청을 반복하지 않는다',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true}}));
  const requests:string[]=[];
  page.on('request',request=>requests.push(request.url()));
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.goto('/?view=tools');
  await expect(page.getByRole('heading',{name:'작업 선택'})).toBeVisible();
  await page.locator('.start-card').first().focus();
  await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  expect(requests.some(url=>/\/(Studio-|plan-model-|fontkit-|handoutPdf-|Pretendard-)/.test(url))).toBe(false);
  await click('백업·복원');
  await expect(page.getByLabel('백업 파일')).toBeVisible();
  await click('닫기');
  await click('항목별로 입력');
  await click('시작 화면으로');
  await expect(page.getByRole('region',{name:'방문자 전환 확인'})).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'작업 선택'})).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(requests.some(url=>/\/(fontkit-|handoutPdf-|Pretendard-)/.test(url))).toBe(false);
});

test('작업 모듈 로드 실패 후 오류를 표시하고 새로고침으로 복구한다',async({page})=>{
  await page.route('**/Studio-*.js',route=>route.abort());
  await page.goto('/?view=tools');
  const open=()=>page.getByRole('button',{name:'기존 계획 검토하기'}).click();
  await open();
  await expect(page.getByRole('alert')).toContainText('새로고침');
  await page.unroute('**/Studio-*.js');
  await page.reload();
  await open();
  await expect(page.getByLabel('기존 계획 원문')).toBeVisible();
});

test('시작 화면 후 상담 화면를 예열하고, 요청 중 선택해도 중복 로드 없이 선택한 작업만 연다',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{effectiveType:'4g'}}));
  const requests:string[]=[];
  page.on('request',request=>requests.push(request.url()));
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/Studio-*.js',async route=>{await gate;await route.continue();});
  await page.goto('/?view=tools');
  await expect(page.getByRole('heading',{name:'작업 선택'})).toBeVisible();
  await expect.poll(()=>requests.filter(url=>/\/Studio-.*\.js$/.test(url)).length).toBe(1);
  await page.getByRole('button',{name:'항목별로 입력',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('작업 화면');
  release();
  await expect(page.getByLabel('방문 이유',{exact:true})).toBeVisible();
  expect(requests.filter(url=>/\/Studio-.*\.js$/.test(url))).toHaveLength(1);
  expect(requests.some(url=>/\/(fontkit-|handoutPdf-|Pretendard-)/.test(url))).toBe(false);
});

test('백그라운드에서 상담 화면 스타일 로드에 실패하면 선택 시 스타일도 다시 받는다',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'connection',{value:{effectiveType:'4g'}});
    window.addEventListener('vite:preloadError',()=>document.documentElement.dataset.failed='true');
  });
  await page.route('**/Studio-*.css',route=>route.abort(),{times:1});
  await page.goto('/?view=tools');
  await expect(page.locator('html')).toHaveAttribute('data-failed','true');
  await expect(page.getByRole('alert')).toHaveCount(0);
  const loaded=page.waitForResponse(r=>/\/Studio-.*\.css$/.test(r.url())&&r.ok());
  await page.getByRole('button',{name:'기존 계획 검토하기'}).click();
  await loaded;
  await expect(page.getByLabel('기존 계획 원문')).toBeVisible();
});

test('이전 검사기 주소도 세 작업이 있는 시작 화면을 열고 기존 계획 검토를 유지한다', async ({page}) => {
  const requests:string[]=[];
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url());
  });
  await page.goto('/?view=tools');
  const tasks=page.getByRole('region',{name:'작업 선택'});
  for (const name of ['새 운동계획 만들기','기존 계획 검토하기','항목별로 입력']) {
    await expect(tasks.getByRole('button',{name,exact:true})).toBeVisible();
  }
  const oldLink=page.locator('a[href*="legacy"]');
  await expect(oldLink).toHaveCount(0);
  await tasks.getByRole('button',{name:'기존 계획 검토하기'}).click();
  await expect(page.getByLabel('기존 계획 원문')).toBeVisible();
  await expect(oldLink).toHaveCount(0);
  expect(requests).toEqual([]);
});

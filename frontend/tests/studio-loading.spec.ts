import { expect, test } from '@playwright/test';

test('처음에는 작업 선택만 읽고 백업 화면에서 상담으로 전환해도 처음 요청을 반복하지 않는다',async({page})=>{
  const requests:string[]=[];
  page.on('request',request=>requests.push(request.url()));
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'작업 선택'})).toBeVisible();
  expect(requests.some(url=>/\/(Studio-|plan-model-|fontkit-|handoutPdf-|app-|Pretendard-)/.test(url))).toBe(false);
  await click('백업·복원');
  await expect(page.getByLabel('백업 파일')).toBeVisible();
  await click('닫기');
  await click('1회 상담·실천 안내');
  await click('시작 화면으로');
  await click('현재 화면 닫고 전환');
  await expect(page.getByRole('heading',{name:'작업 선택'})).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(requests.some(url=>/\/(fontkit-|handoutPdf-|app-|Pretendard-)/.test(url))).toBe(false);
});

test('작업 모듈 로드 실패 후 오류를 표시하고 새로고침으로 복구한다',async({page})=>{
  await page.route('**/Studio-*.js',route=>route.abort());
  await page.goto('/');
  const open=()=>page.getByRole('button',{name:'기존 계획 검토하기'}).click();
  await open();
  await expect(page.getByRole('alert')).toContainText('새로고침');
  await page.unroute('**/Studio-*.js');
  await page.reload();
  await open();
  await expect(page.getByLabel('기존 계획 원문')).toBeVisible();
});

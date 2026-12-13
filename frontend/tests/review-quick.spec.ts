import { expect, test, type Page } from '@playwright/test';

async function prepareImport(page:Page,width:number,source:string) {
  await page.setViewportSize({width,height:844});
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await page.goto('/');
  await page.getByRole('button',{name:/기존 계획 검토하기/}).click();
  const nav=page.getByRole('navigation',{name:'정보 입력 이동'});
  const compact=await nav.isVisible();
  for(const [key,value] of Object.entries({'실제 나이':'39','주당 가능 횟수':'2','회당 가능 시간 (분)':'40',
    '운동 경험·수행 가능한 동작':'합성 동작 시연','현재 활동·확인한 기능':'합성 현재 일상 이동'}))
    await field(key).fill(value);
  await page.getByRole('checkbox',{name:'의자',exact:true}).check();
  for(const key of ['기본 정보·환경','현재 증상·건강 확인','운동 제한']){
    await field('확인 상태 · '+key).selectOption(key==='기본 정보·환경'?'confirmed':'not_applicable');
    await field('출처 · '+key).fill('합성 직접 확인');
    await field('확인일 · '+key).fill('2026-12-12');
  }
  await field('내용 · 기본 정보·환경').fill('합성 환경 대조');
  if(compact)await nav.getByRole('button',{name:'계획 준비'}).click();
  await field('계획 시작일').fill('2026-12-30');
  await field('계획 기간 (주)').fill('2');
  await field('기존 계획 원문').fill(source);
  await button('원문 읽고 확인하기').click();
  const sourceCheck=page.getByRole('checkbox',{name:/원문과 일정/});
  await sourceCheck.check();
  const review=async()=>{
    if(compact)await page.getByRole('navigation',{name:'작업 패널 이동'}).getByRole('button',{name:'검토·확정'}).click();
    await button('현재 계획 재검토').click();
  };
  await review();
  return {field,button,sourceCheck,review,quick:(context:string,key:string)=>field('검토 입력 · '+context+' · '+key)};
}

for(const width of [390,768,1440])test(width+'px 검토에서 바로 입력 · 23칸, 원문 재대조와 확정',async({page},info)=>{
  const {button,quick,field,sourceCheck}=await prepareImport(page,width,
    '2026-12-30\n의자 앉았다 일어나기 2세트 8회; 휴식 45초\n힙 브리지 2세트 6회; 휴식 60초\n2027-01-06\n힙 브리지 2세트 7회; 휴식 60초\n의자 앉았다 일어나기');
  const inputs=page.locator('.quick-review-value input');
  await expect(inputs).toHaveCount(23);
  await button('남은 입력으로 이동').click();
  await expect(inputs.first()).toBeFocused();
  await inputs.first().press('Enter');
  await expect(inputs.nth(1)).toBeFocused();
  await page.screenshot({path:info.outputPath('missing.png')});
  const target='2027-01-06 2회차 2번 운동 의자 앉았다 일어나기';
  await quick(target,'세트').fill('2');
  await expect(field('세션 날짜')).toHaveValue('2027-01-06');
  await expect(page.locator('.review-status')).toHaveText('평가 갱신 필요 · 이전 결과');
  await expect(button('회원용 계획 확정')).toBeDisabled();
  await expect(page.locator('.source-review input[type=checkbox]')).not.toBeChecked();
  await quick(target,'세트당 반복').fill('9');
  await quick(target,'세트 사이 휴식 (초)').fill('0');
  await expect(quick(target,'세트 사이 휴식 (초)')).toHaveValue('0');
  await quick(target,'세트 사이 휴식 (초)').fill('51');
  for(const context of ['2026-12-30 1회차 1번 운동 의자 앉았다 일어나기',
    '2026-12-30 1회차 2번 운동 힙 브리지','2027-01-06 2회차 1번 운동 힙 브리지',target]){
    const chair=context.endsWith('일어나기');
    for(const [key,value] of Object.entries({
      '운동 목적':chair?'하체 밀기':'엉덩관절 펴기','강도·척도':'자각적 노력 0~10 중 4',
      '부하 또는 현장 부하 결정 방법':'추가 중량 없이 실시',
      '수행 설명':chair?'안정된 의자에서 반동 없이 일어나기':'발로 바닥을 밀어 골반 들기',
      '조절·중단·재확인 조건':'새 통증 시 중단하고 담당자 확인',
    })) await quick(context,key).fill(value);
  }
  await expect(page.locator('.review-quick-lead')).toContainText('입력 완료');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.screenshot({path:info.outputPath('review-edit.png')});
  await button('원문 대조 후 재검토').click();
  await expect(sourceCheck).toBeVisible();
  await expect(sourceCheck).not.toBeChecked();
  await sourceCheck.check();
  await expect(page.locator('.review-status')).toHaveText('현재 버전 검토 완료');
  await expect(page.locator('.quick-review-value')).toHaveCount(0);
  await field('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await button('회원용 계획 확정').click();
  await expect(page.locator('.member-output')).toContainText('2세트 × 9회');
  await expect(page.locator('.member-output')).toContainText('51초');
});

test('검토에서 바로 입력 · 같은 날짜와 운동도 회차별로 수정하고 기존 입력으로 이동',async({page})=>{
  const {quick,button,field,review}=await prepareImport(page,390,
    '2026-12-30\n맨몸 스쿼트 2세트; 휴식 55초\n2026-12-30\n맨몸 스쿼트 3세트; 휴식 65초');
  const first='2026-12-30 1회차 1번 운동 맨몸 스쿼트';
  const last='2026-12-30 2회차 1번 운동 맨몸 스쿼트';
  await quick(last,'세트당 반복').fill('7');
  await expect(quick(first,'세트당 반복')).toHaveValue('');
  await button(last+' 세트당 반복 수정').press('Enter');
  await expect(field('세트당 반복')).toBeFocused();
  await expect(field('세트당 반복')).toHaveValue('7');
  await expect(field('세트')).toHaveValue('3');
  await field('세트당 반복').fill('8');
  await expect(page.locator('.quick-review-value')).toHaveCount(0);
  await review();
  await expect(quick(last,'세트당 반복')).toHaveCount(0);
  await expect(quick(first,'세트당 반복')).toHaveValue('');
});

test('가져온 운동에서 미정 표기를 원문과 다시 대조해도 확정할 수 없다',async({page})=>{
  const {button,sourceCheck}=await prepareImport(page,390,'2026-12-30\n의자 앉았다 일어나기 2세트 8회; 휴식 45초');
  const values=page.locator('.quick-review-value input');
  await expect(values).toHaveCount(5);
  for(const [i,text] of ['미정','?','보류','미확인','확인 필요'].entries())await values.nth(i).fill(text);
  await button('원문 대조 후 재검토').click();
  await sourceCheck.check();
  await expect(page.locator('.review-quick-lead')).toContainText('바로 입력할 값 5개');
  await expect(button('회원용 계획 확정')).toBeDisabled();
});

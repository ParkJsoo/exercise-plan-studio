import {expect,test,type Page} from '@playwright/test';
import {comparisonReducer} from '../src/studio/comparisonState';
import type {AlternativeRequest} from '../src/studio/model';
import {openAlternatives} from './editorTools';

const source='2027-03-02\n맨몸 스쿼트 3세트 9회; 휴식 70초';
async function imported(page:Page,compact:boolean) {
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const click=(name:string)=>button(name).click();
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  await page.goto('/?studio=1');
  await click('기존 계획 검토하기');
  await field('기존 계획 원문').fill(source);
  if(compact) await click('회원 정보');
  await field('실제 나이').fill('52');
  for(const option of ['2회','30분','출퇴근 걷기','맨몸 스쿼트 경험','집','맨몸','의자',
    '기본 정보와 운동 여건 확인','현재 불편한 증상 없음 확인','운동 제한 없음 확인']) await click(option);
  if(compact) await click('계획 준비');
  await field('계획 시작일').fill('2027-03-02');
  await field('계획 기간 (주)').fill('3');
  await click('원문 읽고 확인하기');
  return {button,click,field,criterion:field('자동 대안 기준'),panel:page.locator('.alternative-panel'),
    compared:page.getByRole('checkbox',{name:/원문과 일정/})};
}

for(const [width,height] of [[393,852],[834,1112],[1366,768]])test.describe(width+'px 대안 비교',()=>{
  const compact=width<=1100;
  test.use({viewport:{width,height},hasTouch:compact});

  test('후보가 없으면 빠진 항목으로 이동하고 적용하지 않고도 복귀한다',async({page})=>{
    const {button,click,field,criterion,panel,compared}=await imported(page,compact);
    await click('운동 대안 비교');
    await button('동작 선호 변경').press('Enter');
    await expect(field('바꾸려는 이유')).toBeFocused();
    await click('대안 찾기');
    await expect(panel).toContainText('교체할 운동의 운동 목적을 먼저 입력하세요');
    await button('운동 목적 입력').press('Enter');
    await expect(panel).toHaveCount(0);
    await expect(field('운동 목적')).toBeFocused();
    await field('운동 목적').fill('하체 밀기');
    await field('강도·척도').fill('자각적 노력 0~10 중 4, 현장 확인');
    await field('부하 또는 현장 부하 결정 방법').fill('맨몸 동작을 확인하며 결정');
    await field('수행 설명').fill('편한 범위에서 앉았다 일어나기');
    await field('조절·중단·재확인 조건').fill('불편하면 중단하고 담당자 확인');
    await compared.check();
    await click('운동 대안 비교');
    await field('바꾸려는 이유').fill('의자 지지로 균형 보조');
    await click('대안 찾기');
    const card=page.locator('.alternative-card').filter({hasText:'의자 앉았다 일어나기'});
    await expect(button('조건 수정')).toBeInViewport();
    await expect(button('계획으로 복귀')).toBeInViewport();
    await expect(card.locator('.impact-caution')).toContainText('원문을 다시 대조하세요');
    await expect(card.locator('.replacement-conditions')).toContainText('조절·중단');
    await expect(card.locator('.impact-buttons button').first()).toHaveText('적용하고 계속 편집');
    await card.locator('summary').filter({hasText:'기존 조건과 비교'}).click();
    await expect(card.getByText('불편하면 중단하고 담당자 확인',{exact:true})).toBeVisible();
    await button('조건 수정').press('Enter');
    await expect(criterion).toBeFocused();
    await expect(field('바꾸려는 이유')).toHaveValue('의자 지지로 균형 보조');
    await click('대안 찾기');
    if(compact) await button('계획으로 복귀').tap();
    else await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(page.locator('.exercise-card')).toBeFocused();
    await expect(compared).toBeChecked();
    await expect(field('운동 이름')).toHaveValue('맨몸 스쿼트');
    await expect(field('세트')).toHaveValue('3');
    await expect(field('세트 사이 휴식 (초)')).toHaveValue('70');
    await expect(page.locator('.source-review pre')).toHaveText(source);
  });

  test('직접 편집은 자동 검색을 중단하고 설정을 보존하며 선택한 운동이나 날짜를 연다',async({page})=>{
    const {button,click,field,criterion,panel,compared}=await imported(page,compact);
    await field('운동 목적').fill('하체 밀기');
    await compared.check();
    await click('운동 대안 비교');
    await field('바꿀 장비 (선택)').selectOption('의자');
    await field('바꾸려는 이유').fill('동작 선호 변경');
    await field('유지할 목표').fill('첫 회차 한 종목만 조정');
    await click('대안 찾기');
    await expect(page.locator('.alternative-card')).toHaveCount(1);
    await criterion.selectOption('manual');
    await expect(button('대안 찾기')).toHaveCount(0);
    await expect(page.locator('.alternative-results')).toHaveCount(0);
    await criterion.selectOption('replace_exercise');
    await expect(field('유지할 목표')).toHaveValue('첫 회차 한 종목만 조정');
    await expect(field('바꿀 장비 (선택)')).toHaveValue('의자');
    await expect(page.locator('.impact-goals')).toBeVisible();
    await criterion.selectOption('manual');
    await button('운동 직접 편집').press('Enter');
    await expect(panel).toHaveCount(0);
    await expect(field('운동 이름')).toBeFocused();
    await expect(field('운동 이름')).toBeInViewport();
    await expect(compared).toBeChecked();
    await openAlternatives(page);
    await click('주간 대안');
    await criterion.selectOption('manual');
    await click('운동일 직접 편집');
    await expect(field('세션 날짜')).toBeFocused();
    await expect(field('세션 날짜')).toHaveValue('2027-03-02');
    await expect(compared).toBeChecked();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
  });
});

test('대안 조건을 열자마자 선택한 빠른 입력의 초점을 유지한다',async({page})=>{
  await page.setViewportSize({width:834,height:1112});
  const {button,field}=await imported(page,true);
  await button('운동 대안 비교').evaluate(trigger=>new Promise<void>(resolve=>{
    requestAnimationFrame(()=>{
      const buttons=document.querySelectorAll<HTMLButtonElement>('.alternative-panel .reason-shortcuts button');
      Array.from(buttons).find(item=>item.textContent==='동작 선호 변경')?.focus();
      requestAnimationFrame(()=>resolve());
    });
    trigger.focus();
    (trigger as HTMLButtonElement).click();
  }));
  await expect(button('동작 선호 변경')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(field('바꾸려는 이유')).toHaveValue('동작 선호 변경');
  await expect(field('바꾸려는 이유')).toBeFocused();
});

test('대안 결과가 뜨자마자 선택한 입력 버튼의 초점을 유지한다',async({page})=>{
  await page.setViewportSize({width:834,height:1112});
  const {button,click,field}=await imported(page,true);
  await click('운동 대안 비교');
  await button('동작 선호 변경').press('Enter');
  await expect(field('바꾸려는 이유')).toBeFocused();
  // Move focus after React inserts the results, before the scheduled scroll.
  await button('대안 찾기').evaluate(trigger=>new Promise<void>(resolve=>{
    requestAnimationFrame(()=>{
      const buttons=document.querySelectorAll<HTMLButtonElement>('.alternative-results button');
      Array.from(buttons).find(item=>item.textContent==='운동 목적 입력')?.focus();
      requestAnimationFrame(()=>resolve());
    });
    trigger.focus();
    (trigger as HTMLButtonElement).click();
  }));
  await expect(button('운동 목적 입력')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(field('운동 목적')).toBeFocused();
});

test('직접 편집으로 전환 후 돌아와도 이전 초안의 허가나 응답을 사용하지 않는다',()=>{
  const request:AlternativeRequest={scope:'session',objective:'extend_aerobic',goal:'상한 유지',reason:'일정 수정',
    targetMinutes:20,maxAddedAerobicMinutes:2,aerobicConfirmationKey:'이전 확인'};
  const open=comparisonReducer(null,{type:'open',request,results:{options:[]}});
  const manual=comparisonReducer(open,{type:'manual',active:true});
  expect(manual?.results).toBeNull();
  expect(manual?.request.aerobicConfirmationKey).toBeUndefined();
  const back=comparisonReducer(manual,{type:'manual',active:false});
  expect(back?.request.targetMinutes).toBe(20);
  expect(back?.request.maxAddedAerobicMinutes).toBe(2);
  expect(back?.request.aerobicConfirmationKey).toBeUndefined();
  expect(comparisonReducer(back,{type:'results',request,results:{options:[]}})).toBe(back);
});

import {walkTime} from './planTools';
import { expect, test, type Page } from '@playwright/test';
import { storageAction, olderWorkspace } from './vaultTask';
import { actions } from './browserTask';

const today='2026-12-14';
const nextStart='2026-12-21';
const internal=/회원에게 들음|기록 출처|수행 기록과 다음 계획|걷기 조정 반영/;

async function confirmPlan(page:Page,edition:number) {
  const {button,hit,fill,field}=actions(page);
  if(await button('검토·확정').isVisible())await hit('검토·확정');
  await expect(button('회원용 계획 확정')).toBeHidden();
  await hit('전체 계획 검토');
  await expect(page.locator('#work-review .review-status')).toHaveText('현재 버전 검토 완료');
  const approval=page.getByRole('checkbox',{name:/실행량·제한·부하/});
  await expect(approval).not.toBeChecked();
  await fill('계획 확인자','합성 확인자 '+edition);
  await expect(button('회원용 계획 확정')).toBeDisabled();
  await approval.check();
  await hit('회원용 계획 확정');
  await expect(button('확정본 '+edition+' · '+today)).toHaveAttribute('aria-pressed','true');
  await expect(field('확정본 회차 선택').locator('option')).toHaveCount(2);
  await expect(page.locator('.member-output')).not.toContainText(internal);
}

async function checkMemberView(page:Page,edition:number,date:string,minutes:number) {
  const {hit,fits}=actions(page);
  await hit('회원에게 보여주기');
  const viewer=page.getByRole('dialog',{name:'회원용 회차 안내'});
  await expect(viewer).toContainText('기간 계획서 '+edition+'판');
  await expect(viewer.locator('.member-session-date')).toContainText(date);
  const walk=viewer.getByRole('button',{name:/^\d+\. 걷기/}).locator('.movement-dose strong');
  await expect(walk).toHaveText(minutes+'분');
  await viewer.getByRole('button',{name:'모두 펼치기'}).click();
  await expect(viewer).not.toContainText(internal);
  await expect(viewer).not.toContainText('합성 확인자');
  await fits();
  await hit('다음 회차');
  await expect(viewer.getByRole('heading',{name:/^2회차/})).toBeVisible();
  await expect(walk).toHaveText('7분');
  await expect(viewer).not.toContainText(internal);
  await hit('닫기');
  await expect(viewer).toBeHidden();
}

async function startPlan(page:Page){
  const {button,hit,fill,field}=actions(page);
  // The first session, its confirmation and the report all fall on the same Seoul day.
  await page.clock.setFixedTime(new Date(today+'T01:00:00Z'));
  await page.goto('/?view=tools');
  await hit('새 운동계획 만들기');
  await field('우선 목표 / 케이스').selectOption('fitness');
  await fill('실제 나이','43');
  for(const choice of ['2회','20분','출퇴근 걷기','운동 처음','집','맨몸',
    '기본 정보와 운동 여건 확인','현재 불편한 증상 없음 확인','운동 제한 없음 확인'])await hit(choice);
  if(await button('계획 준비').isVisible())await hit('계획 준비');
  await expect(field('계획 시작일')).toHaveValue(today);
  await fill('계획 기간 (주)','1');
  await hit('운동계획 초안 만들기');
  const walk=walkTime(page);
  await expect(walk).toHaveValue('7');
  await confirmPlan(page,1);
  return walk;
}

for(const [width,height] of [[390,844],[834,1112],[1366,880]])test.describe('수행 기록과 다음 계획 '+width+'px',()=>{
  test.use({viewport:{width,height},hasTouch:width<1000,
    isMobile:async({browserName},use)=>use(width<1000 && browserName!=='firefox')});

  test('첫 회차의 실제 걷기만 다음 초안에 반영하고 두 확정본을 구분한다',async({page})=>{
    const {button,hit,field,fill,fits}=actions(page);
    const walk=await startPlan(page);
    await expect(field('확정본 회차 선택').locator('option:checked')).toHaveText('오늘 · 1회차 · 12/14');
    const handout=page.locator('.member-output .full-handout');
    const original=await handout.textContent();
    await expect(handout).toContainText('합성 확인자 1');

    await hit('수행 기록 · 다음 계획');
    const dialog=page.getByRole('dialog',{name:'수행 기록과 다음 계획'});
    const consent=field('같은 회원이며 수행 기록을 비교할 권한이 있습니다');
    await expect(dialog).toBeVisible();
    await expect(consent).not.toBeChecked();
    await consent.check();
    await field('기록 출처').selectOption('reported');
    await hit('모두 계획대로');
    await field('걷기 수행 상태').selectOption('changed');
    await fill('걷기 실제 시간 (분)','5');
    if(width===834){
      await page.setViewportSize({width:height,height:width});
      await expect(field('걷기 실제 시간 (분)')).toHaveValue('5');
      await fits();
      await page.setViewportSize({width,height});
    }
    await expect(field('걷기 실제 시간 (분)')).toHaveValue('5');
    await fits();
    await hit('기록 반영');
    await hit('다음 계획 조정');
    await expect(field('걷기 조정 반영')).not.toBeChecked();
    await field('걷기 조정 반영').check();
    await fill('다음 계획 시작일',nextStart);
    const health=field('현재 건강 상태와 운동 제한을 다시 확인했습니다');
    await expect(health).not.toBeChecked();
    await expect(button('다음 계획 초안 만들기')).toBeDisabled();
    await health.check();
    await fits();
    await hit('다음 계획 초안 만들기');
    await expect(dialog).toBeHidden();
    await expect(walk).toHaveValue('5');
    await confirmPlan(page,2);
    await checkMemberView(page,2,nextStart,5);

    await hit('확정본 1 · '+today);
    await expect(button('확정본 1 · '+today)).toHaveAttribute('aria-pressed','true');
    await expect(button('PDF 파일 받기')).toHaveCount(1);
    await expect(button('수행 기록 보기')).toHaveCount(1);
    await expect(button('수행 기록 · 다음 계획')).toHaveCount(0);
    expect(await handout.textContent()).toBe(original);
    await checkMemberView(page,1,today,7);
    await hit('계획 상담으로 돌아가기');
    await page.getByLabel('운동계획 질문').fill('시간은 어떻게 나눴나요?');
    await hit('묻기');
    const explanation=page.getByRole('log',{name:'운동계획 설명'});
    await expect(explanation).toContainText('걷기 시간은 5분');
    await expect(explanation).not.toContainText('최대 20분까지 배정');
  });
});

test('저장한 다음 초안을 복원한 뒤 이전 기록을 정정하면 잘못된 조정을 확정할 수 없다',async({page})=>{
  const {button,hit,field,fill}=actions(page);
  const walk=await startPlan(page);
  const consent=field('같은 회원이며 수행 기록을 비교할 권한이 있습니다');
  await hit('수행 기록 · 다음 계획');
  await consent.check();
  await field('기록 출처').selectOption('observed');
  await hit('모두 계획대로');
  await field('걷기 수행 상태').selectOption('changed');
  await fill('걷기 실제 시간 (분)','5');
  await hit('기록 반영');
  await hit('다음 계획 조정');
  await field('걷기 조정 반영').check();
  await field('현재 건강 상태와 운동 제한을 다시 확인했습니다').check();
  await hit('다음 계획 초안 만들기');
  await expect(walk).toHaveValue('5');
  await storageAction(page,'작업 저장');
  await expect(page.getByText(/현재 초안·확정 이력·확인값을/)).toBeVisible();
  const {saved}=await olderWorkspace(page);
  expect(saved.continuation).toEqual({draftId:saved.plan.id,finalId:saved.finals[0].snapshot.id});
  expect(saved.performances[0].source).toBe('observed');
  await page.reload();
  await storageAction(page,'저장한 운동계획');
  await expect(walk).toHaveValue('5');
  await hit('확정본 1');
  await hit('수행 기록 · 다음 계획');
  await expect(consent).not.toBeChecked();
  await consent.check();
  await hit('기록 수정');
  await field('걷기 수행 상태').selectOption('stopped');
  page.once('dialog',d=>d.dismiss());
  await hit('기록 반영');
  await expect(page.locator('.performance-dialog')).toContainText('초안을 유지했습니다');
  await expect(field('걷기 수행 상태')).toHaveValue('stopped');
  page.once('dialog',d=>d.accept());
  await hit('기록 반영');
  await hit('다음 계획 조정');
  await expect(page.locator('.performance-dialog')).toContainText('중단한 운동');
  await expect(button('다음 계획 초안 만들기')).toBeHidden();
  await hit('수행 기록 닫기');
  await hit('계획 상담으로 돌아가기');
  await expect(walk).toHaveValue('7');
});

test('서울 날짜가 바뀌면 작성한 기록은 보존하고 적용량과 건강 상태는 다시 확인한다',async({page})=>{
  const {button,hit,field,fill}=actions(page);
  await startPlan(page);
  await hit('수행 기록 · 다음 계획');
  await field('같은 회원이며 수행 기록을 비교할 권한이 있습니다').check();
  await field('기록 출처').selectOption('reported');
  await hit('모두 계획대로');
  await field('걷기 수행 상태').selectOption('changed');
  await fill('걷기 실제 시간 (분)','5');
  await hit('기록 반영');
  await hit('다음 계획 조정');
  const walk=field('걷기 조정 반영'), health=field('현재 건강 상태와 운동 제한을 다시 확인했습니다');
  await walk.check();
  await health.check();
  await expect(button('다음 계획 초안 만들기')).toBeEnabled();
  await page.clock.setFixedTime(new Date(today+'T15:01:00Z'));
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(health).not.toBeChecked();
  await expect(walk).not.toBeChecked();
  await expect(button('다음 계획 초안 만들기')).toBeDisabled();
  await expect(page.locator('.performance-dialog')).toContainText('계획 7분 → 실제 5분');
});

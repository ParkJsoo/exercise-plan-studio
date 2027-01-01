import {openSessionInfo} from './planTools';
import { expect, test, type Page } from '@playwright/test';
import { confirmationTime, seoulDate } from '../src/studio/dates';
import { actions } from './browserTask';
import { olderWorkspace, storageAction } from './vaultTask';

async function finalize(page:Page) {
  const {hit,fill,button}=actions(page);
  await page.clock.setFixedTime(new Date('2026-12-14T02:00:00Z'));
  await page.goto('/?view=tools');
  await hit('새 운동계획 만들기');
  await fill('실제 나이','41');
  for(const choice of ['2회','30분','출퇴근 걷기','맨몸 스쿼트 경험','집','맨몸','기본 정보와 운동 여건 확인',
    '현재 불편한 증상 없음 확인','운동 제한 없음 확인'])await hit(choice);
  if(await button('계획 준비').isVisible())await hit('계획 준비');
  await fill('계획 시작일','2026-12-14');
  await fill('계획 기간 (주)','2');
  await hit('운동계획 초안 만들기');
  if(await button('검토·확정').isVisible())await hit('검토·확정');
  await hit('전체 계획 검토');
  await fill('계획 확인자','합성 식별 정보');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await hit('회원용 계획 확정');
}

for(const width of [390,820,1320])test.describe('확정본 읽기 '+width+'px',()=>{
  test.use({viewport:{width,height:900},hasTouch:width<1000});
  test('선택 회차에서 운동별 안내를 읽고 전체 계획과 회원용 화면을 오간다',async({page},info)=>{
    const {hit,field,button,fits}=actions(page);
    await finalize(page);

    const sheet=page.locator('.member-output');
    const week=field('확정본 주차 선택');
    const session=field('확정본 회차 선택');
    const full=sheet.locator('.full-handout');
    const summary=sheet.getByRole('region',{name:'1회차 운동 안내'});
    await expect(full).toBeHidden();
    await expect(summary.getByRole('button',{name:/^1\. 준비 움직임/})).toBeInViewport();
    const squat=summary.getByRole('button',{name:/맨몸 스쿼트/});
    await expect(squat).toContainText('2세트 × 8회');
    await expect(squat).toContainText('휴식 60초');
    await squat.focus();
    await page.keyboard.press('Enter');
    await expect(squat).toHaveAttribute('aria-expanded','true');
    await expect(summary.getByText('조절·중단',{exact:true})).toBeVisible();
    await expect(squat).toBeFocused();
    // The automatic target changes in Seoul while the first session is being read.
    await page.clock.setFixedTime(new Date('2026-12-14T16:00:00Z'));
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect(session.locator('option').nth(1)).toContainText('다음 · 2회차');
    await expect(session).toHaveValue('0');
    await expect(squat).toBeFocused();
    await expect(squat).toHaveAttribute('aria-expanded','true');
    await page.keyboard.press('Enter');
    await expect(squat).toHaveAttribute('aria-expanded','false');
    await hit('모두 펼치기');
    await expect(summary.getByRole('button',{expanded:false})).toHaveCount(0);
    await hit('모두 접기');
    await expect(squat).toHaveAttribute('aria-expanded','false');
    await week.selectOption({label:'2주차'});
    await expect(session).toHaveValue('2');
    await expect(sheet.getByRole('region',{name:'3회차 운동 안내'})).toBeVisible();
    await expect(summary).toHaveCount(0);
    await session.selectOption('1');
    await expect(week.locator('option:checked')).toHaveText('1주차');
    await hit('전체 계획 보기');
    await expect(full).toBeVisible();
    await expect(full.locator('[data-plan-session]')).toHaveCount(4);
    await expect(full).toContainText('합성 식별 정보');
    await session.selectOption('3');
    await hit('회차 보기');
    const fourth=full.getByRole('heading',{name:/^4회차/});
    await expect(fourth).toBeFocused();
    await expect(fourth).toBeInViewport();
    await expect(button('회차 선택으로')).toBeInViewport();
    await hit('회차 선택으로');
    await expect(session).toBeFocused();
    await hit('선택 회차 보기');
    await expect(full).toBeHidden();
    await expect(sheet.getByRole('region',{name:'4회차 운동 안내'})).toBeVisible();
    await hit('회원에게 보여주기');
    const viewer=page.getByRole('dialog',{name:'회원용 회차 안내'});
    await expect(viewer).toContainText('4회차');
    await expect(viewer).not.toContainText('합성 식별 정보');
    await viewer.getByRole('button',{name:'모두 펼치기'}).click();
    const last=viewer.getByRole('listitem').last();
    await last.scrollIntoViewIfNeeded();
    await expect(last.getByText('조절·중단',{exact:true})).toBeVisible();
    await hit('운동 순서');
    await expect(viewer.getByRole('heading',{level:1})).toBeInViewport();
    await hit('이전 회차');
    await expect(viewer.getByRole('region',{name:'3회차 운동 안내'})).toBeVisible();
    await expect(viewer.getByRole('button',{expanded:true})).toHaveCount(0);
    await page.screenshot({path:info.outputPath('member.png')});
    await hit('닫기');
    await expect(session).toHaveValue('2');
    await expect(week.locator('option:checked')).toHaveText('2주차');
    await fits();
    await page.emulateMedia({media:'print'});
    await expect(full).toBeVisible();
    await expect(full.locator('[data-plan-session]').last()).toBeVisible();
    await expect(page.locator('.plan-jump')).toBeHidden();
    await expect(sheet.locator('.member-session')).toBeHidden();
  });
});

async function finalizeTwice(page:Page) {
  const {hit,fill}=actions(page);
  await finalize(page);
  await hit('계획 상담으로 돌아가기');
  await openSessionInfo(page);
  await fill('세션 이름','수정한 첫 회차');
  await hit('전체 계획 검토');
  await fill('계획 확인자','합성 확인자 2');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await hit('회원용 계획 확정');
}

test('전체 계획을 아래까지 읽고 이전 확정판을 열면 새로 선택한 회차와 날짜가 보인다',async({page})=>{
  await page.setViewportSize({width:1320,height:640});
  const {hit,field}=actions(page);
  await finalizeTwice(page);
  await hit('전체 계획 보기');
  const session=field('확정본 회차 선택');
  await session.selectOption('3');
  await hit('회차 보기');
  const first=page.getByRole('button',{name:/확정본 1 ·/});
  await expect(first).toContainText('확정본 1 · 2026-12-14');
  await expect(first).toBeInViewport();
  await first.click();
  await expect(first).toBeFocused();
  await expect(session).toHaveValue('0');
  await expect(session).toBeInViewport();
  await expect(page.locator('.session-title')).toBeInViewport();
  await expect(page.locator('.session-title')).not.toContainText('수정한 첫 회차');
});

test('확정일은 존재하는 날짜와 시각만 한국 시간으로 변환한다',()=>{
  for(const value of ['', '0', '2026-02-30T10:00:00Z', '2026-12-14T24:00:00Z'])expect(confirmationTime(value)).toBeNull();
  expect(seoulDate(confirmationTime('2026-12-14T14:59:59Z')!)).toBe('2026-12-14');
  expect(seoulDate(confirmationTime('2026-12-14T15:00:00.000Z')!)).toBe('2026-12-15');
});

test('이전 확정일이 비어 있어도 복원한 두 판의 원래 회차를 모두 읽을 수 있다',async({page})=>{
  const {hit}=actions(page);
  await finalizeTwice(page);
  await storageAction(page,'이 브라우저에 저장');
  const {id,saved}=await olderWorkspace(page);
  saved.finals[0].snapshot.confirmedAt='';
  await page.evaluate(({id,saved})=>localStorage.setItem(id,JSON.stringify(saved)),{id,saved});
  await page.reload();
  await storageAction(page,'저장한 운동계획');
  await hit('확정본 2');
  await expect(page.locator('.session-title')).toContainText('수정한 첫 회차');
  await hit('확정본 1 · 날짜 미확인');
  await expect(page.locator('.session-title')).not.toContainText('수정한 첫 회차');
  await hit('전체 계획 보기');
  await expect(page.locator('.full-handout')).toContainText('확정 날짜 미확인');
});

import {walkTime,setWalkTime} from './planTools';
import { expect, test, type Page } from '@playwright/test';
import { olderWorkspace, storageAction, submitPassword } from './vaultTask';
import { visitPrefix } from '../src/studio/visitStorage';
import { openAlternatives } from './planTools';
import { actions, expectRevisedWalk, output } from './browserTask';

// Same synthetic case as the single-visit delivery task. Build and confirm
// the actual first edition, including the visit-only preference decision.
async function interviewForWalk(page:Page){
  const {hit,field,fill}=actions(page);
  const question=page.locator('.guided-question');
  await page.goto('/?view=tools');
  await hit('상담 시작');
  await fill('나이 (선택)','43');
  await hit('면담 시작');
  await hit('면담 더보기');
  await hit('AI 중지');
  for(const [text,topic] of [['걷기는 어떻게 시작할까요?','place'],['집에서 20분 가능해요.','preference']]){
    await fill('면담 답변',text);
    await hit('답변 기록');
    await expect(question).toHaveAttribute('data-topic',topic);
  }
  for(const answer of ['걷기 선호','출퇴근 걷기','평지 보행 가능'])await hit(answer);
  await expect(page.locator('.guided-compare')).toBeVisible();
  await expect(page.locator('.guided-summary')).toContainText('걷기 선호');
  await hit('질문과 운동 여건 확인·반영');
  await expect(field('나이 (선택)')).toHaveValue('43');
  await expect(field('가능 시간 (분)')).toHaveValue('20');
  await expect(page.getByText(/활동 여건 확인함/)).toBeDisabled();
  await expect(page.getByRole('group',{name:'걷기 선호'})).toBeVisible();
  for(const name of ['현재 불편 없음 확인','운동 제한 없음 확인'])
    await expect(page.getByRole('button',{name})).toHaveAttribute('aria-pressed','false');
  await hit('현재 불편 없음 확인');
  await hit('운동 제한 없음 확인');
}

async function selectWalk(page:Page){
  const {hit,field,fill}=actions(page);
  await interviewForWalk(page);
  await field('이 장소에서 할 운동 추가').selectOption('walk');
  const touch=await page.evaluate(()=>matchMedia('(pointer: coarse)').matches);
  await expect(touch?page.getByRole('article',{name:'행동 1 편집'}):field('언제 시작할지')).toBeFocused();
  await expect(field('어디서 할지')).toHaveValue('집');
  await expect(field('행동 이름')).toBeHidden();
  await fill('언제 시작할지','저녁 식사 후');
  await expect(page.getByText('걷기 안내 문구 선택',{exact:true})).toBeVisible();
  await hit('이 문구로 작성하기');
  await expect(field('행동에 드는 시간 (분)')).toBeFocused();
  await fill('행동에 드는 시간 (분)','7');
  await fill('현장 수행 확인','합성 관찰 기록');
  await hit('합의한 행동으로 선택하고 검토 준비');
  await expect(field('오늘 상담의 요점')).toHaveValue(/저녁 식사 후.+집.+7분/);
}

test('합의 후 세부 조건을 수정하면 현장 확인과 자동 요점만 해제하고 직접 쓴 내용은 보존한다',async({page})=>{
  const {hit,field,fill}=actions(page);
  await selectWalk(page);
  await hit('행동 선택');
  const edit=page.getByText('운동과 안내 문구 수정',{exact:true});
  await edit.click();
  await expect(field('행동 이름')).toHaveValue('걷기');
  await fill('휴식 방법','필요할 때 멈추고 쉽니다.');
  await expect(field('현장 수행 확인')).toHaveValue('');
  await expect(field('선택 상태')).toHaveValue('candidate');
  await edit.click();
  await expect(page.locator('.visit-steps')).toContainText('필요할 때 멈추고 쉽니다.');
  await hit('검토 준비');
  await expect(field('오늘 상담의 요점')).toHaveValue('');
  await fill('오늘 상담의 요점','직접 작성한 요점');
  await hit('행동 선택');
  await fill('현장 수행 확인','다시 확인한 합성 기록');
  await hit('합의한 행동으로 선택하고 검토 준비');
  await expect(field('오늘 상담의 요점')).toHaveValue('직접 작성한 요점');
  await page.getByText('확인 사실·출처 추가',{exact:true}).click();
  const fact=field('안내문에 담을 확인 사실·출처 (선택)');
  await fact.pressSequentially('test');
  await expect(fact).toHaveValue('test');
  await hit('행동 선택');
  await page.getByText('다른 행동 추가',{exact:true}).press('Enter');
  await page.getByRole('button',{name:'운동 행동 직접 추가'}).press('Enter');
  const second=page.getByRole('article',{name:'행동 2 편집'});
  await expect(second).toBeFocused();
  await expect(second).toBeInViewport();
});

test('직접 추가한 운동에서 카드를 바꿔도 편집 중인 항목을 접지 않는다',async({page})=>{
  const {hit,field}=actions(page);
  await interviewForWalk(page);
  await hit('행동 선택');
  await hit('운동 행동 직접 추가');
  const card=field('비교할 운동 카드');
  await card.focus();
  await card.selectOption('walk');
  await expect(card).toBeFocused();
  await expect(field('행동 이름')).toHaveValue('걷기');
  await expect(field('행동 이름')).toBeVisible();
  await page.getByText('다른 행동 추가',{exact:true}).press('Enter');
  await page.getByRole('button',{name:'현재 정보로 후보 제안'}).press('Enter');
  await expect(page.getByRole('article',{name:'행동 2 편집'})).toBeFocused();
});

async function confirmWalk(page:Page){
  const {hit,field,fill}=actions(page);
  await selectWalk(page);
  await fill('오늘 상담의 요점','저녁 식사 후 집에서 걷기로 했어요.');
  await fill('확인 상담자','합성');
  await fill('방문자가 말한 내용·질문 기회 기록','합성 내부 기록');
  await hit('현재 상담 내용 검토');
  await expect(page.getByText(/상담자로서 안내문의 요점/)).toBeVisible();
  await hit('확인하고 안내문 확정');
  await expectRevisedWalk(field('방문자용 확정 안내문'),20,7);
}

for(const [width,height] of [[1366,880],[834,1112],[390,844]])test.describe('상담에서 기간 계획으로 '+width+'px',()=>{
  test.use({viewport:{width,height},hasTouch:width<1000,
    isMobile:async({browserName},use)=>use(width<1000 && browserName!=='firefox')});

  test('기간 조건 대조를 취소했다가 새 계획을 수정·확정·전달하고 원래 상담으로 돌아온다',async({page},info)=>{
    const {button,field,fill,hit,fits}=actions(page);
    const shot=async(name:string)=>{
      await fits();
      await page.screenshot({path:info.outputPath(name+'.png')});
    };
    await confirmWalk(page);
    const guide=field('방문자용 확정 안내문');
    const edition=button('안내문 1판 · 미전달');
    await expect(edition).toHaveAttribute('aria-pressed','true');
    await expect(guide).not.toContainText(/합성 내부 기록|합성 관찰 기록/);
    const original=await guide.innerText();

    const goal=field('기간 계획 목표');
    const consent=page.getByRole('checkbox',{name:/같은 내담자이며 위 내용이 지금도 유효함/});
    await hit('기간 계획 만들기');
    await expect(goal).toBeVisible();
    await expect(consent).not.toBeChecked();
    await hit('상담으로 돌아가기');
    await expect(edition).toHaveAttribute('aria-pressed','true');
    expect(await guide.innerText()).toBe(original);
    await hit('기간 계획 만들기');
    await expect(goal).toBeVisible();
    await expect(page.getByText(/43\s*세/).filter({visible:true}).first()).toBeVisible();
    await expect(page.getByText(/20\s*분/).filter({visible:true}).first()).toBeVisible();
    await shot('plan-conditions');
    await goal.selectOption('fitness');
    await field('주당 가능 횟수').selectOption('2');
    await field('사용 장비').selectOption('none');
    await field('계획 기간').selectOption('1');
    const create=button('계획 초안 만들기');
    await expect(consent).not.toBeChecked();
    await expect(create).toBeDisabled();
    await consent.check();
    await expect(create).toBeEnabled();
    await hit('계획 초안 만들기');

    const walk=walkTime(page);
    await expect(page.locator('.exercise-card summary').filter({hasText:'걷기'}).first()).toBeVisible();
    if(width===834){
      await page.setViewportSize({width:height,height:width});
      await expect(page.locator('.exercise-card summary').filter({hasText:'걷기'}).first()).toBeVisible();
      await shot('plan-landscape');
      await page.setViewportSize({width,height});
    }
    await shot('plan-conversation');
    if(width!==390){
      const originalMinutes=await walk.inputValue();
      await openAlternatives(page);
      await hit('세션 대안');
      await fill('바꾸려는 이유','오늘은 시간을 줄여야 해요');
      await fill('단축 후 목표 시간 (분 이하)','15');
      await hit('대안 찾기');
      await expect(page.locator('.alternative-card').first()).toBeVisible();
      await expect(walk).toHaveValue(originalMinutes);
      await shot('plan-comparison');
      await page.locator('.session-plan .round-options > summary').click();
    }
    const review=async()=>{
      if(await button('검토·확정').isVisible())await hit('검토·확정');
      await hit('전체 계획 검토');
      await expect(page.locator('#work-review .review-status')).toHaveText('현재 버전 검토 완료');
    };
    const approval=page.getByRole('checkbox',{name:/실행량·제한·부하/});
    await review();
    await expect(approval).not.toBeChecked();
    await expect(button('회원용 계획 확정')).toBeDisabled();
    await approval.check();
    if(await button('계획·대안').isVisible())await hit('계획·대안');
    const minutes=Math.floor(Number(await walk.inputValue()))-1;
    expect(minutes).toBeGreaterThan(0);
    await setWalkTime(page,String(minutes));
    await expect(walk).toHaveValue(String(minutes));
    await expect(button('회원용 계획 확정')).toBeHidden();
    await review();
    await expect(approval).not.toBeChecked();
    await fill('계획 확인자','합성 계획 확인자');
    await expect(button('회원용 계획 확정')).toBeDisabled();
    await approval.check();
    await shot('plan-reviewed');
    await hit('회원용 계획 확정');

    const sheet=page.locator('.member-output');
    const privateText=/합성 내부 기록|합성 관찰 기록|저녁 식사 후 집에서 걷기로 했어요|걷기는 어떻게 시작할까요/;
    await expect(sheet).toContainText('회당 상한 20분 이내');
    await expect(sheet).not.toContainText(privateText);
    await expect(field('확정본 회차 선택').locator('option')).toHaveCount(2);
    await output(page,info,'visit-plan',3);
    await field('확정본 회차 선택').selectOption('0');
    await hit('회원에게 보여주기');
    const viewer=page.getByRole('dialog',{name:'회원용 회차 안내'});
    await expect(viewer).toContainText('회당 상한 20분 이내');
    await expect(viewer.getByRole('button',{name:/^\d+\. 걷기/}).locator('.movement-dose strong')).toHaveText(minutes+'분');
    await expect(viewer).not.toContainText(privateText);
    await expect(viewer).not.toContainText('합성 계획 확인자');
    await shot('plan-member');
    await hit('닫기');

    const confirm=page.waitForEvent('dialog').then(async dialog=>{
      await dialog.accept();
      return dialog;
    });
    const [closed]=await Promise.all([confirm,hit('상담으로 돌아가기')]);
    expect(closed.type()).toBe('confirm');
    expect(closed.message()).toMatch(/저장/);
    await expect(edition).toHaveAttribute('aria-pressed','true');
    expect(await guide.innerText()).toBe(original);
    await expectRevisedWalk(guide,20,7);
    await shot('visit-original');
  });
});

async function conditions(page:Page) {
  const {field,hit}=actions(page);
  await hit('기간 계획 만들기');
  await field('기간 계획 목표').selectOption('fitness');
  await field('주당 가능 횟수').selectOption('days');
  await hit('월');await hit('목');
  await field('사용 장비').selectOption('none');
  await field('계획 기간').selectOption('1');
  await field('같은 내담자이며 위 내용이 지금도 유효함').check();
}

test('장비 검색과 조건 변경, 인쇄와 이전 상담 보존, 별도 암호화 저장·복구를 확인한다', async({page})=>{
  const {field,hit,button}=actions(page);
  await confirmWalk(page);
  await storageAction(page,'이 기기에 저장');
  await expect(button('이 기기에 저장')).toHaveAttribute('data-dirty','false');
  const encrypted=()=>page.evaluate(prefix=>Object.entries(localStorage).filter(([k])=>k.startsWith(prefix)),visitPrefix);
  const before=await encrypted();
  expect(before).toHaveLength(1);
  await conditions(page);
  await page.emulateMedia({media:'print'});
  await expect(page.locator('.visit-plan-setup')).toBeHidden();
  await page.emulateMedia({media:'screen'});
  const check=field('같은 내담자이며 위 내용이 지금도 유효함');
  await field('사용 장비').selectOption('custom');
  const search=field('전체 장비 검색');
  await search.fill('밴드');
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await expect(field('기간 계획 목표')).toHaveValue('fitness');
  await check.check();
  await hit('장소별 장비 관리 시작');
  await expect(check).not.toBeChecked();
  await field('사용 장비').selectOption('none');
  await check.check();
  await hit('계획 초안 만들기');
  await expect(button('이 기기에 저장')).toHaveAttribute('data-dirty','true');
  await hit('이 기기에 저장');
  await expect(button('이 기기에 저장')).toHaveAttribute('data-dirty','false');
  const {saved}=await olderWorkspace(page);
  expect(saved.setup.visitOrigin).toMatchObject({edition:1,visitId:before[0][0].slice(visitPrefix.length)});
  expect(saved.member).toMatchObject({age:43,daysPerWeek:2,minutes:20,availableWeekdays:[1,4]});
  expect(saved.finals).toEqual([]);
  expect(JSON.stringify(saved)).not.toMatch(/합성 내부 기록|합성 관찰 기록|합성 계획 확인자|저녁 식사 후 집에서 걷기로 했어요|걷기는 어떻게 시작할까요/);
  expect(await encrypted()).toEqual(before);
  await hit('상담으로 돌아가기');
  await expect(button('안내문 1판 · 미전달')).toHaveAttribute('aria-pressed','true');
  await page.reload();
  await hit('저장한 운동계획');
  await submitPassword(page);
  await expect(page.locator('.visit-plan-origin')).toContainText('안내문 1판 기준');
  await expect(button('상담으로 돌아가기')).toHaveCount(0);
  await expect(button('이 기기에 저장')).toHaveAttribute('data-dirty','false');
});

test('다른 탭에서 상담을 변경하면 대조 중인 입력을 유지하고 새 계획만 막는다',async({page,context})=>{
  await confirmWalk(page);
  const {field,button,hit}=actions(page);
  await storageAction(page,'이 기기에 저장');
  await expect(button('이 기기에 저장')).toHaveAttribute('data-dirty','false');
  await conditions(page);
  const other=await context.newPage();
  await other.goto('/?view=tools');
  const second=actions(other);
  await second.hit('저장한 상담');
  await submitPassword(other);
  await other.getByRole('button',{name:/보관 번호 .* 열기/}).click();
  await second.hit('선택한 상담 열기');
  await second.fill('오늘 해결할 질문','확인 내용을 수정합니다');
  await second.hit('이 기기에 저장');
  await expect(page.getByRole('alert')).toContainText('다른 화면에서 상담이 변경');
  await expect(field('기간 계획 목표')).toHaveValue('fitness');
  await expect(button('계획 초안 만들기')).toBeDisabled();
  await hit('상담으로 돌아가기');
  await expect(button('기간 계획 만들기')).toHaveCount(0);
  await other.close();
});

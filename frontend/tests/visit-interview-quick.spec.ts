import {expect,test,type Page} from '@playwright/test';
import {actions} from './browserTask';

async function start(page:Page){
  const a=actions(page);
  await page.goto('/?view=tools');
  for(const name of ['상담 시작','면담 시작','면담 더보기','AI 중지'])await a.hit(name);
  return a;
}

test('걷기 상담은 입력 없이 운동 여건까지 기록하고 건강 상태는 비워 둔다',async({page})=>{
  const {hit,button,field}=await start(page);
  for(const name of ['걷기는 어떻게 시작할까요?','산책로','20분','걷기 선호','출퇴근 걷기','평지 보행 가능'])await hit(name);
  await expect(page.locator('.guided-summary')).toContainText('걷기는 어떻게 시작할까요?');
  await hit('질문과 운동 여건 확인·반영');
  await expect(field('가능한 장소 직접 기록')).toHaveValue('산책로');
  await expect(field('가능 시간 (분)')).toHaveValue('20');
  for(const label of ['현재 불편 없음 확인','운동 제한 없음 확인'])
    await expect(button(label)).toHaveAttribute('aria-pressed','false');
});

test('다른 문의를 열어도 기록은 그대로이며 잘못 누른 문의만 취소할 수 있다',async({page})=>{
  const {hit,button,field}=await start(page);
  await hit('운동을 매번 그만둬요');
  await hit('교대 근무');
  await hit('다른 문의');
  await expect(button('주말 오전')).toBeVisible();
  await field('면담 답변').fill('작성 중');
  await expect(button('주말 요금 문의')).toBeDisabled();
  await expect(field('면담 답변')).toHaveValue('작성 중');
  await field('면담 답변').clear();
  await hit('주말 요금 문의');
  await expect(page.locator('.guided-summary')).toContainText('주말 요금은 어디서 확인하나요?');
  await hit('방금 답변 취소');
  await expect(button('주말 요금 문의')).toHaveCount(0);
  await hit('주말 오전');await hit('체육관');
  await expect(page.locator('.guided-compare')).toBeVisible();
  await hit('면담 원문');
  await expect(page.locator('.guided-transcript')).toContainText('교대 근무');
  await expect(page.locator('.guided-transcript')).not.toContainText('요금');
});

test('직접 입력한 불편이나 제한을 다른 문의 선택으로 건너뛸 수 없다',async({page})=>{
  const {hit,button,fill}=await start(page);
  await hit('다른 문의');
  await fill('면담 답변','요즘 무릎 통증이 있어요.');
  await hit('답변 기록');
  await expect(button('다른 문의')).toHaveCount(0);
  await expect(page.locator('.guided-question')).toHaveAttribute('data-topic','hold');
});

test('다른 문의에서 직접 쓴 질문은 장소 답변에 섞이지 않는다',async({page})=>{
  const {hit,button,field}=await start(page);
  await hit('운동 시작');
  await hit('다른 문의');
  await expect(field('면담 답변')).toHaveAttribute('placeholder','다른 문의 직접 입력');
  await field('면담 답변').fill('주차장 이용 방법');
  await field('면담 답변').press('Enter');
  await hit('면담 기록 보기 및 수정');
  await expect(page.locator('.guided-transcript article').first()).toContainText('새로 문의하신 내용');
  await expect(page.locator('.guided-transcript article').first()).toContainText('주차장 이용 방법');
  await expect(button('장소 정정')).toHaveCount(0);
});

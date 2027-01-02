import {expect,test} from '@playwright/test';
import {addDays} from '../src/studio/dates';
import {initial, type Session} from '../src/studio/bodyChat/session';
import {weekMember} from '../src/studio/personal/planBridge';
import {startingWeek} from '../src/studio/personal/startingWeek';
import {changedResult,followingWeek,readyForNext,recordResult} from '../src/studio/personal/weekReview';
import {validate} from '../src/studio/personal/recordsSchema';
import type {PersonalWeek} from '../src/studio/personal/records';

const start='2026-12-14';
const last=addDays(start,4);
const session:Session={...initial,phase:'exercise',answers:{goal:'체력 키우기',activity:'규칙적인 운동',
  experience:'맨몸 운동 경험',place:'집',minutes:'20분',frequency:'주 2회',weekdays:'월·금',equipment:'장비 없음'}};
function fixture():PersonalWeek{
  const plan=startingWeek(weekMember(session,43,start),session.answers,start);
  return {age:43,checkedOn:start,plan};
}
test('결과는 정확한 날짜와 회차에만 연결하고 미기록·미래·중복·오래된 결과를 거절한다',()=>{
  const before=fixture();
  const [a,b]=before.plan.sessions;
  expect(()=>recordResult(before,b,'hard',start)).toThrow();
  expect(()=>recordResult(before,a,'unknown',start)).toThrow();
  const first=recordResult(before,a,'hard',start);
  expect(()=>followingWeek(first,start)).toThrow();
  expect(recordResult(first,a,'',start).checkIns).toEqual([]);
  const complete=recordResult({...first,checkedOn:last},b,'missed',last);
  const saved={session,week:complete,id:'test',savedAt:last+'T04:00:00.000Z'};
  expect(validate([saved])[0].week?.checkIns).toEqual(complete.checkIns);
  const [r1,r2]=complete.checkIns!;
  for(const checkIns of [[r1,r1],[{...r1,date:last}],[{...r2,sessionId:'other'}],[{...r1,result:'unknown'}]]){
    expect(()=>validate([{...saved,week:{...complete,checkIns}}])).toThrow();
  }
  const stale=addDays(start,7);
  expect(readyForNext({...complete,checkedOn:stale},stale)).toBe(false);
  const modified=structuredClone(before.plan);
  modified.sessions[0].exercises[1].sets=1;
  expect(changedResult(complete,modified)?.date).toBe(start);
  const next=followingWeek(complete,last);
  expect(next.reduced).toHaveLength(2);
  expect(next.plan.id).not.toBe(before.plan.id);
  expect(next.plan.startDate).toBe(stale);
  expect(next.plan.sessions[0].exercises[1].sets).toBe(1);
  expect(before.plan.sessions[0].exercises[1].sets).toBe(2);
  expect(next.plan.sessions[1].exercises.find(e=>e.kind==='aerobic')?.minutes).toBe(6);
});

test('실제 완료한 분량을 유지하고 이미 1세트인 힘든 회차는 반복만 한 번 줄인다',()=>{
  const week=fixture();
  const [a,b]=week.plan.sessions;
  a.exercises[1].sets=1;
  a.exercises.find(e=>e.kind==='aerobic')!.minutes=4.1;
  const first=recordResult(week,a,'hard',start);
  const full=recordResult({...first,checkedOn:last},b,'easy',last);
  const next=followingWeek(full,last).plan;
  expect(next.sessions[0].exercises[1].reps).toBe(a.exercises[1].reps!-1);
  expect(next.sessions[0].exercises[1].sets).toBe(1);
  expect(next.sessions[0].exercises.find(e=>e.kind==='aerobic')?.minutes).toBe(3.1);
  expect(next.sessions[1].exercises.map(({id,...e})=>e)).toEqual(b.exercises.map(({id,...e})=>e));
});

test('회차별 체감을 저장하고 날짜가 지나면 상태 재확인 후 다음 주에만 반영한다',async({page})=>{
  await page.clock.setFixedTime(new Date(start+'T04:00Z'));
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const pass=()=>page.getByLabel('개인 상담 비밀번호').fill('example-feedback-only');
  const save=async(first=false)=>{
    await click('계획 저장');await pass();
    if(first)await page.getByLabel('비밀번호 확인').fill('example-feedback-only');
    await click('이 브라우저에 저장');
    await expect(page.getByRole('button',{name:'저장됨'})).toBeVisible();
  };
  const result=page.getByLabel('이 회차는 어땠나요?');
  const day=page.getByRole('region',{name:'선택한 회차'});
  const second=()=>page.getByRole('button',{name:/2회차 ·/}).click();
  await page.goto('/');
  for(const item of ['운동계획 상담 바로 시작','체력 키우기','규칙적인 운동','집','20분','맨몸 운동 경험','주 2회','월','금','요일 확인','장비 없음','내 계획 만들기'])await click(item);
  await page.getByLabel('만 나이').fill('43');
  await page.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  await result.selectOption('hard');
  await second();
  await expect(result).toHaveCount(0);
  await save(true);
  await page.clock.setFixedTime(new Date(last+'T04:00Z'));
  await page.reload();await click('내 운동');await pass();await click('기록 열기');await click('계획 열기');
  await expect(day).toContainText('버거웠어요');
  await expect(result).toHaveCount(0);
  await click('둘 다 없어요 · 계획 수정하기');
  await second();await result.selectOption('steady');
  await save();
  await click('다음 주 초안 보기');
  await expect(day).toContainText('2026-12-21');
  await expect(day).toContainText('1세트 × 8회');
  await expect(day).toContainText('걷기6분');
  await expect(result).toHaveCount(0);
  await second();
  await expect(day).toContainText('2세트 × 8회');
  await click('변경 되돌리기');
  await expect(result).toHaveValue('steady');
  await click('다음 주 초안 보기');
  await save();
  await page.reload();await click('내 운동');await pass();await click('기록 열기');
  await expect(page.getByRole('button',{name:'계획 열기'})).toHaveCount(3);
  await page.getByRole('button',{name:'계획 열기'}).nth(1).click();
  await click('둘 다 없어요 · 계획 수정하기');
  await result.selectOption('hold');
  await expect(page.getByRole('alert')).toContainText('보류');
  await expect(page.getByRole('button',{name:'내 계획 PDF 받기'})).toHaveCount(0);
});

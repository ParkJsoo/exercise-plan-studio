import {expect,test} from '@playwright/test';
import {initial, type Session} from '../src/studio/bodyChat/session';
import {addDays} from '../src/studio/dates';
import {weekMember} from '../src/studio/personal/planBridge';
import {startingWeek} from '../src/studio/personal/startingWeek';
import {followingWeek,recordResult} from '../src/studio/personal/weekReview';

const start='2026-12-14';

test('8주 동안 네 목표의 날짜와 회차가 분리되고 더 줄일 수 없으면 원본을 보존한다',()=>{
  for(const goal of ['체력 키우기','체지방 관리','근력 키우기','근비대']){
    const session:Session={...initial,phase:'exercise',answers:{goal,activity:'생활 속 걷기',
      experience:'운동 처음',place:'집',minutes:'20분',frequency:'주 2회',weekdays:'월·금',equipment:'장비 없음'}};
    let plan=startingWeek(weekMember(session,43,start),session.answers,start);
    const ids=new Set<string>();
    const original=structuredClone(plan);
    for(let i=0;i<8;i++){
      const monday=addDays(start,7*i),friday=addDays(monday,4);
      const [a,b]=plan.sessions;
      expect([plan.startDate,a.date,b.date]).toEqual([monday,monday,friday]);
      for(const item of [plan,a,b,...a.exercises,...b.exercises]){
        expect(ids.has(item.id)).toBe(false);
        ids.add(item.id);
      }
      const first=recordResult({plan,age:43,checkedOn:monday},a,'partial',monday,'burden');
      const full=recordResult({...first,checkedOn:friday},b,'easy',friday);
      const snapshot=structuredClone(full);
      const withoutIds=(row:typeof a)=>row.exercises.map(({id,...exercise})=>exercise);
      const expected=withoutIds(original.sessions[0]);
      for(const ex of expected){
        if(ex.kind==='resistance')ex.reps=Math.max(1,ex.reps!-i);
        if(ex.kind==='aerobic')ex.minutes=Math.max(1,ex.minutes!-i);
      }
      expect(withoutIds(a)).toEqual(expected);
      expect(withoutIds(b)).toEqual(withoutIds(original.sessions[1]));
      const atMinimum=expected.every(ex=>ex.kind==='resistance'?ex.reps===1:ex.kind!=='aerobic'||ex.minutes===1);
      if(atMinimum){
        expect(()=>followingWeek(full,friday)).toThrow(monday+' 회차는 더 줄일 수 없어요. 다음 주 '+addDays(monday,7));
        const keep=recordResult(full,a,'partial',friday,'keep');
        plan=followingWeek(keep,friday).plan;
      }else{
        plan=followingWeek(full,friday).plan;
      }
      expect(full).toEqual(snapshot);
    }
    expect(plan.startDate).toBe('2027-02-08');
  }
});

test('서울 자정에 미저장 기록을 구별하고 연말 네 주의 초안과 이전 저장본을 다시 연다',async({page})=>{
  const btn=(name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'});
  const click=(name:string|RegExp)=>btn(name).click();
  const result=page.getByLabel('이 회차는 어땠나요?');
  const choice=page.getByLabel('이유와 다음 주 분량');
  const day=page.getByRole('region',{name:'선택한 회차'});
  const password='synthetic-repeat-only';
  const pass=()=>page.getByLabel('개인 상담 비밀번호').fill(password);
  const save=async(first=false)=>{
    await click('계획 저장');await pass();
    if(first)await page.getByLabel('비밀번호 확인').fill(password);
    await click('이 브라우저에 저장');
    await expect(btn('저장됨')).toBeVisible();
  };
  const open=async(count:number,index:number)=>{
    await page.reload();await click('내 운동');await pass();await click('기록 열기');
    await expect(btn('계획 열기')).toHaveCount(count);
    await btn('계획 열기').nth(index).click();
    await expect(result).toHaveCount(0);
    await expect(page.getByText('저장한 계획이에요')).toBeVisible();
    await click('둘 다 없어요 · 계획 수정하기');
  };
  const clock=(days:number,time:string)=>page.clock.setFixedTime(new Date(addDays(start,days)+'T'+time+'+09:00'));
  await clock(0,'23:59');
  await page.goto('/');
  for(const item of ['운동계획 상담 바로 시작','체력 키우기','생활 속 걷기','집','20분','운동 처음','주 2회','월','금','요일 확인','장비 없음','내 계획 만들기'])await click(item);
  await page.getByLabel('만 나이').fill('43');
  await page.getByLabel('둘 다 없어요').check();
  await click('일주일 계획 받기');
  for(let i=0;i<4;i++){
    if(i){await clock(7*i,'23:59');await open(2*i,0);}
    await expect(result).toHaveValue('');
    await result.selectOption('partial');await choice.selectOption(i%2?'schedule':'burden');
    await clock(7*i+1,'00:00');
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect(btn('둘 다 없어요 · 계획 수정하기')).toBeVisible();
    await expect(page.getByText('저장하지 않은 변경이 있어요')).toBeVisible();
    await expect(btn('계획 저장')).toHaveCount(0);
    await expect(result).toHaveCount(0);
    await clock(7*i+4,'12:00');
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await click('둘 다 없어요 · 계획 수정하기');
    await expect(choice).toHaveValue(i%2?'schedule':'burden');
    await click(/2회차 ·/);await result.selectOption('steady');
    await save(i===0);
    await click('다음 주 초안 보기');
    await expect(day).toContainText(addDays(start,7*(i+1)));
    await expect(day).toContainText(i<2?'1세트 × 7회':'1세트 × 6회');
    await expect(result).toHaveCount(0);
    await save();
  }
  const notice=page.getByText(/^저장했어요\. 홈의/);
  await expect(notice).toBeVisible();
  await clock(26,'00:00');
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(page.getByText('저장한 계획이에요')).toBeVisible();
  await expect(notice).toHaveCount(0);
  await click('둘 다 없어요 · 계획 수정하기');
  await expect(btn('계획 저장')).toBeVisible();
  await expect(notice).toHaveCount(0);
  await open(8,7);
  await expect(day).toContainText(start);
  await expect(day).toContainText('1세트 × 8회');
  await expect(choice).toHaveValue('burden');
  await expect(day).toContainText('최근 7일을 벗어난 회차');
  await expect(btn('다음 주 초안 보기')).toHaveCount(0);
});

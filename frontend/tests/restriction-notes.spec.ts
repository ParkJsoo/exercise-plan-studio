import {expect,test} from '@playwright/test';
import {blankMember,generatePlan,reviewPlan,finalizePlan,proposeAlternatives,type Member} from '../src/studio/model';
const fact={status:'confirmed' as const,value:'면담 대조',source:'합성 면담',confirmedAt:'2026-12-10'};
function member(value:string):Member {
  return {...blankMember(),age:36,goal:'body_composition',experience:'기구 시연 확인',activity:'일상 걷기',
    equipment:['레그 프레스 머신','시티드 로우 머신','체스트 프레스 머신'],daysPerWeek:3,minutes:45,
    information:fact,health:{...fact,value},restrictions:{...fact,status:'not_applicable',value:''}};
}
test('금지 기록과 제한 없음은 생성·기존 계획 검토·대안·재확정 모두에서 대조한다',()=>{
  const m=member('통증 없음');
  const p=generatePlan(m,'2026-12-14',1);
  const before=finalizePlan(m,p,reviewPlan(m,p),'합성 확인자');
  for(const note of ['자전거 허용, 운동은 일체 금지','통증이 심해서 모든 운동 중단','통증이 있어 운동 중지','통증이 있는 상태로 운동 불가','운동 금지, 자전거는 허용','현재 운동 중단, 실내 자전거만 허용','운동을 해서는 안 됩니다','운동은 금합니다','모든 운동 금지','걷지 말 것','레그 프레스 금지','운동을 하지 마세요','걷기 금지']){
    const changed=member(note);
    expect(()=>generatePlan(changed,p.startDate,1),note).toThrow();
    const review=reviewPlan(changed,p);
    expect(review.findings.some(f=>f.blocking && f.detail.includes(note.split(',').find(part=>/금지|중단|중지/.test(part))?.trim()??note))).toBe(true);
    expect(()=>finalizePlan(changed,p,review,'합성 확인자')).toThrow();
    expect(proposeAlternatives(changed,p,{scope:'week',week:0,goal:'간격 유지',reason:'휴무',targetFirstDate:'2026-12-15'})).toEqual([]);
  }
  expect(before.member.health.value).toBe('통증 없음');
  expect(()=>finalizePlan(m,p,reviewPlan(m,p),'미확인')).toThrow();
});
test('제한이 아닌 문장과 과거·현재가 섞인 원문은 구분한다',()=>{
  for(const note of ['운동 금지 사항 없음','걷기 금지하지 않음','걷기 금지 해제','걷기 금지 아님','걷기 제한 없음','통증이 있으면 운동 중단','자전거 금지']){
    const m=member(note);
    expect(generatePlan(m,'2026-12-14',1).sessions).toHaveLength(3);
  }
  expect(()=>generatePlan(member('지난주 걷기 금지. 오늘부터 걷기 허용.'),'2026-12-14',1)).toThrow(/적용 범위/);
});

test('서로 다른 종목의 금지와 허용 문장을 나누어 검토한다',()=>{
  const m=member('체스트 프레스 머신 금지, 걷기 가능');
  const plan=generatePlan(member('대조 완료'),'2026-12-14',1);
  const ids=reviewPlan(m,plan).findings.filter(f=>f.blocking).map(f=>f.exerciseId);
  expect(ids.length).toBeGreaterThan(0);
  for(const id of ids) expect(plan.sessions.flatMap(s=>s.exercises).find(e=>e.id===id)?.name).toContain('체스트 프레스');
});

test('운동 후 증상 악화 부정과 조건부 중지는 운동 거절이 아니며 별도 금지는 보존한다',()=>{
  for(const note of ['맨몸 스쿼트 후 통증이 악화되지 않음','맨몸 스쿼트 후 통증이 생기면 중지',
    '맨몸 스쿼트 후 통증이 어제보다 심해지지는 않았습니다']) {
    const m=member(note);
    m.equipment=['맨몸'];
    const p=generatePlan(m,'2026-12-14',1);
    expect(p.sessions.flatMap(s=>s.exercises).some(e=>e.cardId==='squat')).toBe(true);
    finalizePlan(m,p,reviewPlan(m,p),'합성');
    for (const ban of ['맨몸 스쿼트 금지','맨몸 스쿼트는 하지 않음']) {
      m.health.value=note+'. '+ban;
      expect(()=>generatePlan(m,p.startDate,1),m.health.value).toThrow();
      expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성')).toThrow();
    }
  }
});

test('짧게 적은 운동 보류도 원문과 대조하고 이전 초안과 대안의 확정을 막는다',()=>{
  const m=member('현재 증상 없음');
  m.equipment=['맨몸'];
  const plan=generatePlan(m,'2026-12-14',2);
  const original=reviewPlan(m,plan);
  for (const note of ['당분간 스쿼트 하지 않기','스쿼트는 이번 달까지 쉬기','스쿼트는 안 하는 걸로 합의',
    '걷기는 당분간 금물','운동은 금물','운동 안 됨','당분간 운동 안 하기로 함','근력운동 안 함','걷기 운동 안 하기로 함','걷기 승인, 자전거 승인 모두 금물','걷기는 이번 주 내내 쉬기','맨몸 스쿼트 이번 달 내내 쉬기',
    '걷기 수술 후 쉬기','스쿼트 수술 뒤 쉬기','스쿼트 하지 않기, 걷기 가능']) {
    m.health.value=note;
    expect(()=>generatePlan(m,plan.startDate,2),note).toThrow();
    const review=reviewPlan(m,plan);
    expect(review.findings.some(f=>f.blocking && f.detail.includes(note.split(',')[0])),note).toBe(true);
    expect(()=>finalizePlan(m,plan,original,'합성 확인자')).toThrow();
    expect(()=>finalizePlan(m,plan,review,'합성 확인자')).toThrow();
    expect(proposeAlternatives(m,plan,{scope:'week',week:0,goal:'간격 유지',reason:'휴무',targetFirstDate:'2026-12-15'})).toEqual([]);
  }
  for (const note of ['스쿼트 후 60초 쉬기','스쿼트 세트 사이 쉬기','걷기 중 숨 쉬기','걷기 후 잠시 쉬기',
    '걷기 중 불편하면 쉬기','스쿼트 2분 동안 하기','걷기 중 지금 물 마시기','걷기 중 조금 물 마시기',
    '스쿼트 생략하지 않기','스쿼트 금지 해제','스쿼트 후 통증이 발생하지 않음']) {
    m.health.value=note;
    expect(()=>finalizePlan(m,plan,reviewPlan(m,plan),'합성 확인자'),note).not.toThrow();
  }
});

test('면담 결과의 명시적 금지 없음과 과거·조건부 기록을 구분한다',()=>{
  const clear=member('면담 결과 운동 금지 사항이 없습니다.');
  const plan=generatePlan(clear,'2026-12-14',1);
  expect(()=>finalizePlan(clear,plan,reviewPlan(clear,plan),'합성 담당자')).not.toThrow();
  for (const text of ['지난주 면담 결과 운동 금지 사항 없음','담당자가 허용하면 운동 금지 사항이 없습니다','면담 결과 운동 금지. 운동 금지 사항 없음']){
    const m=member(text);
    expect(()=>finalizePlan(m,plan,reviewPlan(m,plan),'합성 담당자'),text).toThrow();
  }
});

import { test, expect } from '@playwright/test';
import {
  blankMember, generatePlan, reviewPlan, alternativeObstacle, totals, proposeAlternatives, reviewIsCurrent,
  type Member, type TrainingProfile,
} from '../src/studio/model';

const day = '2026-12-14';
function example(profile: Partial<TrainingProfile> = {}): Member {
  const fact = {status:'confirmed' as const,source:'합성 기록',confirmedAt:'2026-12-11',value:'대면 확인'};
  return {
    ...blankMember(), goal:'fitness', age:32, daysPerWeek:3, minutes:45, equipment:['의자'],
    experience:'합성 동작 확인', activity:'합성 걷기', information:fact,
    health:{...fact,status:'not_applicable'}, restrictions:{...fact,status:'not_applicable',value:''},
    trainingProfile:{familiarResistanceIds:[],aerobicCardId:'walk',maxAerobicMinutes:null,maxResistanceSets:null,...profile},
  };
}

test('개인화 · 가능한 상한과 희망 횟수·시간을 나누고 합의한 분량을 자동 증량하지 않는다', () => {
  const member = {...example({startAerobicMinutes:8}), preferredDaysPerWeek:2, preferredMinutes:20};
  const plan = generatePlan(member,day,2);
  expect(plan.sessions.map(s=>s.date)).toEqual([day,'2026-12-17','2026-12-21','2026-12-24']);
  for (const s of plan.sessions) {
    expect(totals([s]).minutes).toBeLessThanOrEqual(20);
    expect(totals([s]).aerobicMinutes).toBe(8);
  }
  const review = reviewPlan(member,plan);
  expect(review.findings.filter(f=>f.blocking || f.title.includes('횟수'))).toEqual([]);
  const more = {...member,minutes:90,daysPerWeek:5,trainingProfile:{...member.trainingProfile!,maxAerobicMinutes:40}};
  expect(totals(generatePlan(more,day,2).sessions)).toEqual(totals(plan.sessions));
  expect(reviewIsCurrent(review,{...member,preferredMinutes:19},plan)).toBe(false);
  const change = {...member,preferredMinutes:17,preferredDaysPerWeek:1};
  const findings = reviewPlan(change,plan).findings;
  expect(findings.some(f=>!f.blocking && f.title==='희망 시간 초과')).toBe(true);
  expect(findings.some(f=>!f.blocking && f.title.includes('희망 횟수와 다름'))).toBe(true);
});

test('개인화 · 확인한 유산소가 있는 체성분 목표에서만 짧은 회차의 배분이 달라진다', () => {
  const base = {...example(),preferredMinutes:30};
  const dose = (m:Member)=>totals([generatePlan(m,day,1).sessions[0]]);
  expect(dose(base)).toMatchObject({sets:6,aerobicMinutes:17});
  const body = {...base,goal:'body_composition' as const};
  expect(dose(body)).toMatchObject({sets:3,aerobicMinutes:20});
  expect(dose({...body,trainingProfile:{...body.trainingProfile!,maxAerobicMinutes:10}})).toMatchObject({sets:6,aerobicMinutes:10});
  expect(dose({...body,trainingProfile:undefined})).toEqual(dose(base));
  expect(dose({...body,information:{...body.information,status:'unknown'}})).toEqual(dose(base));
});

test('개인화 · 근력은 같은 목적의 확인 동작 반복, 근비대는 확인된 동작을 순환한다', () => {
  for (const familiarOnly of [false,true]) {
    const base = example({familiarResistanceIds:['chair-squat','squat'],familiarOnly});
    const ids = (goal:Member['goal'])=>generatePlan({...base,goal},day,1).sessions
      .flatMap(s=>s.exercises.filter(e=>e.purpose==='하체 밀기').map(e=>e.cardId));
    expect(ids('strength')).toEqual(familiarOnly?['squat','squat','squat']:['squat','squat']);
    expect(ids('hypertrophy')).toEqual(familiarOnly?['squat','chair-squat','squat']:['squat','chair-squat']);
  }
});

test('개인화 · 근력·근비대에 합의한 유산소를 포함하고 임의로 단축하거나 대체하지 않는다', () => {
  for (const goal of ['strength','hypertrophy'] as const) {
    const m = {...example({aerobicCardId:'cycle',startAerobicMinutes:8.5}),goal};
    expect(()=>generatePlan(m,day,1)).toThrow('자전거');
    m.equipment.push('자전거');
    const plan = generatePlan(m,day,1);
    for (const session of plan.sessions) expect(session.exercises.find(e=>e.cardId==='cycle')?.minutes).toBe(8.5);
    expect(()=>generatePlan({...m,preferredMinutes:13},day,1)).toThrow('합의한 유산소 8.5분');
    const [option] = proposeAlternatives(m,plan,{scope:'session',sessionId:plan.sessions[0].id,reason:'시간',goal:'동작',keepVolume:'sets',targetMinutes:20});
    const findings = reviewPlan(m,option.plan).findings;
    expect(findings.some(f=>f.title.includes('시작 분량과 다름') && !f.blocking)).toBe(true);
    expect(findings.filter(f=>f.blocking)).toEqual([]);
  }
});

test('개인화 · 미확인 시작 요청과 명시 상한 충돌을 구분하고 재활 지시를 우선한다', () => {
  const valid = example({startAerobicMinutes:10});
  const plan = generatePlan(valid,day,1);
  for (const m of [
    {...valid,preferredDaysPerWeek:4},{...valid,preferredDaysPerWeek:1.5},{...valid,preferredMinutes:46},
    {...valid,preferredMinutes:9},example({startAerobicMinutes:10,maxAerobicMinutes:8}),
  ]) {
    expect(()=>generatePlan(m,day,1)).toThrow();
    expect(reviewPlan(m,plan).findings.some(f=>f.status==='conflict' && f.blocking)).toBe(true);
  }
  for(const m of [example({startAerobicMinutes:10,aerobicCardId:null}),
    {...valid,information:{...valid.information,status:'unknown' as const}},
    {...valid,information:{...valid.information,confirmedAt:'2099-01-01'}},
  ]) {
    expect(()=>generatePlan(m,day,1)).toThrow('기본 정보');
    expect(reviewPlan(m,plan).findings.some(f=>f.status==='unknown' && f.blocking)).toBe(true);
  }
  const m = {...valid,preferredDaysPerWeek:1,preferredMinutes:1};
  m.rehab = {status:'confirmed',protocol:'합성 지시',version:'1',source:'합성 확인표',stage:'합성 단계',functionalStatus:'동작 확인',
    restrictions:'목록에 한함',progression:'기능과 반응 재확인',confirmedBy:'합성 담당자',confirmedAt:'2026-12-11',maxSessionsPerWeek:2,
    allowed:[{exerciseId:'squat',role:'required',sets:2,reps:6,restSeconds:60,intensity:'합성 강도',instructions:'지시 범위만',
      load:'외부 부하 없음',adjustment:'중단 후 재확인'}]};
  const rehab = generatePlan(m,day,1);
  expect(rehab.sessions.map(s=>s.exercises.map(e=>e.cardId))).toEqual([['squat'],['squat']]);
  expect(reviewPlan(m,rehab).findings.filter(f=>f.blocking)).toEqual([]);
});

test('개인화 · 일반 회원도 미래 확인일이나 미확인 출처·내용으로 확정할 수 없다', () => {
  const m = example();
  const plan = generatePlan(m,day,1);
  for (const patch of [{activity:'미확인'},{experience:'확인 필요'}])
    expect(reviewPlan({...m,...patch},plan).findings.some(f=>f.memberField===('activity' in patch?'activity':'experience') && f.blocking)).toBe(true);
  for (const key of ['information','health','restrictions'] as const) {
    for (const patch of [{confirmedAt:'2099-01-01'},{source:'미확인'},{status:'confirmed' as const,value:'확인 필요'}]) {
      const pending = {...m,[key]:{...m[key],...patch}};
      const review = reviewPlan(pending,plan);
      expect(review.findings.some(f=>f.memberField===key && f.blocking)).toBe(true);
    }
  }
  expect(reviewPlan(m,plan).findings.filter(f=>f.blocking)).toEqual([]);
});

test('주간 대안 · 주 양 끝이나 가능 요일로 이동할 수 없으면 같은 날을 다시 권하지 않는다',()=>{
  const m={...example(),daysPerWeek:2};
  const p=generatePlan(m,day,1);
  const request={scope:'week' as const,objective:'reschedule_week' as const,week:0,reason:'일정',goal:'유지'};
  for (const targetFirstDate of [day,'2026-12-15',undefined]) {
    expect(alternativeObstacle({...m,availableWeekdays:[1,4]},p,{...request,targetFirstDate})).toContain('직접 조정');
  }
  p.sessions[1].date='2026-12-20';
  expect(alternativeObstacle(m,p,request)).toContain('직접 조정');
});

test('개인화 · 확인한 유산소를 우선 배치해도 분량·휴식·준비·정리를 유지한다',()=>{
  for (const startAerobicMinutes of [null,8]) for (const maxResistanceSets of [null,1]) {
    const m=example({startAerobicMinutes,maxResistanceSets});
    const first=(member:Member)=>generatePlan(member,day,1).sessions[0];
    const fit=first(m);
    const body=first({...m,goal:'body_composition'});
    expect(fit.exercises.at(-2)?.kind).toBe('aerobic');
    expect(body.exercises[1].cardId).toBe('walk');
    expect(body.exercises[0].cardId).toBe('warm-up');
    expect(body.exercises.at(-1)?.cardId).toBe('cool-down');
    expect(totals([body])).toEqual(totals([fit]));
    expect(totals([body]).aerobicMinutes).toBe(startAerobicMinutes??20);
    const values=(s:typeof body)=>s.exercises.map(e=>[e.cardId,e.sets,e.reps,e.restSeconds,e.minutes]).sort();
    expect(values(body)).toEqual(values(fit));
  }
  const base={...example(),goal:'body_composition' as const};
  for (const m of [{...base,trainingProfile:undefined},{...base,information:{...base.information,status:'unknown' as const}}])
    expect(generatePlan(m,day,1).sessions[0].exercises[1].kind).toBe('resistance');
});

test('최근 주간 구성 · 관찰 0회, 미확인, 희망과 가능 횟수를 구분한다',()=>{
  const m={...example(),recentSessions:1,recentWeekEnd:'2026-12-10'};
  expect(generatePlan(m,day,2).sessions).toHaveLength(2);
  expect(generatePlan({...m,recentSessions:8},day,2).sessions).toHaveLength(6);
  expect(generatePlan({...m,recentSessions:4,availableWeekdays:[1,4]},day,2).sessions).toHaveLength(4);
  const zero={...m,recentSessions:0};
  expect(()=>generatePlan(zero,day,1)).toThrow(/0회/);
  expect(generatePlan({...zero,preferredDaysPerWeek:1},day,1).sessions).toHaveLength(1);
  for (const patch of [{recentSessions:-1},{recentSessions:1.2},{recentWeekEnd:''},{recentWeekEnd:'2026-12-12'},{recentSessions:null}])
    expect(()=>generatePlan({...m,...patch},day,1)).toThrow(/최근/);
  const p=generatePlan(example(),day,1);
  expect(p.sessions).toHaveLength(3);
  const review=reviewPlan(m,p);
  expect(review.findings.some(f=>!f.blocking && f.title.includes('최근 운동 횟수보다 많음'))).toBe(true);
  expect(reviewPlan(m,generatePlan(m,day,1)).findings.some(f=>f.detail.includes('가능한 횟수보다 적게'))).toBe(false);
  expect(reviewIsCurrent(review,{...m,recentSessions:3},p)).toBe(false);
});

test('교체 대상의 이름과 목적이 어긋나면 다른 부위의 운동을 같은 목적이라고 제시하지 않는다',()=>{
  const m=example();
  const plan=generatePlan(m,day,2);
  const session=plan.sessions[0],ex=session.exercises.find(e=>e.cardId==='chair-squat')!;
  const request={scope:'exercise' as const,sessionId:session.id,exerciseId:ex.id,reason:'장비 변경',goal:'목적 유지'};
  const offers=()=>proposeAlternatives(m,plan,request);
  expect(offers().length).toBeGreaterThan(0);
  ex.purpose='상체 밀기';
  expect(offers()).toHaveLength(0);
  expect(alternativeObstacle(m,plan,request)).toContain('운동 이름·종류·목적');
  ex.cardId='custom';ex.name='의자 스쿼트';
  expect(offers()).toHaveLength(0);
  ex.purpose='하체 밀기';
  expect(offers().some(a=>a.title.includes('→ 의자 앉았다 일어나기'))).toBe(false);
  expect(offers().length).toBeGreaterThan(0);
  const other=session.exercises.find(e=>e.cardId==='wall-push')!;
  Object.assign(other,{name:'맨몸 스쿼트',purpose:'하체 밀기'});
  expect(offers().some(a=>a.title.includes('맨몸 스쿼트'))).toBe(false);
});

test('개인화 · 확인한 혼합 회차 우선순위와 저항 순서가 동작을 추가하지 않고 배분을 바꾼다',()=>{
  const base={...example({familiarResistanceIds:['bird-dog','wall-push'],leadResistanceId:'bird-dog'}),preferredMinutes:30};
  for (const goal of ['fitness','body_composition'] as const) for (const mixedPriority of ['aerobic','resistance'] as const){
    const m={...base,goal,trainingProfile:{...base.trainingProfile!,mixedPriority}};
    const plan=generatePlan(m,day,2);
    const s=plan.sessions[0];
    expect(s.exercises[1].kind).toBe(mixedPriority);
    expect(s.exercises.filter(e=>e.kind==='resistance')[0].cardId).toBe('bird-dog');
    expect(totals([s])).toMatchObject(mixedPriority==='aerobic'?{sets:3,aerobicMinutes:20}:{sets:6,aerobicMinutes:17});
    const capped=generatePlan({...m,trainingProfile:{...m.trainingProfile,maxAerobicMinutes:8,startAerobicMinutes:7}},day,1);
    expect(totals([capped.sessions[0]]).aerobicMinutes).toBe(7);
    expect(()=>generatePlan({...m,information:{...m.information,status:'unknown'}},day)).toThrow(/확인/);
  }
  expect(()=>generatePlan({...base,trainingProfile:{...base.trainingProfile!,leadResistanceId:'squat'}},day)).toThrow(/확인/);
  const excluded={...base,exerciseChoices:[{cardId:'bird-dog',kind:'exclude' as const,from:'',to:''}]};
  const plan=generatePlan(excluded,day,1);
  expect(plan.sessions.every(s=>s.exercises.every(e=>e.cardId!=='bird-dog'))).toBe(true);
  expect(reviewPlan(excluded,plan).findings.some(f=>f.title==='우선 동작 미포함')).toBe(true);
});

test('개인화 · 혼합 회차 우선순위는 목표를 바꾸면 적용 범위 안에서만 확인한다',()=>{
  const m=example({mixedPriority:'aerobic'});
  m.information.status='unknown';
  expect(()=>generatePlan(m,day)).toThrow(/우선순위/);
  for(const goal of ['strength','hypertrophy'] as const) {
    expect(()=>generatePlan({...m,goal},day)).not.toThrow();
  }
});

test('개인화 · 회차 단축 시 우선 동작 세트와 유산소를 동시에 지키는 별도 대안',()=>{
  const m=example({mixedPriority:'aerobic',leadResistanceId:'wall-push',familiarResistanceIds:['wall-push']});
  const plan=generatePlan(m,day,1);
  const s=plan.sessions[0], before=totals([s]);
  const req={scope:'session' as const,sessionId:s.id,reason:'시간 부족',goal:'분량 보전',targetMinutes:before.minutes-1};
  const options=proposeAlternatives(m,plan,req);
  const sets=(session:typeof s)=>session.exercises.find(e=>e.cardId==='wall-push')?.sets;
  expect(options.map(o=>o.title)).toEqual([expect.stringContaining('세트와 유산소 시간 유지'),'유산소 시간 유지','저항운동 세트 유지']);
  const [lead,regular]=options;
  expect(sets(lead.plan.sessions[0])).toBe(sets(s));
  expect(sets(regular.plan.sessions[0])).toBeLessThan(sets(s)!);
  expect(lead.changed).toContain('세트');
  for(const opt of options)expect(totals([opt.plan.sessions[0]]).minutes).toBeLessThanOrEqual(req.targetMinutes);
  expect(proposeAlternatives(m,plan,{...req,keepVolume:'sets'})).toHaveLength(1);
  expect(proposeAlternatives(m,plan,{...req,keepVolume:'aerobic'})).toHaveLength(2);
  expect(proposeAlternatives(m,plan,{...req,keepVolume:'aerobic',targetMinutes:before.aerobicMinutes})).toEqual([]);
  const without=example({mixedPriority:'resistance',familiarResistanceIds:['wall-push']});
  expect(proposeAlternatives(without,plan,req).map(o=>o.title)).toEqual(['저항운동 세트 유지','유산소 시간 유지']);
});

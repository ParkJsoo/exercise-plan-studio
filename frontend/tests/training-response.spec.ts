import { selectedPerformance } from '../src/studio/responseHistory';
import {expect,test} from '@playwright/test';
import {applyAlternative,blankMember,editPlan,generatePlan,finalizePlan,proposeAlternatives,reviewIsCurrent,reviewPlan,totals,type Member} from '../src/studio/model';
import {doseOptions,type ResistanceRecord} from '../src/studio/resistanceDose';
import {compatibleStart,emptyResponse,responseProposal,totalRepetitions,type TrainingResponse} from '../src/studio/trainingResponse';

const day='2027-01-04';
function setup(patch:Partial<TrainingResponse>={}) {
  const fact={source:'합성 문진',status:'confirmed' as const,value:'합성 조건 대조',confirmedAt:'2026-12-11'};
  const m:Member={...blankMember(),age:38,goal:'strength',daysPerWeek:2,minutes:30,
    activity:'합성 현장 관찰',experience:'동작 시연',equipment:['맨몸','의자'],information:fact,health:fact,
    restrictions:{...fact,status:'not_applicable',value:''},recentSessions:2,recentResistanceDays:2,recentWeekEnd:'2026-12-10',
    trainingProfile:{familiarOnly:true,familiarResistanceIds:['chair-squat','bird-dog'],
      aerobicCardId:null,maxResistanceSets:null,maxAerobicMinutes:null}};
  const response:TrainingResponse={rpe:6,targetRpe:6,rir:3,targetRir:3,fatigue:'usual',pain:'none',recovery:'ready',
    sameLoad:true,completed:true,checkedOn:'2026-12-09',priorOn:'',...patch};
  const row:ResistanceRecord={cardId:'chair-squat',equipmentKey:doseOptions(m,'chair-squat')[0].key,
    source:'합성 관찰',performedOn:'2026-12-07',observed:{sets:2,reps:8,restSeconds:93},start:null,response};
  if (response.priorOn) Object.assign(response,selectedPerformance(m,row,{performedOn:response.priorOn,checkedOn:'2026-12-06'}));
  m.trainingProfile!.resistanceRecords=[row];
  return {m,row,response};
}
const easy={rpe:4,rir:5,priorOn:'2026-12-02'};
for(const [name,patch,kind,sets,reps] of [
  ['목표와 일치',{},'maintain',2,8],
  ['노력 초과',{rpe:8},'reduce',2,7],
  ['같은 노력·다른 개인 목표',{rpe:8,targetRpe:8},'maintain',2,8],
  ['여유 부족',{rir:1},'reduce',2,7],
  ['여유 0도 실제 보고',{rpe:null,targetRpe:null,rir:0},'reduce',2,7],
  ['피로만 증가',{fatigue:'high'},'reduce',2,7],
  ['여유 있지만 한 날짜',{rpe:4,rir:5},'maintain',2,8],
  ['여유 있는 두 날짜',easy,'increase',2,9],
  ['기존 통증 개선만으로 증량하지 않음',{...easy,pain:'better'},'maintain',2,8],
  ['피로와 노력 중복 감량 방지',{rpe:9,rir:0,fatigue:'high'},'reduce',2,7],
] as const)test('수행 반응 · '+name,()=>{
  const {m,row}=setup(patch);
  const before=structuredClone(m);
  const suggestion=responseProposal(m,row);
  expect(suggestion).toMatchObject({kind,dose:{sets,reps,restSeconds:93}});
  expect(m).toEqual(before);
  expect(()=>generatePlan(m,day,2)).toThrow(/수행 반응/);
  row.start=suggestion.dose!;
  const plan=generatePlan(m,day,2);
  const final=finalizePlan(m,plan,reviewPlan(m,plan),'합성 확인');
  for(const session of final.plan.sessions){
    expect(session.exercises.find(e=>e.cardId===row.cardId)).toMatchObject({sets,reps,restSeconds:93});
    expect(session.exercises.find(e=>e.cardId==='bird-dog')).toMatchObject({sets:2,reps:6,restSeconds:60});
  }
  expect(row.observed.reps).toBe(8);
});

test('수행 반응 · 불명확한 척도·목표·날짜·회복·통증을 증량 근거로 사용하지 않는다',()=>{
  for (const patch of [{rir:0},{targetRpe:11},{rir:1.5},{rpe:-1},{targetRir:null},{rpe:null},
    {targetRpe:null,rpe:null,rir:null,targetRir:null},{checkedOn:'2026-12-07'},{checkedOn:'2999-03-01'},
    {priorOn:'2026-12-07'},{priorOn:'2026-12-10'},{sameLoad:false},{completed:false},
    {pain:'unknown'},{recovery:'unknown'},{recovery:'partial'},{fatigue:'unknown'}] as const) {
    const {m,row}=setup({...easy,...patch});
    expect(responseProposal(m,row).dose,JSON.stringify(patch)).toBeUndefined();
    row.start={...row.observed};
    expect(()=>generatePlan(m,day,2)).toThrow();
  }
});

test('수행 반응 · 새 통증·악화·미회복이 이전 합의와 기존 초안, 수기 전환, 가져오기보다 우선한다',()=>{
  const {m,row,response}=setup();
  row.start={...row.observed};
  const p=generatePlan(m,day,1);
  const review=reviewPlan(m,p);
  const old=finalizePlan(m,p,review,'합성');
  for(const patch of [{pain:'new'},{pain:'worse'},{recovery:'not_ready'}] as const) {
    Object.assign(response,{pain:'none',recovery:'ready'},patch);
    expect(reviewIsCurrent(review,m,p)).toBe(false);
    expect(()=>generatePlan(m,day,1)).toThrow(/수행 반응/);
    for(const origin of ['manual','generated','imported'] as const){
      const next=editPlan(p,d=>{
        d.origin=origin;
        for(const s of d.sessions){
          const ex=s.exercises.find(e=>e.cardId===row.cardId)!;
          Object.assign(ex,{cardId:'custom',name:'의자  앉았다 일어나기 (의자)',reps:1});
        }
      });
      expect(reviewPlan(m,next).findings.some(f=>f.blocking && f.title.includes('수행 반응'))).toBe(true);
      expect(()=>finalizePlan(m,next,reviewPlan(m,next),'합성')).toThrow();
    }
    expect(proposeAlternatives(m,p,{scope:'week',week:0,goal:'유지',reason:'이동'})).toEqual([]);
    expect(old.plan.sessions[0].exercises.find(e=>e.cardId===row.cardId)).toMatchObject({reps:8});
    const other=editPlan(p,d=>{for(const s of d.sessions)s.exercises=s.exercises.filter(e=>e.cardId!==row.cardId);});
    expect(reviewPlan(m,other).findings.some(f=>f.title.includes('수행 반응'))).toBe(false);
  }
});

test('수행 반응 · 임의 증량·짧은 휴식·쪼개기·정보 수정 후 과거 계획 재확정을 막는다',()=>{
  const {m,row,response}=setup({rpe:8});
  row.start={...row.observed};
  expect(()=>generatePlan(m,day,2)).toThrow(/선택한 시작량/);
  row.start=responseProposal(m,row).dose!;
  const p=generatePlan(m,day,2);
  for(const change of [{sets:3},{reps:8},{restSeconds:50},{duplicate:true}]){
    const next=editPlan(p,d=>{
      const ex=d.sessions[1].exercises.find(e=>e.cardId===row.cardId)!;
      if(change.duplicate)d.sessions[1].exercises.push({...ex,id:'second'});
      else Object.assign(ex,change);
    });
    expect(()=>finalizePlan(m,next,reviewPlan(m,next),'합성')).toThrow();
  }
  response.checkedOn='2026-12-12';
  expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성')).toThrow();
});

test('수행 반응 · 연속일 및 최근보다 많은 빈도, 최소 분량과 무응답을 구분한다',()=>{
  const {m,row}=setup(easy);
  m.trainingProfile!.familiarResistanceIds=[row.cardId];
  m.availableWeekdays=[7,1];
  const s=responseProposal(m,row);
  expect(s.dose).toEqual({sets:1,reps:8,restSeconds:93});
  row.start=s.dose!;
  expect(totals(generatePlan(m,day,2).sessions).sets).toBe(4);
  m.availableWeekdays=[1,4];m.recentSessions=m.recentResistanceDays=1;m.preferredDaysPerWeek=2;
  expect(responseProposal(m,row).kind).toBe('reduce');
  row.start=null;row.response=emptyResponse();
  const blank=generatePlan(m,day,1);
  delete row.response;
  expect(totals(generatePlan(m,day,1).sessions)).toEqual(totals(blank.sessions));
  row.observed={sets:1,reps:1,restSeconds:0};
  row.response={...setup({rir:0}).response};
  expect(responseProposal(m,row).kind).toBe('hold');
  m.goal='rehab';
  expect(responseProposal(m,row).dose).toBeUndefined();
});

test('수행 반응 · 실제 일정, 건강 정정과 공백을 없앤 수기 이름도 다시 대조한다',()=>{
  const {m,row,response}=setup(easy);row.start=responseProposal(m,row).dose!;
  const p=generatePlan(m,day,2);
  function blocked(plan:typeof p){
    expect(reviewPlan(m,plan).findings.some(f=>f.title.includes('수행 반응') && f.blocking)).toBe(true);
  }
  blocked(editPlan(p,d=>{d.sessions[1].date='2027-01-10';}));
  m.recentSessions=m.recentResistanceDays=1;blocked(p);m.recentSessions=m.recentResistanceDays=2;
  m.health={...m.health,value:'오늘 의자 앉았다 일어나기 시 통증 악화'};
  blocked(p);
  m.health={...m.health,value:'통증 악화 없음'};
  expect(responseProposal(m,row).kind).toBe('increase');
  response.recovery='partial';
  row.start=null;
  m.trainingProfile!.familiarOnly=false;
  blocked(editPlan(p,d=>{
    for(const s of d.sessions)for(const ex of s.exercises)if(ex.cardId===row.cardId)
      Object.assign(ex,{cardId:'custom',name:'의자앉았다일어나기',equipment:'맨몸'});
  }));
});

test('수행 반응 · 한 주의 실제 간격과 두 주 경계, 최저 반복, 통증 부재와 악화를 구분한다',()=>{
  const {m,row,response}=setup(easy);
  m.availableWeekdays=[1,7];m.trainingProfile!.familiarResistanceIds=[row.cardId];
  const one={startDate:day,weeks:1};
  for (const value of ['통증 악화는 없음','새로운 통증 없음','통증이 새로 발생하지 않음','통증 악화되지 않음','통증 악화 시 중지','통증이 심해지지 않음','통증이 심해지면 즉시 중단','통증이 악화되지 않았음','의자 앉았다 일어나기 중 통증이 새로 생기지 않음']){
    m.health={...m.health,value};
    expect(responseProposal(m,row,one).kind,value).toBe('increase');
  }
  expect(responseProposal(m,row,{...one,weeks:2}).dose?.sets).toBe(1);
  row.observed.reps=1;
  expect(responseProposal(m,row,one).kind).toBe('maintain');
  response.rpe=0;
  expect(responseProposal(m,row,one).kind).toBe('check');
  for(const value of ['오전 통증 악화 없음. 오후부터 통증이 더 심해짐','의자 앉았다 일어나기 통증 악화 시작','통증이 더 심해짐, 걷기도 어려움']){
    m.health={...m.health,value};
    expect(responseProposal(m,row,one).kind).toBe('hold');
  }
});

test('수행 반응 · 이후의 건강 기록에서 변화와 예방 안내를 분리하고 두 번째 신호도 대조한다',()=>{
  const {m,row}=setup(easy);
  for(const value of ['통증을 느꼈다','통증이 새로 느껴짐','통증이 생김','통증이 이전보다 심해졌다','통증이 전보다 증가','새로 통증이 발생',
    '통증 악화 소견 없음 그러나 지금 통증이 다시 생김','통증이 새롭게 나타남','통증이 다시 심해짐']){
    m.health={...m.health,value};
    expect(responseProposal(m,row).kind,value).toBe('hold');
  }
  for(const value of ['통증을 느끼면 즉시 중단','통증이 있으면 운동 중단','통증이 생길 경우 즉시 중단','통증이 나타나면 즉시 중단','새로운 통증이 발생하지 않음','통증 악화 소견 없음','통증 악화 시 운동을 멈추기',
    '통증 악화 여부 확인, 악화 없음','통증이 악화될 경우 운동 중지','통증이 심해짐 없음']){
    m.health={...m.health,value};
    expect(responseProposal(m,row).kind,value).toBe('increase');
  }
});

test('수행 반응 · 기존 통증 보고와 일치하는 건강 기록은 새 통증으로 해석하지 않는다',()=>{
  const {m,row}=setup({...easy,pain:'stable'});
  m.health={...m.health,value:'기존 통증 있음'};
  expect(responseProposal(m,row).kind).toBe('maintain');
  for(const value of ['새로운 통증 있음','새로 통증 있음','기존 통증이 지속되다가 오늘 악화됨','기존 통증이 지속되다가 오늘 더 심해짐']){
    m.health={...m.health,value};
    expect(responseProposal(m,row).kind,value).toBe('hold');
  }
  m.health={...m.health,value:'기존 통증 있음. 오늘 통증이 심해졌다'};
  expect(responseProposal(m,row).kind).toBe('hold');
});

test('수행 반응 · 잘못 입력한 운동당 상한을 시작량으로 제안하지 않는다',()=>{
  const {m,row}=setup(easy);
  for(const cap of [-2,0,1.5,21]){
    m.trainingProfile!.maxResistanceSets=cap;
    expect(responseProposal(m,row).dose).toBeUndefined();
  }
});

test('수행 반응 · 잘못된 회차를 주간 총반복에 더하지 않는다',()=>{
  const item={sets:2,reps:9};
  expect(totalRepetitions([item,item])).toBe(36);
  for(const sets of [-2,0,1.5,null,Number.MAX_SAFE_INTEGER])
    expect(totalRepetitions([item,{sets,reps:9}])).toBeNull();
});

test('수행 반응 · 새 초안의 해당 동작에만 동일 조건 확인을 안내하고 지난 목표를 처방하지 않는다',()=>{
  const {m,row}=setup({...easy,targetRpe:7.5});
  row.start=responseProposal(m,row).dose!;
  const plan=generatePlan(m,day,1);
  const exercises=plan.sessions.flatMap(s=>s.exercises);
  const selected=exercises.filter(e=>e.cardId===row.cardId);
  expect(selected.length).toBeGreaterThan(0);
  for(const e of selected){
    expect(e.load).toContain('지난 수행과 같은 부하');
    expect(e.intensity).toContain('반복 여유');
    expect(e.intensity).not.toMatch(/7.5|4~6/);
  }
  expect(exercises.filter(e=>e.cardId!==row.cardId).every(e=>!e.load.includes('지난 수행'))).toBe(true);
  delete row.response;
  expect(generatePlan(m,day,1).sessions.flatMap(s=>s.exercises).every(e=>!e.load.includes('지난 수행'))).toBe(true);
});

test('수행 반응 · 수행 기록을 삭제하면 기존 안내로 재확정할 수 없고 직접 정정하면 복구된다',()=>{
  const {m,row}=setup(easy);
  row.start=responseProposal(m,row).dose!;
  const plan=generatePlan(m,day,1);
  m.trainingProfile!.resistanceRecords=[];
  const review=reviewPlan(m,plan);
  expect(review.findings.some(f=>f.blocking && f.exerciseFields?.includes('load'))).toBe(true);
  expect(()=>finalizePlan(m,plan,review,'합성')).toThrow();
  const edited=editPlan(plan,draft=>{
    for(const s of draft.sessions)for(const e of s.exercises)
      if(e.cardId===row.cardId)e.load='추가 중량 없이 의자 높이를 직접 확인';
  });
  expect(()=>finalizePlan(m,edited,reviewPlan(m,edited),'합성')).not.toThrow();
});

test('수행 반응 · 두 회차의 기존 분량을 한 번에 한 회차씩 맞추고 남은 충돌은 확정 차단',()=>{
  for(const order of [[0,1],[1,0]]){
    const {m,row,response}=setup();
    row.start={...row.observed};
    let p=generatePlan(m,day,1);
    response.fatigue='high';
    row.start=responseProposal(m,row).dose!;
    for(const index of order){
      const session=p.sessions[index];
      const exercise=session.exercises.find(e=>e.cardId===row.cardId)!;
      const request={scope:'exercise',objective:'use_start',sessionId:session.id,exerciseId:exercise.id,
        goal:'합의량 반영',reason:'수행 후 반응'} as const;
      const findings=reviewPlan(m,p).findings;
      expect(findings.some(f=>f.blocking && f.sessionId===session.id && f.exerciseId===exercise.id)).toBe(true);
      expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성')).toThrow();
      response.recovery='partial';
      expect(proposeAlternatives(m,p,request)).toEqual([]);
      response.recovery='ready';
      const [option]=proposeAlternatives(m,p,request);
      expect(option).toBeDefined();
      const next=applyAlternative(m,p,option);
      expect(next.sessions[1-index]).toEqual(p.sessions[1-index]);
      p=next;
    }
    expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성')).not.toThrow();
  }
});

test('수행 반응 · 같은 회차의 다른 운동이 어긋나도 하나씩 수정하고 보류는 유지한다',()=>{
  const {m,row}=setup();
  row.start={...row.observed};
  const bird={...structuredClone(row),cardId:'bird-dog',equipmentKey:doseOptions(m,'bird-dog')[0].key};
  m.trainingProfile!.resistanceRecords!.push(bird);
  let plan=generatePlan(m,day,1);
  for(const item of [row,bird]){
    item.response!.fatigue='high';
    item.start=responseProposal(m,item).dose!;
  }
  for(const session of plan.sessions)for(const item of [row,bird]){
    const request={scope:'exercise',objective:'use_start',sessionId:session.id,
      exerciseId:session.exercises.find(e=>e.cardId===item.cardId)!.id,goal:'합의량',reason:'피로'} as const;
    bird.response!.pain='new';
    expect(proposeAlternatives(m,plan,request)).toEqual([]);
    bird.response!.pain='none';
    expect(()=>finalizePlan(m,plan,reviewPlan(m,plan),'합성')).toThrow();
    const [option]=proposeAlternatives(m,plan,request);
    expect(option).toBeDefined();
    plan=applyAlternative(m,plan,option);
  }
  expect(()=>finalizePlan(m,plan,reviewPlan(m,plan),'합성')).not.toThrow();
});

test('피로만 높으면 세트와 반복 중 작은 변화 한 가지를 비교하고 기존 합의도 대조한다',()=>{
  for(const [sets,reps,nextSets,nextReps] of [[2,12,2,11],[2,5,2,4],[1,8,1,7],[5,3,4,3],[6,2,5,2],[5,5,5,4]]){
    const {m,row}=setup({fatigue:'high'});
    row.observed={sets,reps,restSeconds:93};
    const proposal=responseProposal(m,row);
    expect(proposal.dose).toEqual({sets:nextSets,reps:nextReps,restSeconds:93});
  }
  const {m,row,response}=setup({fatigue:'high'});
  for(const [sets,reps] of [[1,8],[2,7],[1,6]]){
    row.start={sets,reps,restSeconds:100};
    const plan=generatePlan(m,day,1);
    expect(()=>finalizePlan(m,plan,reviewPlan(m,plan),'합성')).not.toThrow();
  }
  for(const [sets,reps,restSeconds] of [[1,9,93],[2,8,93],[2,7,90]]){
    row.start={sets,reps,restSeconds};
    expect(()=>generatePlan(m,day,1)).toThrow();
  }
  response.rir=0;row.start={sets:1,reps:8,restSeconds:93};
  expect(()=>generatePlan(m,day,1)).toThrow();
});

test('저반복에서 큰 자동 증감을 피하고 직접 합의한 감량도 과도한 노력을 그대로 두지 않는다',()=>{
  for(const reps of [1,2,3,4]){
    const {m,row,response}=setup(easy);
    row.observed.reps=reps;
    expect(responseProposal(m,row).kind).toBe('maintain');
    response.fatigue='high';
    expect(responseProposal(m,row).dose).toBeUndefined();
    expect(()=>generatePlan(m,day,1)).toThrow();
    row.start={...row.observed,sets:1};
    expect(()=>generatePlan(m,day,1)).not.toThrow();
    response.rpe=9;response.rir=1;
    expect(()=>generatePlan(m,day,1)).toThrow();
    if (reps>1) {
      row.start={...row.observed,reps:reps-1};
      expect(()=>generatePlan(m,day,1)).not.toThrow();
    }
  }
  for(const patch of [{rpe:5.9},{rir:1,targetRir:0}]){
    const {m,row}=setup({...easy,...patch});
    expect(responseProposal(m,row).kind).toBe('maintain');
  }
});

test('한 번의 최근 수행보다 다음 주 합계가 커지는 감량은 실제 같은 조건의 회차만 다시 대조한다',()=>{
  const {m,row}=setup({fatigue:'high'});
  m.trainingProfile!.familiarResistanceIds=[row.cardId];
  m.daysPerWeek=m.preferredDaysPerWeek=3;m.recentSessions=m.recentResistanceDays=1;
  const proposal=responseProposal(m,row);
  expect(proposal.dose).toBeUndefined();
  expect(proposal.reason).toMatch(/16회.*주 3회.*최대 5회/);
  row.start={...row.observed,sets:1};
  expect(()=>generatePlan(m,day,1)).toThrow(/24회.*16회/);
  row.start.reps=5;
  const plan=generatePlan(m,day,1);
  expect(()=>finalizePlan(m,plan,reviewPlan(m,plan),'합성')).not.toThrow();
  row.start.reps=8;
  expect(()=>finalizePlan(m,plan,reviewPlan(m,plan),'합성')).toThrow();
  row.performedOn='2026-11-27';
  expect(()=>generatePlan(m,day,1)).not.toThrow();
});

test('개인 목표와 1점 차이인 소수 노력도, 휴식 정수와 최근 두 수행일을 대조한다',()=>{
  const {m,row,response}=setup({...easy,rpe:7.2,targetRpe:8.2});
  const proposal=responseProposal(m,row);
  expect(proposal.kind).toBe('increase');
  row.start={...row.observed,restSeconds:93.2};
  expect(compatibleStart(row,proposal)).toBe(false);
  Object.assign(response,selectedPerformance(m,row,{performedOn:'2026-12-05',checkedOn:'2026-12-06'}));
  m.recentSessions=m.recentResistanceDays=1;
  expect(responseProposal(m,row).kind).toBe('check');
});

test('8주간 네 목표의 합의량과 회복 정보 변경을 회차별로 다시 대조한다',()=>{
  for(const goal of ['fitness','body_composition','strength','hypertrophy'] as const) {
    for(const [patch,kind] of [[{},'maintain'],[{rpe:9,rir:1},'reduce'],[{rpe:3,rir:6,priorOn:'2026-12-01'},'increase']] as const) {
      const {m,row,response}=setup(patch);
      Object.assign(m,{age:47,minutes:42,goal});
      m.trainingProfile!.familiarResistanceIds=['chair-squat','wall-push'];
      row.observed={sets:2,reps:10,restSeconds:87};
      if(response.priorOn) Object.assign(response,selectedPerformance(m,row,{performedOn:response.priorOn,checkedOn:'2026-12-02'}));
      const proposal=responseProposal(m,row);
      expect(proposal.kind).toBe(kind);
      row.start=proposal.dose!;
      const plan=generatePlan(m,'2026-12-18',8);
      const review=reviewPlan(m,plan);
      const final=finalizePlan(m,plan,review,'합성 대조',0,review);
      expect(final.plan.sessions).toHaveLength(16);
      for(const session of final.plan.sessions) {
        const movement=session.exercises.find(ex=>ex.cardId===row.cardId);
        expect(movement).toMatchObject(row.start);
        if(goal==='fitness'||goal==='body_composition')expect(session.exercises.some(ex=>ex.kind==='aerobic')).toBe(true);
        else expect(session.exercises.find(ex=>ex.cardId==='wall-push')!.intensity).toContain(goal==='strength'?'근력':'근비대');
        expect(movement!.intensity).toContain('마지막 세트의 노력도');
      }
      response.recovery='not_ready';
      expect(reviewIsCurrent(review,m,plan)).toBe(false);
      expect(()=>finalizePlan(m,plan,review,'합성 대조',0,review)).toThrow();
      expect(()=>generatePlan(m,'2026-12-18',8)).toThrow(/수행 반응/);
    }
  }
});

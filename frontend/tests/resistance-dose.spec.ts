import {loadWorkspace,saveWorkspace} from '../src/studio/storage';
import {memoChecks} from '../src/studio/memoDose';
import {test,expect} from '@playwright/test';
import {alternativeObstacle,applyAlternative,restorePlan,blankMember,editPlan,generatePlan,totals,reviewPlan,reviewIsCurrent,proposeAlternatives,finalizePlan, type Member} from '../src/studio/model';
import {doseOptions, type ResistanceRecord} from '../src/studio/resistanceDose';
import {stock} from '../src/studio/inventory';

const start='2026-12-14';
const observed={sets:3,reps:8,restSeconds:120};
function example(cardId='chair-squat') {
  const fact={value:'합성 확인',source:'합성 면담',status:'confirmed' as const,confirmedAt:'2026-12-10'};
  const m:Member={...blankMember(),age:32,daysPerWeek:3,minutes:45,equipment:['의자'],goal:'strength',
    experience:'의자 동작 확인',activity:'주 1회',information:fact,
    health:{...fact,value:'',status:'not_applicable'},restrictions:{...fact,value:'',status:'not_applicable'},
    trainingProfile:{familiarOnly:true,familiarResistanceIds:[cardId],aerobicCardId:null,maxResistanceSets:null,maxAerobicMinutes:null}};
  const row:ResistanceRecord={cardId,equipmentKey:doseOptions(m,cardId)[0]?.key??'',performedOn:fact.confirmedAt,
    source:'합성 기록',observed:{...observed},start:{sets:1,reps:5,restSeconds:90}};
  m.trainingProfile!.resistanceRecords=[row];
  return {m,row};
}

test('동작별 시작량 · 과거 수행과 합의를 구분하고 변경한 값으로만 분량을 계산한다',()=>{
  const {m,row}=example();
  const p=generatePlan(m,start,1);
  const review=reviewPlan(m,p);
  const snapshot=finalizePlan(m,p,review,'합성');
  expect(totals(p.sessions)).toMatchObject({sets:3,minutes:18.75});
  expect(p.sessions[0].exercises[1]).toMatchObject(row.start!);
  row.start={...observed};
  expect(reviewIsCurrent(review,m,p)).toBe(false);
  const more=generatePlan(m,start,1);
  expect(totals(more.sessions).sets).toBe(9);
  expect(totals(more.sessions).minutes).toBeCloseTo(33.6,9);
  expect(snapshot.plan.sessions[0].exercises[1].sets).toBe(1);
  row.start=null;
  expect(generatePlan(m,start,1).sessions[0].exercises[1]).toMatchObject({sets:2,reps:6,restSeconds:120});
});

test('동작별 시작량 · 출처·상한·휴식·최소 시간과 날짜를 확인하고 자동 축소하지 않는다',()=>{
  const {m,row}=example();
  row.start={...observed};
  expect(()=>generatePlan({...m,minutes:11},start,1)).toThrow(/2026-12-14.*120초.*11분/);
  expect(()=>generatePlan({...m,information:{...m.information,status:'unknown'}},start,1)).toThrow(/기본 정보/);
  m.trainingProfile!.maxResistanceSets=2;
  expect(()=>generatePlan(m,start,1)).toThrow(/상한 2세트/);
  m.trainingProfile!.maxResistanceSets=null;
  for (const patch of [{performedOn:'2999-01-02'},{source:'미확인'},{equipmentKey:'other'},{start:{...observed,restSeconds:null}},{observed:{...observed,reps:1.5}}]){
    const copy=structuredClone(m);
    Object.assign(copy.trainingProfile!.resistanceRecords![0],patch);
    expect(()=>generatePlan(copy,start,1)).toThrow();
  }
  const p=generatePlan(m,start,1);
  expect(proposeAlternatives(m,p,{sessionId:p.sessions[0].id,scope:'session',reason:'시간',goal:'근력',targetMinutes:9})).toEqual([]);
});

test('동작별 시작량 · 재활은 일반 계획의 수행 기록이나 합의량을 적용하지 않는다',()=>{
  const {m}=example();
  m.rehab={status:'confirmed',protocol:'합성',version:'1',source:'담당 기록',stage:'합성 단계',functionalStatus:'별도 확인',
    restrictions:'목록에 한함',progression:'진행 전 재확인',confirmedBy:'담당자',confirmedAt:'2026-12-10',sessionsPerWeek:1,maxSessionsPerWeek:1,
    allowed:[{role:'required',exerciseId:'chair-squat',sets:2,reps:4,restSeconds:30,intensity:'직접 확인',instructions:'확인 범위',load:'지시한 부하',adjustment:'이상 시 중단'}]};
  expect(generatePlan(m,start,1).sessions[0].exercises[0]).toMatchObject({sets:2,reps:4,restSeconds:30});
});

test('동작별 시작량 · 같은 장비의 여러 규격을 구분하고 장비 변경 시 재확인한다',()=>{
  const {m,row}=example('goblet-squat');
  const items=[4,8].map(kg=>({...stock('덤벨'),kg,count:2}));
  m.inventory={weekly:['gym'],places:[{id:'gym',name:'센터',complete:true,items}]};
  m.daysPerWeek=1;
  row.equipmentKey=doseOptions(m,row.cardId)[1].key;
  const p=generatePlan(m,start,1);
  const ex=p.sessions[0].exercises[1];
  expect(ex.allocation?.primary?.kg).toBe(8);
  expect(ex.sets).toBe(1);
  const extra=editPlan(p,d=>{d.sessions[0].exercises[1].allocation!.support={equipment:'의자',itemId:'support',quantity:1};});
  expect(extra.sessions[0].exercises[1].sets).toBeNull();
  const changed=editPlan(p,d=>{d.sessions[0].exercises[1].allocation!.primary!.kg=4;});
  expect(changed.sessions[0].exercises[1]).toMatchObject({sets:null,reps:null,restSeconds:null});
  expect(reviewPlan(m,changed).findings.some(f=>f.blocking)).toBe(true);
  const two=editPlan(p,d=>{d.sessions[0].exercises[1].allocation!.primary!.quantity=2;});
  const retyped=editPlan(two,d=>Object.assign(d.sessions[0].exercises[1],observed));
  expect(proposeAlternatives(m,retyped,{scope:'exercise',objective:'use_start',reason:'대조',goal:'근력',
    sessionId:p.sessions[0].id,exerciseId:ex.id})).toEqual([]);
  items[1].kg=10;
  expect(()=>generatePlan(m,start,1)).toThrow(/장비/);
});

test('동작별 시작량 · 표현만 바꿔도 단축 보호를 유지하며 다른 동작에 분량을 넘기지 않는다',()=>{
  const {m,row}=example(); row.start={...observed};
  const plan=generatePlan(m,start,1);
  const p=editPlan(plan,d=>{
    const e=d.sessions[0].exercises[1];e.purpose+=' ';e.cardId='custom';e.name+=' ';
  });
  expect(p.sessions[0].exercises[1].sets).toBe(3);
  expect(proposeAlternatives(m,p,{sessionId:p.sessions[0].id,scope:'session',reason:'시간',goal:'근력',targetMinutes:9})).toEqual([]);
  const changed=editPlan(p,d=>{d.sessions[0].exercises[1].name='다른 동작';});
  expect(changed.sessions[0].exercises[1].sets).toBeNull();
});

test('동작별 시작량 · 합의한 장비를 쓸 수 있는 회차에 익숙한 운동을 배정한다',()=>{
  const {m,row}=example();
  m.daysPerWeek=2;m.goal='hypertrophy';
  m.trainingProfile!.familiarResistanceIds.push('squat');
  m.inventory={weekly:['센터','집'],places:['센터','집'].map(id=>({id,name:id,complete:true,items:[stock('의자')]}))};
  row.equipmentKey=doseOptions(m,row.cardId)[1].key;
  const p=generatePlan(m,start,1);
  expect(p.sessions.map(s=>s.exercises[1].cardId)).toEqual(['squat','chair-squat']);
  expect(p.sessions[1].exercises[1]).toMatchObject(row.start!);
});

test('동작별 시작량 · 교체 대상에 시작량이 있으면 원래 동작 수치를 복제하지 않는다',()=>{
  const {m,row}=example();
  const p=generatePlan(example('squat').m,start,1);
  const s=p.sessions[0],ex=s.exercises[1];
  delete ex.startBinding;
  m.trainingProfile!.familiarResistanceIds.push('squat');row.start={...observed};
  const [alt]=proposeAlternatives(m,p,{scope:'exercise',sessionId:s.id,exerciseId:ex.id,reason:'교체',goal:'하체'});
  expect(alt.plan.sessions[0].exercises[1]).toMatchObject({cardId:'chair-squat',...observed,
    startBinding:{cardId:row.cardId,equipmentKey:row.equipmentKey}});
  expect(alt.plan.sessions[1]).toEqual(p.sessions[1]);
  const request={scope:'exercise' as const,sessionId:s.id,exerciseId:ex.id,reason:'교체',goal:'하체'};
  expect(proposeAlternatives({...m,minutes:7},p,request)).toEqual([]);
  expect(alternativeObstacle({...m,minutes:7},p,request)).toContain('시간 제한 초과');
  expect(proposeAlternatives({...m,restrictions:{...m.information,value:'제한 있음'}},p,request)).toEqual([]);
  const cap='모든 저항운동은 최대 1세트';
  expect(proposeAlternatives({...m,information:{...m.information,value:cap}},p,request)).toEqual([]);
  for(const changed of [
    editPlan(p,d=>{d.sessions[0].exercises[0].instructions=cap;}),
    editPlan(p,d=>{d.sessions[0].exercises[1].adjustment='의자 동작 금지';}),
  ]) expect(proposeAlternatives(m,changed,request)).toEqual([]);
  const imported={...p,origin:'imported' as const,sourceText:'원래 운동'};
  expect(proposeAlternatives(m,imported,request)[0].plan.sourceConfirmed).toBe(false);
  expect(proposeAlternatives(m,{...imported,sourceText:'의자 동작 금지\n맨몸 스쿼트 1세트 5회'},request)).toEqual([]);
  expect(proposeAlternatives(m,{...imported,sourceText:'특이 제한사항 없음\n맨몸 스쿼트 1세트 5회'},request)).toHaveLength(1);
  expect(proposeAlternatives(m,{...imported,sourceConfirmed:false},request)).toEqual([]);
  row.start=null;
  const empty=proposeAlternatives(m,p,request)[0].plan;
  expect(empty.sessions[0].exercises[1]).toMatchObject({cardId:'chair-squat',sets:null,reps:null,restSeconds:null});
  expect(()=>finalizePlan(m,empty,reviewPlan(m,empty),'합성')).toThrow();
});

test('동작별 시작량 · 다른 장소에서 먼저 같은 동작을 써도 합의한 장비의 첫 회차를 놓치지 않는다',()=>{
  const {m,row}=example();
  m.daysPerWeek=2;m.goal='hypertrophy';
  m.trainingProfile!.familiarResistanceIds.push('goblet-squat');
  m.inventory={weekly:['센터','집'],places:[
    {id:'센터',name:'센터',complete:true,items:[stock('의자')]},
    {id:'집',name:'집',complete:true,items:[stock('의자'),{...stock('덤벨'),count:1,kg:4}]}]};
  row.equipmentKey=doseOptions(m,row.cardId)[1].key;
  m.information={...m.information,value:'이번 합의 · 의자 앉았다 일어나기 1세트 × 5회, 휴식 90초'};
  const p=generatePlan(m,start,1);
  expect(p.sessions[0].exercises[1].sets).toBe(2);
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking && f.title.includes('메모'))).toEqual([]);
  expect(p.sessions[1].exercises[1]).toMatchObject({cardId:row.cardId,...row.start});
});

test('최근 주간 구성 · 0회와 단발 수행일의 집계 범위는 대조만 요청한다',()=>{
  const {m,row}=example();
  const member={...m,recentSessions:0,recentWeekEnd:'2026-12-10',preferredDaysPerWeek:1};
  const plan=generatePlan(member,start,1);
  const check=()=>reviewPlan(member,plan).findings.filter(f=>f.title.includes('0회와 수행일'));
  row.performedOn='2026-12-04';
  expect(check()).toMatchObject([{blocking:false}]);
  row.performedOn='2026-12-03';
  expect(check()).toEqual([]);
});

function importedDose() {
  const {m,row}=example();
  const plan=editPlan(generatePlan(m,start,1),p=>{
    p.origin='imported';
    const ex=p.sessions[1].exercises[1];
    delete ex.startBinding;
    ex.sourceQuote=p.sourceText='의자 앉았다 일어나기 1세트 5회, 휴식 90초';
  });
  row.start={...observed};
  const session=plan.sessions[1], ex=session.exercises[1];
  const request={scope:'exercise' as const,objective:'use_start' as const,reason:'시작량',goal:'근력',
    sessionId:session.id,exerciseId:ex.id};
  return {m,row,plan,session,ex,request};
}

test('시작량 대안 · 해당 운동만 적용하고 과거 판과 인용을 보존하며 원문을 다시 확인한다',()=>{
  const {m,plan,request,ex}=importedDose();
  const review=reviewPlan(m,plan);
  const snapshot=finalizePlan(m,plan,review,'합성');
  const [option]=proposeAlternatives(m,plan,request);
  const next=applyAlternative(m,plan,option);
  expect(next.sessions[1].exercises[1]).toEqual({...ex,...observed,
    startBinding:{cardId:ex.cardId,equipmentKey:doseOptions(m,ex.cardId)[0].key}});
  expect(next.sessions[1].exercises[0]).toEqual(plan.sessions[1].exercises[0]);
  for(const i of [0,2]) expect(next.sessions[i]).toEqual(plan.sessions[i]);
  expect(next.sourceConfirmed).toBe(false);
  expect(()=>finalizePlan(m,next,reviewPlan(m,next),'합성')).toThrow();
  expect(snapshot.plan.sessions[1].exercises[1].sets).toBe(1);
  expect(restorePlan(next,plan)).toEqual({...plan,revision:next.revision+1});
  expect(()=>applyAlternative(m,next,option)).toThrow();
  expect(()=>applyAlternative({...m,minutes:30},plan,option)).toThrow();
  expect(()=>applyAlternative(m,plan,option,1)).toThrow();
});

test('시작량 대안 · 구두 지시와 혼동하거나 미해결 조건을 자동 변경하지 않는다',()=>{
  for (const note of ['3세트 불가','5회에서 중단','2세트 보류','미끄럼 조심']) {
    const {m,plan,ex,request}=importedDose();
    ex.sourceQuote=plan.sourceText+='; 주의: '+note;
    expect(proposeAlternatives(m,plan,request)).toHaveLength(note==='미끄럼 조심'?1:0);
  }
  for (const text of ['최대 5반복으로 제한','최대 ５회로 제한','최대 5개','두 세트','8회','휴식 90초','2 x 8','2 sets','반복 10','60 sec','1분 쉬기']) {
    const {m,plan,ex,request}=importedDose();
    ex.load=text;
    expect(proposeAlternatives(m,plan,request)).toEqual([]);
    expect(alternativeObstacle(m,plan,request)).toContain('부하');
  }
  for(const change of [
    ({m}:ReturnType<typeof importedDose>)=>{m.information.status='unknown';},
    ({plan}:ReturnType<typeof importedDose>)=>{plan.sourceConfirmed=false;},
    ({plan}:ReturnType<typeof importedDose>)=>{plan.sourceText+=' 초과 금지';},
    ({plan}:ReturnType<typeof importedDose>)=>{plan.progression='이번 주 모든 운동 1세트 제한';},
    ({ex}:ReturnType<typeof importedDose>)=>{ex.restSeconds=null;},
    ({ex}:ReturnType<typeof importedDose>)=>{ex.equipment='맨몸';},
    ({ex}:ReturnType<typeof importedDose>)=>{ex.instructions='';},
    ({ex}:ReturnType<typeof importedDose>)=>{ex.blockMinutes=5;},
    ({ex,session}:ReturnType<typeof importedDose>)=>{session.exercises.push({...ex,id:'extra',cardId:'custom'});},
    ({m}:ReturnType<typeof importedDose>)=>{m.trainingProfile!.maxResistanceSets=2;},
    ({row}:ReturnType<typeof importedDose>)=>{row.start=null;},
    ({m}:ReturnType<typeof importedDose>)=>{m.goal='rehab';},
    ({m}:ReturnType<typeof importedDose>)=>{m.restrictions={...m.information,value:'의자 운동 1세트 제한'};},
    ({m}:ReturnType<typeof importedDose>)=>{m.health={...m.information,value:'5회 초과 금지'};},
  ]){
    const c=importedDose();change(c);
    expect(proposeAlternatives(c.m,c.plan,c.request)).toEqual([]);
  }
});

test('시작량 대안 · 기존 초과도 차단하고 희망 시간 차이는 별도로 안내한다',()=>{
  const {m,plan,request}=importedDose();
  for (const minutes of [5,9]) {
    expect(proposeAlternatives({...m,minutes},plan,request)).toEqual([]);
    expect(alternativeObstacle({...m,minutes},plan,request)).toContain('시간 제한 초과');
  }
  const [proposal]=proposeAlternatives({...m,preferredMinutes:9},plan,request);
  expect(proposal.tradeoff).toContain('희망 시간 9분');
});

test('시작량 직접 합의 · 과거 측정이 없는 동작도 명시한 분량으로만 구성한다',()=>{
  const {m,row}=example();
  m.recentSessions=0;m.recentWeekEnd='2026-12-10';m.preferredDaysPerWeek=2;
  Object.assign(row,{agreementOnly:true,performedOn:'',source:'',
    observed:{sets:null,reps:null,restSeconds:null},start:{sets:2,reps:6,restSeconds:75}});
  const p=generatePlan(m,start,2);
  expect(p.sessions).toHaveLength(4);
  for (const session of p.sessions) expect(session.exercises[1]).toMatchObject(row.start!);
  expect(reviewPlan(m,p).findings.some(f=>f.title.includes('0회와 수행일'))).toBe(false);
  const snapshot=finalizePlan(m,p,reviewPlan(m,p),'합성');
  for(const patch of [{start:null},{start:{...row.start!,sets:null}},{source:'이전 수행 출처'},
    {performedOn:'2026-12-10'},{observed:{...observed}},{agreementOnly:false}]){
    const bad=structuredClone(m);
    Object.assign(bad.trainingProfile!.resistanceRecords![0],patch);
    expect(()=>generatePlan(bad,start,1)).toThrow();
    expect(()=>finalizePlan(bad,p,reviewPlan(bad,p),'합성')).toThrow();
  }
  m.trainingProfile!.maxResistanceSets=1;
  expect(()=>generatePlan(m,start,1)).toThrow(/상한/);
  expect(snapshot.plan.sessions[0].exercises[1].sets).toBe(2);
});

test('맨몸 교체 · 직접 합의한 동작만 채우고 같은 장비의 다른 동작 수치는 복사하지 않는다',()=>{
  const {m,row}=example('dead-bug');
  Object.assign(row,{agreementOnly:true,performedOn:'',source:'',
    observed:{sets:null,reps:null,restSeconds:null},start:{sets:2,reps:9,restSeconds:45}});
  m.trainingProfile!.familiarResistanceIds.push('bird-dog');
  const p=generatePlan(example('bird-dog').m,start,1);
  const session=p.sessions[0],previous=session.exercises[1];
  const request={scope:'exercise' as const,sessionId:session.id,exerciseId:previous.id,reason:'합의 변경',goal:'몸통 조절'};
  const [matched]=proposeAlternatives(m,p,request);
  const next=applyAlternative(m,p,matched);
  expect(next.sessions[0].exercises[1]).toMatchObject({...row.start,cardId:'dead-bug'});
  expect(reviewPlan(m,next).findings.some(f=>f.blocking)).toBe(false);
  const different=editPlan(next,d=>{d.sessions[0].exercises[1].name='다른 동작';});
  expect(different.sessions[0].exercises[1]).toMatchObject({sets:null,reps:null,restSeconds:null});
  m.trainingProfile!.resistanceRecords=[];
  delete previous.startBinding;
  const [blank]=proposeAlternatives(m,p,request);
  expect(blank.plan.sessions[0].exercises[1]).toMatchObject({sets:null,reps:null,restSeconds:null});
  expect(()=>applyAlternative(m,p,matched)).toThrow();
});

test('교체 수량 · 이전 덤벨 수량은 의자 합의에 옮기지 않고 새 덤벨 수량은 직접 확인한다',()=>{
  const {m,row}=example();
  m.inventory={weekly:['gym'],places:[{id:'gym',name:'합성',complete:true,items:[
    stock('의자'),{...stock('덤벨'),kg:4,count:2}]}]};
  m.trainingProfile!.familiarResistanceIds=['goblet-squat'];
  m.trainingProfile!.resistanceRecords=[];
  const p=generatePlan(m,start,1),s=p.sessions[0],ex=s.exercises[1];
  ex.allocation!.primary!.quantity=2;
  row.equipmentKey=doseOptions(m,row.cardId)[0].key;
  m.trainingProfile!.familiarResistanceIds.push(row.cardId);
  m.trainingProfile!.resistanceRecords=[row];
  const request={scope:'exercise' as const,sessionId:s.id,exerciseId:ex.id,reason:'교체',goal:'하체'};
  const [option]=proposeAlternatives(m,p,request);
  const chair=option.plan;
  expect(chair.sessions[0].exercises[1]).toMatchObject({cardId:'chair-squat',...row.start});
  row.cardId='goblet-squat';
  row.equipmentKey=doseOptions(m,row.cardId)[0].key;
  expect(proposeAlternatives(m,chair,request)).toEqual([]);
  expect(alternativeObstacle(m,chair,request)).toContain('사용 수량');
});

const note='이번 합의는 해당 동작이 있는 모든 회차에 적용. 머신 레그 프레스(레그 프레스 머신) 2세트 × 8회, 세트 사이 96초.';
for (const count of [1,3]) test('메모 합의 · 주 '+count+'회, 다른 동작의 과거 기록과 구분하고 모든 회차 재확인',()=>{
  const {m,row}=example('bird-dog');
  row.start=null;
  m.preferredDaysPerWeek=count;
  m.goal='hypertrophy';
  m.equipment=['맨몸','레그 프레스 머신'];
  m.trainingProfile!.familiarResistanceIds.push('machine-leg-press');
  m.activity='실제 기록 버드독(맨몸) 2세트 × 6회, 세트 사이 44초.';
  const old=generatePlan(m,start,2);
  m.information={...m.information,value:note};
  expect(()=>generatePlan(m,start,2)).toThrow(/시작량 연결/);
  expect(()=>finalizePlan(m,old,reviewPlan(m,old),'합성')).toThrow();
  const [check]=memoChecks(m);
  expect(check.candidate?.agreementOnly).toBe(true);
  m.trainingProfile!.resistanceRecords!.push(check.candidate!);
  const p=generatePlan(m,start,2);
  const all=p.sessions.flatMap(s=>s.exercises.filter(e=>e.cardId==='machine-leg-press'));
  expect(all).toHaveLength(2*count);
  for(const e of all)expect(e).toMatchObject({sets:2,reps:8,restSeconds:96});
  expect(row.start).toBeNull();
  const comparison=reviewPlan(m,p);
  expect(()=>finalizePlan(m,p,comparison,'합성')).toThrow(/여러 주/);
  const frozen=finalizePlan(m,p,comparison,'합성',0,comparison);
  all[0].restSeconds=60;
  expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성')).toThrow();
  expect(frozen.plan.sessions[0].exercises.find(e=>e.cardId==='machine-leg-press')?.restSeconds).toBe(96);
  m.information.value=note.replace('96초','98초');
  expect(memoChecks(m)[0].status).toBe('conflict');
  m.information.value+=note;
  expect(memoChecks(m)[0].candidate).toBeUndefined();
});

test('메모 합의 · 복수 동작, 장비·상한·문장 오류, 과거 기록과 재활',()=>{
  const {m,row}=example();
  m.information={...m.information,value:'별도 저항운동 시작량 합의 없음.'};
  expect(memoChecks(m)[0].status).toBe('conflict');
  row.start=null;
  expect(memoChecks(m)).toEqual([]);
  m.information.value='이번 합의 · 의자 앉았다 일어나기(의자) 2세트 × 6회, 휴식 75초 / 버드독 2세트 × 7회, 휴식 45초';
  const [chair,bird]=memoChecks(m);
  expect(chair.candidate?.observed).toEqual(row.observed);
  expect(chair.candidate?.start?.restSeconds).toBe(75);
  expect(bird.candidate).toBeUndefined();
  m.trainingProfile!.maxResistanceSets=1;
  expect(memoChecks(m)[0].candidate).toBeUndefined();
  m.information.value='이번 합의 · 의자 앉았다 일어나기(바벨) 1세트 × 6회, 휴식 75초';
  expect(memoChecks(m)[0].status).toBe('unknown');
  m.goal='rehab';
  expect(memoChecks(m)).toEqual([]);
});

test('메모 합의 · 수기 공백과 같은 회차의 중복으로 합의량을 넘길 수 없다',()=>{
  const {m,row}=example();
  m.information={...m.information,value:'이번 합의 · 의자 앉았다 일어나기 2세트 × 8회, 휴식 75초'};
  row.start={sets:2,reps:8,restSeconds:75};
  const p=generatePlan(m,start,1);
  const e=p.sessions[0].exercises[1];
  e.cardId='custom';e.name='의자  앉았다 일어나기';e.reps=12;
  expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성')).toThrow();
  e.reps=8;
  finalizePlan(m,p,reviewPlan(m,p),'합성');
  p.sessions[0].exercises.push({...e,id:'another'});
  expect(reviewPlan(m,p).findings.some(f=>f.blocking && f.title==='합의한 운동의 중복')).toBe(true);
  expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성')).toThrow();
});

test('메모 합의 · 소수인 세트·반복·휴식은 문장 끝으로 자르거나 반올림하지 않는다',()=>{
  const {m}=example();
  for(const amount of ['2.5세트 × 8회, 휴식 63초','2세트 × 8.5회, 휴식 63초','2세트 × 8회, 휴식 63.5초']) {
    const source='의자 앉았다 일어나기 '+amount;
    m.information={...m.information,value:'이번 합의 · '+source+'. 별도 확인 사항.'};
    expect(memoChecks(m)[0]).toMatchObject({source,status:'unknown'});
    expect(memoChecks(m)[0].candidate).toBeUndefined();
    expect(()=>generatePlan(m,start,1)).toThrow(/정수/);
  }
});

const chair='의자 앉았다 일어나기 2세트 × 8회, 휴식 96초';
const bird='버드독 1세트 × 4회, 휴식 77초';
function memoMember(text:string) {
  const {m}=example();
  m.trainingProfile!.resistanceRecords=[];
  m.trainingProfile!.familiarResistanceIds.push('bird-dog');
  m.information={...m.information,value:text};
  m.equipment=['맨몸','의자'];
  m.daysPerWeek=2;
  return m;
}

test('메모 전체 · 두 문장 중 하나만 연결한 초안·이전 저장판·수기 계획·대안을 보류한다',()=>{
  const m=memoMember('이번 합의 · '+chair+'.');
  m.trainingProfile!.resistanceRecords=[memoChecks(m)[0].candidate!];
  const old=generatePlan(m,start,1);
  const prior=finalizePlan(m,old,reviewPlan(m,old),'합성');
  const priorBird=prior.plan.sessions[0].exercises.find(e=>e.cardId==='bird-dog')!;
  expect(priorBird).toMatchObject({sets:2,reps:6,restSeconds:60});
  for(const separator of ['. ','。','; ','\n',' / ','. 이번 합의 · ']){
    m.information.value='이번 합의 · '+chair+separator+bird+'.';
    expect(memoChecks(m).map(c=>c.source)).toEqual([chair,bird]);
    expect(()=>generatePlan(m,start,1)).toThrow(/버드독/);
    for(const origin of ['generated','manual','imported'] as const) {
      const plan={...old,origin};
      const review=reviewPlan(m,plan);
      expect(review.findings.some(f=>f.blocking && f.memberField==='memoDose')).toBe(true);
      expect(()=>finalizePlan(m,plan,review,'합성')).toThrow();
      expect(proposeAlternatives(m,plan,{scope:'week',week:0,reason:'시험',goal:'간격 유지'})).toEqual([]);
    }
  }
  m.trainingProfile!.resistanceRecords!.push(memoChecks(m)[1].candidate!);
  expect(()=>finalizePlan(m,old,reviewPlan(m,old),'합성')).toThrow();
  const fixed=generatePlan(m,start,1);
  const result=finalizePlan(m,fixed,reviewPlan(m,fixed),'합성');
  for (const s of result.plan.sessions) {
    expect(s.exercises.find(e=>e.cardId==='chair-squat')).toMatchObject({sets:2,reps:8,restSeconds:96});
    expect(s.exercises.find(e=>e.cardId==='bird-dog')).toMatchObject({sets:1,reps:4,restSeconds:77});
  }
  expect(priorBird.reps).toBe(6);
});

test('메모 전체 · 누락·조건부·단위 미지원·모호한 제목은 원문을 보존하고 확인 전에는 적용하지 않는다',()=>{
  for(const text of ['버드독은 편한 만큼','버드독 1×4 77s','버드독 1세트 × 4회','버드독 1세트 × 4회, 휴식 1분','첫날만 '+bird,'버드독 1세트 × 4회, 휴식 77.5초','다음 회차는 제외','장비 미확인','버드독 1세트 × 4회, 휴식 77초 금지']){
    const m=memoMember('이번 합의 · '+chair+'. '+text+'.');
    const unknown=memoChecks(m).find(c=>c.status==='unknown' && !c.candidate);
    expect(unknown?.source).toBe(text);
    expect(()=>generatePlan(m,start,1)).toThrow();
  }
  const m=memoMember('합의 내용은 '+bird);
  expect(memoChecks(m)[0].candidate).toBeUndefined();
  m.information.value='이번 합의 · '+bird+'. '+bird.replace('77초','55초');
  expect(memoChecks(m)[0].status).toBe('conflict');
  m.information.value='시작량 합의 없음.';
  m.activity='지난주 '+bird;
  expect(memoChecks(m)).toEqual([]);
});

test('메모 전체 · 합의 없음·한글 단위·위첨자·문맥 확인을 누락된 합의로 처리하지 않는다',()=>{
  const m=memoMember('이번 합의 · '+chair+'.');
  m.trainingProfile!.resistanceRecords=[memoChecks(m)[0].candidate!];
  for(const value of ['이번 합의 없음.','이번 합의 · '+chair+'. 합의 없음. 버드독은 1세트 4회만.',
    '오늘은 버드독을 네 번만 하기로 합의.','이번 합의 · 버드독 1세트 × 4²회, 휴식 77초.']) {
    m.information.value=value;
    expect(memoChecks(m).some(c=>c.status!=='linked' && !c.context && !c.candidate),value).toBe(true);
    expect(()=>generatePlan(m,start,1)).toThrow();
  }
  for(const extra of ['첫 회차만 적용','다른 날은 하지 마세요','추가로 늘리면 안 됩니다','팔 굽혀 펴기 열 개']) {
    m.information.value='이번 합의 · '+chair+'. '+extra;
    expect(memoChecks(m).find(c=>c.source===extra)?.context).toBe(false);
  }
  const note='두 번째 자전거 시간은 상담 후 논의';
  m.information.value='이번 합의 · '+chair+'. '+note+'.';
  expect(memoChecks(m).find(c=>c.source===note)?.context).toBe(true);
  m.memoContext={information:{raw:m.information.value,lines:[note]}};
  generatePlan(m,start,1);
  m.information.value+=' ';
  expect(()=>generatePlan(m,start,1)).toThrow();
});

test('메모 시간 범위 · 직전 수행과 관계없이 새 지시가 남으면 이전 시작량으로 확정하지 않는다',()=>{
  const m=memoMember('이번 합의 · '+bird);
  m.trainingProfile!.resistanceRecords=[memoChecks(m)[0].candidate!];
  const p=generatePlan(m,start,1);
  const prior=finalizePlan(m,p,reviewPlan(m,p),'합성');
  const updated='버드독 1세트 × 3회, 휴식 85초';
  for (const delimiter of ['.\n','. ','。',';',' / ','! ', '\n',', ']) {
    for(const next of ['오늘부터 '+updated+'로 확정','다음부터 3회로 변경','버드독은 세 번으로 조정','버드독 휴식 85초로 변경',updated]){
      const text='지난주 '+bird+delimiter+next;
      m.information.value=text;
      const unresolved=memoChecks(m).find(c=>c.status!=='linked');
      expect(unresolved?.source??'',text).toContain(next);
      expect(unresolved?.candidate).toBeUndefined();
      expect(()=>generatePlan(m,start,1)).toThrow();
      expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성')).toThrow();
      expect(proposeAlternatives(m,p,{scope:'week',week:0,reason:'조정',goal:'유지'})).toEqual([]);
    }
  }
  m.information.value='지난주 '+bird+'. 이번 합의 · '+updated+'.';
  const [change]=memoChecks(m);
  expect(change.status).toBe('conflict');
  m.trainingProfile!.resistanceRecords=[change.candidate!];
  const next=generatePlan(m,start,1);
  for(const [snapshot,reps,restSeconds] of [[prior,4,77],[finalizePlan(m,next,reviewPlan(m,next),'합성'),3,85]] as const)
    for (const s of snapshot.plan.sessions) expect(s.exercises.find(e=>e.cardId==='bird-dog')).toMatchObject({sets:1,reps,restSeconds});
});

test('메모 시간 범위 · 관찰 기록만으로 지시를 만들지 않고 다음 문장과 다른 칸에 과거 범위를 넘기지 않는다',()=>{
  for(const history of ['지난주 '+bird,'어제 '+bird,'실제 수행 기록 · '+bird,'오늘 '+bird+' 수행함',bird+' 수행 완료','이전 기록 '+bird]){
    const m=memoMember(history);
    expect(memoChecks(m),history).toEqual([]);
    m.information.value='이번 합의 · '+chair+'. '+history;
    expect(memoChecks(m).map(c=>c.source)).toEqual([chair]);
    m.information.value=history;
    m.experience='오늘부터 버드독 휴식 85초로 변경';
    expect(memoChecks(m).map(c=>c.field)).toEqual(['experience']);
  }
});

test('메모 시간 범위 · 축약한 분량을 무시하거나 활동 빈도를 반복 수로 보지 않는다',()=>{
  for (const text of ['첫 회차 제외','현재 지시 · 첫날만 적용','어제부터 버드독 1세트 × 3회, 휴식 85초','지난주부터 버드독 휴식 85초','전주에서 버드독 1세트 × 3회, 휴식 85초','버드독 3회, 휴식 85초','오늘부터 3회, 85초','버드독 휴식은 85초','버드독 3회만']) {
    const m=memoMember('이번 합의 · '+bird+'. 어제 실내에서 운동함. '+text);
    expect(memoChecks(m).some(c=>c.status==='unknown' && c.source===text),text).toBe(true);
  }
  for (const text of ['버드독 주 3회','주당 두 번 버드독 연습','오늘부터 버드독 주 2회']) {
    expect(memoChecks(memoMember(text)),text).toEqual([]);
  }
});

test('메모 생략된 주어 · 연결한 시작량이나 직전 기록이 있어도 축약 지시를 추측하지 않는다',()=>{
  for(const linked of [false,true]){
    const m=memoMember('이번 합의 · '+bird);
    if(linked)m.trainingProfile!.resistanceRecords=[memoChecks(m)[0].candidate!];
    for(const text of ['오늘부터 3회만','다음부터 세 번으로','이제는 85초로','금일부터 3회로',
      '이번엔 3회로 줄임','앞으로 3개씩','오늘은 버드독 쉬기','버드독은 생략','지난주와 같이','지난주와 같은 양','어제부터 85초로','오늘부터는 3회로',
      '다음 주부터 3회만','다음 회차부터 3회만','오늘부터 중단','다음부터 생략','이제 버드독 하지 말기','버드독 하지 않기']){
      m.information.value=(linked?'':'지난주 '+bird+'. ')+text;
      expect(memoChecks(m),text).toMatchObject([{source:text,status:'unknown'}]);
      expect(()=>generatePlan(m,start,1)).toThrow();
    }
    for(const text of ['다음 주 3회','오늘부터 주 3회','오늘은 3회 실시 완료','오늘부터 30초 걷기','오늘부터 30초씩 걷기','3회씩 방문',
      '어제 버드독 3회 수행함','3회 방문','현재 3회차','주당 3회 연습','버드독 3회차 참석','버드독 2개월 배움','버드독 3회째 배움','주 2~3회 버드독']){
      m.information.value='지난주 '+bird+'. '+text;
      expect(memoChecks(m),text).toEqual([]);
    }
  }
});

test('운동량 대조 · 수기와 가져오기에서 공백과 장비 표기로 합의량을 우회하지 못한다',()=>{
  for(const origin of ['manual','imported','generated'] as const){
    const {m,row}=example();
    m.information={...m.information,value:'이번 합의 · '+chair+'.'};
    row.start={sets:2,reps:8,restSeconds:96};
    const p=generatePlan(m,start,1);
    m.trainingProfile!.familiarOnly=false;
    p.origin=origin;
    const session=p.sessions[0];
    const e=session.exercises[1];
    e.cardId='custom';
    for(const name of ['의자앉았다일어나기','의자 앉았다 일어나기 (의자)','의자앉았다 일어나기（의자）']){
      e.name=name;e.reps=18;
      expect(reviewPlan(m,p).findings.some(f=>f.blocking && f.title.includes('메모의 합의'))).toBe(true);
      expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성')).toThrow();
      e.reps=8;
      expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성')).not.toThrow();
    }
    delete e.startBinding;
    e.equipment='맨몸';
    expect(reviewPlan(m,p).findings.some(f=>f.blocking && f.title==='운동명과 장비 표기 대조')).toBe(true);
    e.equipment='의자';e.name='의자 앉았다 일어나기 (바벨)';
    expect(reviewPlan(m,p).findings.some(f=>f.blocking && f.title==='운동명과 장비 표기 대조')).toBe(true);
    e.name='의자앉았다일어나기 (의자)';
    const second={...e,name:'의자 앉았다 일어나기',id:'extra'};
    session.exercises.push(second);
    expect(reviewPlan(m,p).findings.some(f=>f.blocking && f.title==='합의한 운동의 중복')).toBe(true);
    second.name='의자 앉았다 일어나기 변형';
    delete second.startBinding;
    expect(reviewPlan(m,p).findings.some(f=>f.title==='합의한 운동의 중복')).toBe(false);
  }
});

test('운동량 대조 · 공백 없는 수기 운동도 실제 수행량과 장비를 다시 비교한다',()=>{
  const {m,row}=example();
  row.start=null;
  const p=generatePlan(m,start,1);
  const e=p.sessions[0].exercises[1];
  e.cardId='custom';e.name='의자앉았다일어나기(의자)';e.reps=20;
  expect(reviewPlan(m,p).findings.some(f=>f.blocking && f.title.includes('수행 기록보다'))).toBe(true);
  e.reps=6;
  expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성')).not.toThrow();
  e.name='의자앉았다일어나기(바벨)';
  expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성')).toThrow();
});

test('운동량 대조 · 붙여 쓴 운동의 금지와 횟수 제한을 문맥으로 넘기지 않는다',()=>{
  const {m}=example();
  for(const value of ['현재 의자앉았다일어나기 금지','의자앉았다일어나기 3회만']){
    m.information={...m.information,value};
    expect(memoChecks(m).some(c=>c.status!=='linked')).toBe(true);
    expect(()=>generatePlan(m,start,1)).toThrow();
  }
});

test('교체 후보의 최근 실제 기록은 회차 한정 선택지이며 동작과 설정이 바뀌면 해제한다',()=>{
  const {m,row}=example();row.start=null;
  m.trainingProfile!.familiarResistanceIds.push('squat');
  const p=generatePlan(example('squat').m,start,1);
  const s=p.sessions[0],ex=s.exercises[1];
  delete ex.startBinding;
  const request={scope:'exercise' as const,sessionId:s.id,exerciseId:ex.id,reason:'교체',goal:'하체'};
  const option=()=>proposeAlternatives(m,p,request)[0];
  const proposal=option();
  expect(proposal.plan.sessions[0].exercises[1].sets).toBeNull();
  const picked=proposal.observation!;
  expect(picked.plan,picked.unavailable).toBeTruthy();
  const next=applyAlternative(m,p,{...proposal,plan:picked.plan!});
  expect(next.sessions[0].exercises[1]).toMatchObject({cardId:'chair-squat',...observed});
  expect(next.sessions.slice(1)).toEqual(p.sessions.slice(1));
  expect(row.start).toBeNull();
  expect(editPlan(next,d=>{d.sessions[0].exercises[1].equipment='맨몸';}).sessions[0].exercises[1].sets).toBeNull();
  expect(restorePlan(next,p).sessions).toEqual(p.sessions);
  let data='';
  const storage={setItem:(_:string,v:string)=>{data=v;},getItem:()=>data || null} as unknown as Storage;
  saveWorkspace(storage,{version:1,setup:{mode:'new',source:'',startDate:start,weeks:1},member:m,plan:next,body:null,bodyRevision:0,finals:[]});
  const loaded=loadWorkspace(storage)!.plan!;
  expect(loaded.sessions[0].exercises[1].startBinding?.observed?.performedOn).toBe(row.performedOn);
  for (const change of ['통증 증가','중 무릎 통증이 심해짐','통증 없음','통증이 심해지면 중단']) {
    m.health={...m.information,value:'의자 앉았다 일어나기 '+change};
    expect(Boolean(option()?.observation?.plan),change).toBe(/없음|중단/.test(change));
  }
  m.health=example().m.health;
  for(const edited of [editPlan(loaded,d=>{d.sessions[1].date='2026-12-15';}),
    editPlan(loaded,d=>{d.sessions[1].date='2026-12-15';d.sessions[1].exercises=[{...s.exercises[1],id:'other',cardId:'custom',purpose:'하체',name:'의자 앉았다 일어나기'}];})]){
    expect(reviewPlan(m,edited).findings.some(f=>f.blocking && f.title.includes('교체 운동'))).toBe(true);
  }
  expect(reviewPlan({...m,recentWeekEnd:'2026-12-10',recentSessions:3,recentResistanceDays:1},loaded).findings.some(f=>f.blocking && f.title.includes('교체 운동'))).toBe(true);
  m.trainingProfile!.maxResistanceSets=1;
  expect(option()?.observation?.plan).toBeUndefined();
  m.trainingProfile!.maxResistanceSets=null;
  row.performedOn='2025-10-10';
  expect(reviewPlan(m,loaded).findings.some(f=>f.blocking && f.title.includes('교체 운동'))).toBe(true);
  expect(option()?.observation).toBeUndefined();
  expect(()=>applyAlternative(m,p,{...proposal,plan:picked.plan!})).toThrow();
  row.performedOn='2026-12-10';
  p.sessions[1].date='2026-12-15';
  expect(option()?.observation?.plan).toBeUndefined();
});

test('시작량 근거로 쓴 실제 수행일은 기본 확인일과 계획 시작일을 넘을 수 없다',()=>{
  const {m,row}=example();
  const p=generatePlan(m,start,1);
  const request={scope:'week' as const,week:0,reason:'일정',goal:'요일 조정',targetFirstDate:'2026-12-15'};
  for(const [confirmedOn,begins] of [['2026-12-10',start],[start,'2026-12-10']]){
    m.information.confirmedAt=confirmedOn;
    row.performedOn='2026-12-12';
    expect(()=>generatePlan(m,begins,1)).toThrow(/수행일/);
    const changed={...p,startDate:begins};
    const r=reviewPlan(m,changed);
    expect(r.findings.some(f=>f.blocking && f.memberField==='resistanceRecords' && f.detail.includes('수행일'))).toBe(true);
    expect(()=>finalizePlan(m,changed,{...r,findings:[]},'합성')).toThrow();
    expect(proposeAlternatives(m,changed,request)).toEqual([]);
  }
  row.performedOn=start;
  finalizePlan(m,p,reviewPlan(m,p),'합성');
  row.start=null;
  m.information.confirmedAt='2026-12-10';
  const q=generatePlan(m,start,1);
  expect(reviewPlan(m,q).findings.filter(f=>f.blocking)).toEqual([]);
});

test('메모에 연결한 운동을 모두 지우면 다른 운동에 합의량을 넘기지 않고 다시 대조한다',()=>{
  const {m,row}=example('squat');
  m.equipment=['맨몸','의자'];
  m.daysPerWeek=1;
  m.trainingProfile!.familiarOnly=false;
  m.information.value='이번 합의 · 맨몸 스쿼트 1세트 × 5회, 휴식 90초.';
  const p=generatePlan(m,start,2);
  const remove=(n:number)=>editPlan(p,d=>{
    for(const s of d.sessions.slice(0,n))s.exercises=s.exercises.filter(e=>e.cardId!==row.cardId);
  });
  const missing=remove(2);
  const r=reviewPlan(m,missing);
  expect(r.findings.some(f=>f.blocking && f.memberField==='memoDose' && f.detail.includes('맨몸 스쿼트'))).toBe(true);
  expect(()=>finalizePlan(m,missing,{...r,findings:[]},'합성')).toThrow();
  const one=remove(1);
  finalizePlan(m,one,reviewPlan(m,one),'합성');
  m.information.value='실내 장소 확인';
  expect(reviewPlan(m,missing).findings.some(f=>!f.blocking && f.title.includes('시작량 미배치'))).toBe(true);
  finalizePlan(m,missing,reviewPlan(m,missing),'합성');
});

for(const goal of ['fitness','body_composition'] as const)test(goal+' · 혼합 회차도 수행 기록의 세트당 반복과 휴식을 대조한다',()=>{
  const {m,row}=example();
  m.goal=goal;
  row.start=null;
  for(const [sets,reps,seconds,expectedSets,expectedReps] of [
    [1,3,131,1,3],[3,4,105,1,4],[4,4,98,2,4],[2,8,140,2,8],[3,12,45,2,8],
  ]){
    row.observed={sets,reps,restSeconds:seconds};
    const p=generatePlan(m,start,4);
    for(const s of p.sessions){
      expect(s.exercises[1]).toMatchObject({cardId:'chair-squat',sets:expectedSets,reps:expectedReps,restSeconds:Math.max(60,seconds)});
      expect(s.exercises.some(e=>e.kind==='aerobic')).toBe(true);
    }
    const r=reviewPlan(m,p);
    expect(r.findings.filter(f=>f.blocking)).toEqual([]);
    expect(()=>finalizePlan(m,p,r,'합성')).toThrow(/여러 주/);
    finalizePlan(m,p,r,'합성',0,r);
  }
  row.observed={sets:1,reps:3,restSeconds:120};
  row.historyOnly=true;
  expect(generatePlan(m,start,1).sessions[0].exercises[1]).toMatchObject({sets:2,reps:8,restSeconds:60});
  row.historyOnly=false;
  row.start={sets:1,reps:4,restSeconds:100};
  expect(generatePlan(m,start,1).sessions[0].exercises[1]).toMatchObject(row.start);
});

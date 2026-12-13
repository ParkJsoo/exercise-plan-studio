import {test,expect} from '@playwright/test';
import {blankMember,editPlan,generatePlan,totals,reviewPlan,reviewIsCurrent,proposeAlternatives,finalizePlan, type Member} from '../src/studio/model';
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
  expect(generatePlan(m,start,1).sessions[0].exercises[1]).toMatchObject({sets:2,reps:6,restSeconds:60});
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
  expect(alt.plan.sessions[0].exercises[1]).toMatchObject({cardId:'chair-squat',sets:null,reps:null,restSeconds:null});
});

test('동작별 시작량 · 다른 장소에서 먼저 같은 동작을 써도 합의한 장비의 첫 회차를 놓치지 않는다',()=>{
  const {m,row}=example();
  m.daysPerWeek=2;m.goal='hypertrophy';
  m.trainingProfile!.familiarResistanceIds.push('goblet-squat');
  m.inventory={weekly:['센터','집'],places:[
    {id:'센터',name:'센터',complete:true,items:[stock('의자')]},
    {id:'집',name:'집',complete:true,items:[stock('의자'),{...stock('덤벨'),count:1,kg:4}]}]};
  row.equipmentKey=doseOptions(m,row.cardId)[1].key;
  const p=generatePlan(m,start,1);
  expect(p.sessions[0].exercises[1].sets).toBe(2);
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

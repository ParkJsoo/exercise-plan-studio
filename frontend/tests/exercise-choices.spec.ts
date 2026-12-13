import {newVisit,suggestVisitActions,reviewVisit,actionRestriction,finalizeVisit} from "../src/studio/visitModel";
import {test,expect} from '@playwright/test';
import {blankMember,generatePlan,reviewPlan,finalizePlan,proposeAlternatives,applyAlternative,movementReasons,repeatedObservations,type Member} from '../src/studio/model';
import {choicePrompts,choiceProblem,type ExerciseChoice} from '../src/studio/exerciseChoicesModel';
import {emptyResponse} from '../src/studio/trainingResponse';
import {doseOptions,priorRecords} from '../src/studio/resistanceDose';

const start='2026-12-14', chest='machine-chest-press',wall='wall-push';
function setup(memo='합성 면담'):Member {
  const fact={status:'confirmed' as const,confirmedAt:start,source:'현장',value:memo};
  const m:Member={...blankMember(),age:41,goal:'strength',daysPerWeek:3,minutes:40,availableWeekdays:[1,3,5],
    information:fact,health:{...fact,value:'특이사항 없음'},restrictions:{...fact,value:'',status:'not_applicable'},
    experience:'수행 확인',activity:'일상 보행',equipment:['맨몸','의자','체스트 프레스 머신'],
    trainingProfile:{familiarResistanceIds:[wall,chest],aerobicCardId:null,maxResistanceSets:null,maxAerobicMinutes:null}};
  m.trainingProfile!.resistanceRecords=[{cardId:chest,equipmentKey:doseOptions(m,chest)[0].key,performedOn:'2026-12-11',
    observed:{sets:1,reps:4,restSeconds:119},source:'관찰',start:null}];
  return m;
}
const rule=(kind:ExerciseChoice['kind'],cardId=chest):ExerciseChoice=>({cardId,kind,from:'',to:''});
const presses=(m:Member)=>generatePlan(m,start).sessions.map(s=>s.exercises.find(e=>e.purpose==='상체 밀기')?.cardId);
for(const suffix of [' 제외','는 빼주세요','는 이번 주 안 함','는 수행할 수 없음']) test('회원 원문과 날짜를 확인한 뒤에만 구성 · '+suffix,()=>{
  const m=setup('머신 체스트 프레스'+suffix);
  const before=generatePlan(setup(),start);
  const [p]=choicePrompts(m);
  expect(p.cardId).toBe(chest);
  expect(()=>generatePlan(m,start)).toThrow(/메모/);
  expect(()=>finalizePlan(m,before,reviewPlan(m,before),'합성')).toThrow();
  m.exerciseChoices=[{...rule(p.kind),memo:p.memo}];
  if(suffix.includes('이번 주')){
    expect(()=>generatePlan(m,start)).toThrow(/날짜/);
    Object.assign(m.exerciseChoices[0],{from:start,to:'2026-12-20'});
  }
  expect(presses(m)).toEqual(Array.from({length:12},(_,i)=>p.timed && i>=3?chest:wall));
  const plan=generatePlan(m,start);
  const reviewed=reviewPlan(m,plan);
  if(p.timed)expect(()=>finalizePlan(m,plan,reviewed,'합성')).toThrow(/여러 주/);
  finalizePlan(m,plan,reviewed,'합성',0,p.timed?reviewed:null);
  m.information.value+='.';
  expect(choiceProblem(m)).toBeTruthy();
  expect(()=>finalizePlan(m,plan,reviewPlan(m,plan),'합성')).toThrow();
});
test('선호와 비선호는 순위만 변경하고 장비·금지·합의를 덮지 않는다',()=>{
  const m=setup();
  expect(presses(m)).toEqual(Array(12).fill(chest));
  for(const choice of [rule('prefer',wall),rule('avoid')]){
    m.exerciseChoices=[choice];
    expect(presses(m)).toEqual(Array(12).fill(wall));
  }
  m.exerciseChoices=[rule('prefer'),rule('exclude')];
  expect(()=>generatePlan(m,start)).toThrow(/겹칩니다/);
  m.exerciseChoices=[rule('prefer')];
  m.health.value='머신 체스트 프레스 금지';
  expect(presses(m)).not.toContain(chest);
  m.health.value='특이사항 없음';
  m.equipment.pop();
  expect(presses(m)).toEqual(Array(12).fill(wall));
  expect(movementReasons(m,generatePlan(m,start).sessions[0]).join()).toContain('같은 목적 · 벽 밀기');
  m.exerciseChoices=[rule('exclude',wall)];
  m.trainingProfile!.familiarOnly=true;
  expect(()=>generatePlan(m,start)).toThrow(/확인 동작/);
});
test('다른 문장의 해제·기호로 증상이나 복수 요청을 지우지 않는다',()=>{
  for(const memo of ['체스트 프레스 빼주세요. 무릎에 통증 생김.','벽 밀기와 체스트 프레스는 이번주 빼주세요','체스트 프레스 말고 벽 밀기','체스트 프레스 1세트만 하고 제외']){
    const m=setup(memo);
    expect(choicePrompts(m).some(p=>!p.cardId || p.medical)).toBe(true);
    expect(()=>generatePlan(m,start)).toThrow();
  }
  const m=setup();
  m.health.value='벽 밀기는 빼지 마세요. 머신 체스트 프레스는 팔꿈치가 아파서 당분간 안 함.';
  expect(()=>generatePlan(m,start)).toThrow(/건강/);
  for(const text of ['지난주 벽 밀기 안 함','지난주 근력운동 안 함','음주 안 함','기구는 상관 안 함','벽 밀기는 빼지 마세요'])
    expect(choiceProblem(setup(text)),text).toBeUndefined();
  expect(choicePrompts(setup('어깨 통증 없음. 벽 밀기 빼주세요'))[0].medical).toBe(false);
});
test('이전 대안·수기 별칭·일정 이동·기존 계획도 현재 조건을 대조한다',()=>{
  const m=setup(),plan=generatePlan(m,start);
  const s=plan.sessions[0],ex=s.exercises.find(e=>e.cardId===chest)!;
  const request={scope:'exercise' as const,sessionId:s.id,exerciseId:ex.id,goal:'상체 밀기',reason:'공간'};
  const previous=proposeAlternatives(m,plan,request).find(a=>a.plan.sessions[0].exercises.some(e=>e.cardId===wall))!;
  expect(previous).toBeTruthy();
  m.exerciseChoices=[rule('exclude',wall)];
  expect(()=>applyAlternative(m,plan,previous)).toThrow();
  expect(proposeAlternatives(m,plan,request).some(a=>a.plan.sessions[0].exercises.some(e=>e.cardId===wall))).toBe(false);
  m.exerciseChoices=[{...rule('unable'),from:'2026-12-15',to:'2026-12-15'}];
  plan.origin='imported';s.date='2026-12-15';ex.cardId='custom';ex.name='체스트프레스';ex.equipment='맨몸';
  const review=reviewPlan(m,plan);
  expect(review.findings.some(f=>f.title==='제외한 운동이 포함됨' && f.exerciseId===ex.id)).toBe(true);
  expect(()=>finalizePlan(m,plan,review,'합성')).toThrow();
});
test('부정 구문을 놓치거나 과거 문장을 이번 합의로 분류하지 않는다',()=>{
  for(const text of ['이번 주 쉼','당분간 제한','초보자라서 제한','제한, 30분만 운동','제한','이번 주 안 합니다','안 됩니다','이번 주 쓰지 않아요','이번 주엔 피할게요']){
    const m=setup('머신 체스트 프레스는 '+text);
    expect(()=>generatePlan(m,start)).toThrow(/메모/);
    m.health.value=m.information.value;m.information.value='확인';
    expect(()=>generatePlan(m,start)).toThrow(/건강/);
  }
  expect(choicePrompts(setup('머신 체스트 프레스는 이번 주 비선호, 안 합니다'))[0].cardId).toBe('');
  for(const text of ['지난주 머신 체스트 프레스 제외했음','머신 체스트 프레스 제외하지 말고 유지'])
    expect(presses(setup(text))).toEqual(Array(12).fill(chest));
  const m=setup('머신 체스트 프레스는 첫 3회차 제외');
  m.exerciseChoices=[{...rule('exclude'),from:start,to:'2026-12-18',memo:choicePrompts(m)[0].memo}];
  expect(presses(m).filter(id=>id===wall)).toHaveLength(3);
});
test('회차 제목과 전달용 지시에 다시 들어온 제외 운동과 유산소 합의를 대조한다',()=>{
  const m=setup();m.exerciseChoices=[rule('exclude')];
  const plan=generatePlan(m,start),s=plan.sessions[0];
  for(const field of ['intensity','load','adjustment','instructions','purpose','title','progression'] as const){
    const p=structuredClone(plan),slot=p.sessions[0],text='벽 밀기 대신 머신 체스트 프레스를 하세요';
    if(field==='title')slot.title=text;
    else if(field==='progression')p.progression=text;
    else slot.exercises[0][field]=text;
    expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성'),field).toThrow();
  }
  s.exercises[0].adjustment='머신 체스트 프레스는 하지 마세요';
  finalizePlan(m,plan,reviewPlan(m,plan),'합성');
  m.trainingProfile!.aerobicCardId='walk';m.trainingProfile!.startAerobicMinutes=12;
  m.exerciseChoices.push(rule('exclude','walk'));
  expect(reviewPlan(m,plan).findings.some(f=>f.blocking && f.title.includes('유산소 합의'))).toBeTruthy();
});
test('동일 회원의 상담 전환에서도 수행 불가와 행동 대안을 확인하고 설명만 종결할 수 있다',()=>{
  const d=newVisit('2026-12-12',{member:setup()});
  Object.assign(d,{reason:'짧은 활동',question:'어디에서 시작할까요?',summary:'통로 여건을 확인했습니다.',
    place:'연수원 복도',professional:'합성 상담자',teachBack:'장소를 설명함',nextCheck:'담당자에게 현재 허용 범위를 확인하세요.'});
  expect(suggestVisitActions(d).some(a=>a.cardId===chest)).toBe(true);
  d.member.exerciseChoices=[rule('unable')];
  expect(suggestVisitActions(d).some(a=>a.cardId===chest)).toBe(false);
  d.member.goal='fitness';
  const walk=suggestVisitActions(d).find(a=>a.cardId==='walk')!;
  expect(walk).toBeTruthy();
  expect(actionRestriction(d,{...walk,alternative:'머신 체스트 프레스를 하세요'})).toBeTruthy();
  d.member.exerciseChoices.push(rule('exclude','walk'));
  expect(suggestVisitActions(d).some(a=>a.cardId==='walk')).toBe(false);
  expect(actionRestriction(d,walk)).toBeTruthy();
  for(const field of ['summary','publicFacts','nextCheck'] as const){
    for(const verb of ['하세요','해 주세요','매일 할 것','해 주세요, 이후 통증 여부']){
      const edited={...d,[field]:'머신 체스트 프레스를 '+verb};
      expect(()=>finalizeVisit(edited,reviewVisit(edited))).toThrow();
    }
  }
  d.publicFacts='지난주 머신 체스트 프레스 4회 수행. 체스트 프레스는 하지 마세요. 머신 체스트 프레스는 보류합니다. 머신 체스트 프레스 수행 불가. 머신 체스트 프레스 수행 가능 여부를 확인하세요.';
  expect(finalizeVisit(d,reviewVisit(d)).selected).toHaveLength(0);
});
test('단발 기록은 확정 근거와 구분하고 보관만 선택하면 무기록 대조와 같아진다',()=>{
  const m=setup(),p=generatePlan(m,start),row=m.trainingProfile!.resistanceRecords![0];
  const [note]=repeatedObservations(m,p);
  expect(note).toMatchObject({initialCount:3,initialTotal:12,count:12,total:48,amounts:['1세트 × 4회 · 휴식 119초']});
  const review=reviewPlan(m,p);
  expect(()=>finalizePlan(m,p,review,'합성')).toThrow(/여러 주/);
  expect(()=>finalizePlan(m,p,review,'합성',0,reviewPlan(m,p))).toThrow(/여러 주/);
  const snapshot=finalizePlan(m,p,review,'합성',0,review);
  row.start={sets:1,reps:2,restSeconds:145};
  expect(repeatedObservations(m,p)[0].selected).toEqual(row.start);
  expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성')).toThrow(/여러 주/);
  const legacy=structuredClone(p);
  delete legacy.draftReferences;
  expect(()=>finalizePlan(m,legacy,reviewPlan(m,legacy),'합성')).toThrow(/여러 주/);
  const adjusted=generatePlan(m,start);
  expect(repeatedObservations(m,adjusted)).toEqual([]);
  delete adjusted.draftReferences;
  expect(repeatedObservations(m,adjusted)).toEqual([]);
  expect(adjusted.sessions[0].exercises.find(e=>e.cardId===chest)).toMatchObject(row.start);
  row.start=null;
  row.historyOnly=true;
  expect(()=>finalizePlan(m,p,review,'합성',0,review)).toThrow();
  expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성')).toThrow(/여러 주/);
  expect(repeatedObservations(m,generatePlan(m,start))).toEqual([]);
  const output=(m:Member)=>generatePlan(m,start).sessions.map(s=>s.exercises.map(e=>[e.cardId,e.sets,e.reps,e.restSeconds]));
  const control=setup();control.trainingProfile!.resistanceRecords=[];
  expect(output(m)).toEqual(output(control));
  expect(presses(m)).toEqual(Array(12).fill(wall));
  expect(snapshot.plan.sessions[0].exercises.find(e=>e.cardId===chest)).toMatchObject({sets:1,reps:4,restSeconds:119});
  row.start=row.observed;
  expect(()=>generatePlan(m,start)).toThrow(/보관/);
  row.start=null;row.response={...emptyResponse(),fatigue:'high'};
  expect(()=>generatePlan(m,start)).toThrow();
});
test('참고 기간 경계와 장비가 다른 새 동작의 첫 세트, 최근 근력 일수의 휴식 기준을 구분한다',()=>{
  const m=setup(),row=m.trainingProfile!.resistanceRecords![0];
  row.performedOn='2026-11-15';expect(priorRecords(m,start)).toEqual([]);
  row.performedOn='2026-11-16';expect(priorRecords(m,start)).toHaveLength(1);
  m.recentSessions=3;m.recentResistanceDays=3;m.recentWeekEnd=start;
  const p=generatePlan(m,start);
  expect(repeatedObservations(m,p)[0].amounts).toEqual(['1세트 × 4회 · 휴식 120초']);
  m.equipment.pop();m.trainingProfile!.familiarResistanceIds=[chest];
  const alt=generatePlan(m,start);
  const push=alt.sessions[0].exercises.find(e=>e.cardId===wall);
  expect(push).toMatchObject({sets:1,reps:6});
  expect(repeatedObservations(m,alt)).toEqual([]);
  expect(push?.restSeconds).not.toBe(119);
});

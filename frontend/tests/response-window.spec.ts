import { historyFixture } from './priorFixture';
import {expect,test} from '@playwright/test';
import {blankMember,confirmedResistanceDays,generatePlan,reviewPlan,finalizePlan,reviewIsCurrent,type Member} from '../src/studio/model';
import {doseOptions,priorRecords,type ResistanceRecord} from '../src/studio/resistanceDose';
import {responseProposal,type TrainingResponse} from '../src/studio/trainingResponse';
import {saveWorkspace,loadWorkspace} from '../src/studio/storage';

const period={startDate:'2026-12-14',weeks:1};
function person(days?:number):Member {
  const fact={status:'confirmed' as const,source:'모의 기록',value:'현장 확인',confirmedAt:'2026-12-11'};
  return {...blankMember(),goal:'strength',age:44,daysPerWeek:4,minutes:25,experience:'의자 동작 시연',activity:'운동일지 대조',equipment:['의자'],
    information:fact,health:fact,restrictions:{...fact,status:'not_applicable',value:''},
    recentWeekEnd:'2026-12-10',recentSessions:4,recentResistanceDays:days,
    trainingProfile:{familiarResistanceIds:['chair-squat'],familiarOnly:true,aerobicCardId:null,maxAerobicMinutes:null,maxResistanceSets:null}};
}
function exercise(m:Member){
  const response:TrainingResponse={rpe:4,targetRpe:6,rir:4,targetRir:2,fatigue:'usual',pain:'none',recovery:'ready',completed:true,
    sameLoad:true,checkedOn:'2026-12-10',priorOn:'2026-12-04'};
  const row:ResistanceRecord={cardId:'chair-squat',source:'합성 수행',performedOn:'2026-12-09',
    observed:{sets:2,reps:8,restSeconds:90},equipmentKey:doseOptions(m,'chair-squat')[0].key,start:null,response};
  Object.assign(response,historyFixture(m,row,{performedOn:response.priorOn,checkedOn:'2026-12-05'}));
  m.trainingProfile!.resistanceRecords=[row];
  return {m,row,response};
}
test('전체 운동 4회 중 걷기만 한 경우와 근력운동 2일 또는 4일을 구분한다',()=>{
  const walk=person(0),two=person(2),four=person(4);
  expect(()=>generatePlan(walk,period.startDate,1)).toThrow(/근력운동이 0일/);
  walk.preferredDaysPerWeek=2;
  const draft=generatePlan(walk,period.startDate,1);
  expect(draft.sessions[0].exercises.find(e=>e.cardId==='chair-squat')).toMatchObject({sets:1,restSeconds:60});
  const normal=generatePlan(two,period.startDate,1);
  expect(normal.sessions).toHaveLength(2);
  expect(normal.sessions[0].exercises.find(e=>e.cardId==='chair-squat')).toMatchObject({sets:2,restSeconds:120});
  expect(generatePlan(four,period.startDate,1).sessions).toHaveLength(4);
  expect(reviewIsCurrent(reviewPlan(two,normal),walk,normal)).toBe(false);
  expect(reviewPlan(walk,normal).findings.some(f=>f.title.includes('근력운동 일수 증가'))).toBe(true);
  for (const n of [5,8,-1,0.5]) {
    expect(()=>generatePlan(person(n),period.startDate,1)).toThrow(/근력운동 일수/);
  }
});
test('움직임을 직접 확인해도 근력운동 일수와 대조 전에는 반복을 자동으로 늘리지 않는다',()=>{
  const {m,row,response}=exercise(person());
  m.preferredDaysPerWeek=2;
  expect(responseProposal(m,row,period).kind).toBe('maintain');
  m.recentResistanceDays=2;
  expect(responseProposal(m,row,period).kind).toBe('maintain');
  Object.assign(response,historyFixture(m,row,{performedOn:response.priorOn,checkedOn:'2026-12-05'}));
  expect(responseProposal(m,row,period).kind).toBe('increase');
  m.recentResistanceDays=1;
  expect(responseProposal(m,row,period).kind).toBe('check');
  m.recentResistanceDays=0;
  expect(responseProposal(m,row,period).kind).toBe('check');
  m.recentResistanceDays=2;
  response.recovery='unknown';
  expect(responseProposal(m,row,period).dose).toBeUndefined();
});
test('오래된 기록과 시점이 어긋난 수행 반응으로는 이전 합의량을 다시 확정하지 않는다',()=>{
  for(const change of ['이전 수행','직전 비교','회복 간격','회복 미확인','기준일','계획일'] as const) {
    const {m,row,response}=exercise(person(2));
    const range={...period};
    row.start=responseProposal(m,row,period).dose!;
    const p=generatePlan(m,period.startDate,1);
    const snapshot=finalizePlan(m,p,reviewPlan(m,p),'합성 확인자');
    if(change==='이전 수행'){row.performedOn='2025-12-09';response.checkedOn='2025-12-10';response.priorOn='2025-12-04';}
    if(change==='직전 비교')response.priorOn='2025-12-04';
    if(change==='회복 간격'){row.performedOn='2026-11-15';response.priorOn='2026-11-08';}
    if(change==='회복 미확인')response.recovery='unknown';
    if(change==='기준일')m.recentWeekEnd='2025-12-10';
    if(change==='계획일')range.startDate=p.startDate='2027-02-10';
    expect(responseProposal(m,row,range).dose,change).toBeUndefined();
    expect(()=>generatePlan(m,range.startDate,1),change).toThrow();
    expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성 확인자'),change).toThrow();
    expect(snapshot.plan.sessions[0].exercises.find(e=>e.cardId===row.cardId)?.reps).toBe(9);
    response.pain='worse';
    expect(responseProposal(m,row,range).kind).toBe('hold');
  }
});
test('오래된 미합의 관찰은 이력에 남기고 최신 수행으로 쓰지 않는다',()=>{
  const {m,row}=exercise(person(2));
  delete row.response;
  row.performedOn='2025-12-09';
  expect(priorRecords(m,period.startDate)).toEqual([]);
  const plan=generatePlan(m,period.startDate,1);
  let data='';
  const storage={setItem:(_:string,v:string)=>{data=v;},getItem:()=>data || null} as unknown as Storage;
  for(const days of [2,0,undefined]){
    if(days==null)delete m.recentResistanceDays;
    else m.recentResistanceDays=days;
    saveWorkspace(storage,{version:1,setup:{mode:'new',source:'',...period},member:m,plan,body:null,bodyRevision:0,finals:[]});
    const loaded=loadWorkspace(storage)!.member;
    expect(confirmedResistanceDays(loaded)).toBe(days);
    expect(loaded.trainingProfile!.resistanceRecords![0].performedOn).toBe('2025-12-09');
  }
});

test('최근 주간 기록의 기준 기간과 여러 동작의 서로 다른 수행일을 대조한다',()=>{
  const {m,row}=exercise(person(2));
  delete row.response;
  const p=generatePlan(m,period.startDate,1);
  expect(()=>generatePlan(m,'2027-03-01',1)).toThrow(/28일/);
  expect(priorRecords(m,'2027-03-01')).toHaveLength(0);
  m.recentResistanceDays=0;
  expect(()=>finalizePlan(m,p,reviewPlan(m,p),'합성 확인자')).toThrow();
  m.recentResistanceDays=1;
  m.equipment.push('맨몸');
  m.trainingProfile!.familiarResistanceIds.push('squat');
  m.trainingProfile!.resistanceRecords!.push({...row,cardId:'squat',equipmentKey:doseOptions(m,'squat')[0].key,performedOn:'2026-12-07'});
  expect(reviewPlan(m,p).findings.some(f=>f.blocking && f.detail.includes('수행일 2일'))).toBe(true);
  delete m.recentResistanceDays;
  m.recentSessions=1;
  expect(()=>generatePlan(m,p.startDate,1)).toThrow(/전체 운동 1회/);
  expect(reviewPlan(m,p).findings.some(f=>f.blocking && f.detail.includes('수행일 2일'))).toBe(true);
});

test('저장된 동일 운동 기록이 겹치면 하나를 선택해 증량하지 않고 보류 사유를 지킨다',()=>{
  for(const pain of ['new','none'] as const) {
    const {m,row}=exercise(person(2));
    row.start=responseProposal(m,row,period).dose!;
    const plan=generatePlan(m,period.startDate,1);
    const original=finalizePlan(m,plan,reviewPlan(m,plan),'합성');
    const other=structuredClone(row);
    other.response!.pain=pain;
    other.start=null;
    m.trainingProfile!.resistanceRecords!.push(other);
    let data='';
    const storage={setItem:(_:string,v:string)=>{data=v;},getItem:()=>data || null} as unknown as Storage;
    saveWorkspace(storage,{version:1,setup:{mode:'new',source:'',...period},member:m,plan,body:null,bodyRevision:0,
      finals:[{snapshot:original,body:null}]});
    const saved=loadWorkspace(storage)!;
    const current=saved.member, rows=current.trainingProfile!.resistanceRecords!;
    for(const record of rows){
      const proposal=responseProposal(current,record,period);
      expect(proposal.kind).toBe(record.response!.pain==='new'?'hold':'check');
      expect(proposal.dose).toBeUndefined();
    }
    expect(()=>generatePlan(current,period.startDate,1)).toThrow();
    expect(()=>finalizePlan(current,plan,reviewPlan(current,plan),'합성')).toThrow();
    expect(saved.finals[0].snapshot.member.trainingProfile!.resistanceRecords).toHaveLength(1);
    rows.splice(1);
    // The referenced prior version is absent from this workspace.
    expect(responseProposal(current,rows[0],period).kind).toBe('maintain');
    expect(()=>finalizePlan(current,plan,reviewPlan(current,plan),'합성')).toThrow();
    Object.assign(rows[0].response!,historyFixture(current,rows[0],{performedOn:'2026-12-04',checkedOn:'2026-12-05'}));
    expect(responseProposal(current,rows[0],period).kind).toBe('increase');
    finalizePlan(current,plan,reviewPlan(current,plan),'합성');
  }
});

test('직전 수행을 대조하지 않은 날짜는 근력운동 일수나 반복 증가에 쓰지 않는다',()=>{
  const {m,row,response}=exercise(person(2));
  m.preferredDaysPerWeek=2;
  const initial=responseProposal(m,row,period);
  expect(initial.kind).toBe('increase');
  row.start=initial.dose!;
  const draft=generatePlan(m,period.startDate,1);
  const final=finalizePlan(m,draft,reviewPlan(m,draft),'합성 확인자');
  delete response.priorMatch;
  delete response.priorCheckedOn;
  let data='';
  const storage={setItem:(_:string,v:string)=>{data=v;},getItem:()=>data} as unknown as Storage;
  saveWorkspace(storage,{version:1,setup:{mode:'new',source:'',...period},member:m,plan:draft,body:null,bodyRevision:0,
    finals:[{snapshot:final,body:null}]});
  const saved=loadWorkspace(storage)!;
  const restored=saved.member.trainingProfile!.resistanceRecords![0];
  expect(restored.response!.priorOn).toBe('2026-12-04');
  expect(responseProposal(saved.member,restored,period).kind).toBe('maintain');
  expect(()=>generatePlan(saved.member,period.startDate,1)).toThrow();
  expect(()=>finalizePlan(saved.member,draft,reviewPlan(saved.member,draft),'합성 확인자')).toThrow();
  expect(saved.finals[0].snapshot.member.trainingProfile!.resistanceRecords![0].start!.reps).toBe(9);
  m.recentResistanceDays=m.preferredDaysPerWeek=1;
  expect(responseProposal(m,row,period).kind).toBe('maintain');
  Object.assign(response,historyFixture(m,row,{performedOn:'2026-12-04',checkedOn:'2026-12-05'}));
  expect(responseProposal(m,row,period).kind).toBe('check');
});

test('직전 회복일과 수행 조건을 바꾸면 같은 날짜라도 예전 확인을 재사용하지 않는다',()=>{
  const {m,row,response}=exercise(person(2));
  m.preferredDaysPerWeek=2;
  for (const [performedOn,checkedOn,kind] of [
    ['2026-12-04','2026-12-04','maintain'], ['2026-12-04','2026-12-10','maintain'],
    ['2026-11-11','2026-11-26','maintain'], ['2026-11-11','2026-11-25','increase'],
    ['2026-12-04','2026-12-09','increase'], ['2026-12-04','2026-02-30','maintain'],
  ]) {
    Object.assign(response,historyFixture(m,row,{performedOn,checkedOn}));
    expect(responseProposal(m,row,period).kind).toBe(kind);
  }
  Object.assign(response,historyFixture(m,row,{performedOn:'2026-12-04',checkedOn:'2026-12-05'}));
  for (const patch of [{priorOn:'2026-12-03'},{priorCheckedOn:'2026-12-06'},{targetRpe:7},{priorMatch:undefined}]) {
    const copy={...row,response:{...response,...patch}};
    expect(responseProposal(m,copy,period).kind).toBe('maintain');
  }
  for (const patch of [{source:'다른 기록'},{performedOn:'2026-12-08'},{observed:{...row.observed,reps:10}}])
    expect(responseProposal(m,{...row,...patch},period).kind).toBe('maintain');
  delete response.priorMatch;
  response.fatigue='high';
  expect(responseProposal(m,row,period).kind).toBe('reduce');
  response.pain='worse';
  expect(responseProposal(m,row,period).kind).toBe('hold');
});

test('출처를 구분할 수 없는 예전 직접 확인은 날짜와 확정판만 보존하고 증량에 쓰지 않는다',()=>{
  const {m,row,response}=exercise(person(2));
  m.preferredDaysPerWeek=2;
  row.start=responseProposal(m,row,period).dose!;
  const plan=generatePlan(m,period.startDate,1);
  const approved=finalizePlan(m,plan,reviewPlan(m,plan),'합성 확인자');
  const original=JSON.stringify(approved);
  for(const id of [undefined,'','   ','다른 작업의 판',approved.id]) {
    response.priorMatch!.finalId=id;
    let data='';
    const storage={setItem:(_:string,v:string)=>{data=v;},getItem:()=>data} as unknown as Storage;
    const workspace={version:1 as const,setup:{mode:'new' as const,source:'',...period},member:m,plan,body:null,bodyRevision:0,
      finals:[{snapshot:approved,body:null}]};
    saveWorkspace(storage,workspace);
    const loaded=loadWorkspace(storage)!;
    const restored=loaded.member.trainingProfile!.resistanceRecords![0];
    expect(restored.response).toMatchObject({priorOn:'2026-12-04',priorCheckedOn:'2026-12-05'});
    expect(restored.start?.reps).toBe(9);
    expect(responseProposal(loaded.member,restored,period).kind).toBe('maintain');
    expect(()=>generatePlan(loaded.member,period.startDate,1)).toThrow();
    expect(()=>finalizePlan(loaded.member,plan,reviewPlan(loaded.member,plan),'합성')).toThrow();
    expect(loaded.finals[0].snapshot).toEqual(approved);
    expect(JSON.stringify(approved)).toBe(original);
    loaded.member.recentResistanceDays=loaded.member.preferredDaysPerWeek=1;
    expect(responseProposal(loaded.member,restored,period).kind).toBe('maintain');
  }
});

test('저장본은 이미 선택한 판의 실제 수행과 일치하는 연결만 유지한다',()=>{
  const previous=exercise(person(2));
  const {m,row,response}=exercise(person(2));
  previous.row.performedOn='2026-12-04';
  previous.response.checkedOn='2026-12-05';
  previous.response.priorOn='';
  delete previous.response.priorCheckedOn;
  delete previous.response.priorMatch;
  previous.row.start={...previous.row.observed};
  const plan=generatePlan(previous.m,period.startDate,1);
  const prior=finalizePlan(previous.m,plan,reviewPlan(previous.m,plan),'합성 확인자');
  response.priorMatch!.finalId=prior.id;
  const storage={setItem:(_:string,v:string)=>{data=v;},getItem:()=>data} as unknown as Storage;
  let data='';
  const restore=()=>{
    const loaded=loadWorkspace(storage)!.member;
    return responseProposal(loaded,loaded.trainingProfile!.resistanceRecords![0],period).kind;
  };
  for(const mode of ['new','import'] as const){
    saveWorkspace(storage,{version:1,setup:{mode,source:'',...period},member:m,plan:null,body:null,bodyRevision:0,
      finals:[{snapshot:prior,body:null}]});
    expect(restore()).toBe('increase');
    const stored=JSON.parse(data);
    data=JSON.stringify({...stored,finals:[]});
    expect(restore()).toBe('maintain');
    const r=stored.member.trainingProfile.resistanceRecords[0].response;
    r.priorOn=r.priorMatch.priorOn='2026-12-03';
    data=JSON.stringify(stored);
    expect(restore()).toBe('maintain');
  }
  expect(row.start).toBeNull();
});

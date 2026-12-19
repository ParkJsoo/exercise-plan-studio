import { expect, test } from '@playwright/test';
import { compareHistory, type HistoryScope } from '../src/studio/responseHistory';
import { responseProposal } from '../src/studio/trainingResponse';
import { cohort, day, observation } from './simulation/cohort';

function setup() {
  const profile=cohort[0];
  function make(week:number) {
    const {row,member}=observation(profile,1,profile.initial,day(week*7-3),'',false);
    const period={startDate:day(week*7),weeks:1};
    const date=day(week*7-1);
    member.information.confirmedAt=member.health.confirmedAt=member.restrictions.confirmedAt=date;
    row.response!.checkedOn=member.recentWeekEnd=date;
    return {row,member,period,snapshot:{id:'합성-'+week,member,plan:period}};
  }
  const first=make(1),last=make(2),current=make(3);
  const finals=[first,last];
  const scope:HistoryScope={member:current.member,row:current.row,period:current.period,finals};
  return {scope,first,last,finals,current};
}

test('허용한 작업과 현재 조건에서만 읽고 실제 직전 날짜를 한 번만 제시한다',()=>{
  const {scope,first,last,finals,current}=setup();
  finals.push(structuredClone(last));
  const original=structuredClone(scope);
  const other={...scope,finals:[{get snapshot():never {throw Error('권한 없는 조회');}}]};
  expect(compareHistory(other)).toBeUndefined();
  expect(compareHistory(other,scope)).toBeUndefined();
  for (const patch of [{member:{...scope.member}},{row:{...scope.row}},{period:{...scope.period,weeks:2}}])
    expect(compareHistory({...scope,...patch},scope)).toBeUndefined();
  expect(responseProposal(scope.member,scope.row,scope.period).kind).toBe('maintain');
  const result=compareHistory(scope,scope);
  if (!result || 'reason' in result) throw Error(result?.reason);
  expect(result.series.map(o=>[o.performedOn,o.version])).toEqual([[last.row.performedOn,3],[first.row.performedOn,1]]);
  expect(result.previous.performedOn).toBe(last.row.performedOn);
  expect(compareHistory(scope,scope)).toEqual(result);
  expect(scope).toEqual(original);
  current.row.response!.priorOn=last.row.response!.checkedOn;
  expect(responseProposal(scope.member,scope.row,scope.period).kind).toBe('maintain');
  expect(compareHistory(scope,scope)).toEqual(result);
  expect(current.row.response!.priorOn).toBe(last.row.response!.checkedOn);
  Object.assign(current.row.response!,result.selection);
  expect(responseProposal(scope.member,scope.row,scope.period).kind).toBe('increase');
  expect(compareHistory(scope,scope)).toHaveProperty('reason');
});

test('중단·상충·확인 누락과 조건 변경을 과거의 다른 양호 기록으로 대체하지 않는다',()=>{
  for (const change of [
    ({last})=>{last.row.response!.pain='new';},
    ({last})=>{last.row.response!.recovery='partial';},
    ({last})=>{last.row.response!.completed=false;},
    ({last})=>{last.row.response!.sameLoad=false;},
    ({last})=>{last.row.response!.rir=last.row.response!.targetRir;},
    ({last})=>{last.row.source+='2';},
    ({last})=>{last.row.observed.restSeconds=99;},
    ({last})=>{last.member.goal='rehab';},
    ({last})=>{last.member.trainingProfile!.resistanceRecords=[];},
    ({last})=>{last.member.trainingProfile!.resistanceRecords!.push(last.row);},
    ({last})=>{last.row.agreementOnly=true;},
    ({last})=>{last.member.health.status='unknown';},
    ({first,last})=>{first.row.performedOn=last.row.performedOn;},
    ({finals})=>{finals.reverse();},
    ({current})=>{current.member.age=17;},
    ({current})=>{current.member.recentResistanceDays=0;},
    ({current})=>{current.member.information.status='unknown';},
    ({current})=>{current.row.response!.fatigue='high';},
    ({current})=>{current.row.response!.pain='worse';},
    ({current})=>{current.row.response!.checkedOn=current.row.performedOn;},
  ] as ((input:ReturnType<typeof setup>)=>void)[]) {
    const input=setup();
    change(input);
    const original=structuredClone(input.scope);
    expect(compareHistory(input.scope,input.scope),String(change)).toHaveProperty('reason');
    expect(input.scope).toEqual(original);
  }
});

test('최근 7일의 실제 수행일은 판이 겹쳐도 한 번만 세고 확인한 일수와 대조한다',()=>{
  const {scope,first,last,finals,current}=setup();
  for (const [index,item] of [first,last,current].entries()) {
    const offset=14+index*2;
    item.row.performedOn=day(offset);
    item.period.startDate=day(offset+2);
    const checked=day(offset+1);
    const {member}=item;
    member.health.confirmedAt=member.restrictions.confirmedAt=member.information.confirmedAt=checked;
    item.row.response!.checkedOn=member.recentWeekEnd=checked;
  }
  finals.push(structuredClone(last));
  expect(compareHistory(scope,scope)).toMatchObject({reason:expect.stringContaining('수행일 3일')});
  // The same three days still conflict if the first belongs to another movement.
  finals.shift();
  const other={...first.row,cardId:'bridge'};
  last.member.trainingProfile!.familiarResistanceIds.push(other.cardId);
  last.member.trainingProfile!.resistanceRecords!.push(other);
  expect(compareHistory(scope,scope)).toMatchObject({reason:expect.stringContaining('수행일 3일')});
  current.member.recentSessions=current.member.recentResistanceDays=3;
  const found=compareHistory(scope,scope);
  if (!found || 'reason' in found) throw Error(found?.reason);
  expect(found.previous.performedOn).toBe(last.row.performedOn);
  Object.assign(current.row.response!,found.selection);
  expect(responseProposal(current.member,current.row,current.period).kind).toBe('increase');
  const records=current.member.trainingProfile!.resistanceRecords!;
  records.push({...other,performedOn:day(17),response:undefined});
  expect(responseProposal(current.member,current.row,current.period).kind).toBe('maintain');
  expect(responseProposal(current.member,current.row,current.period).reason).toContain('이전 확정본과 다시 대조');
  expect(compareHistory(scope,scope)).toMatchObject({reason:expect.stringContaining('수행일 4일')});
  records.pop();
  expect(responseProposal(current.member,current.row,current.period).kind).toBe('increase');
  current.member.recentSessions=current.member.recentResistanceDays=2;
  expect(responseProposal(current.member,current.row,current.period).kind).toBe('maintain');
  expect(compareHistory(scope,scope)).toMatchObject({reason:expect.stringContaining('수행일 3일')});
});

test('이력 선택 후 목표·최근 기간·건강 확인일이 달라지면 이전 증량 근거를 재사용하지 않는다',()=>{
  for (const change of [
    (m:HistoryScope['member'])=>{m.goal='strength';},
    (m:HistoryScope['member'])=>{m.recentWeekEnd=day(19);},
    (m:HistoryScope['member'])=>{m.recentSessions=3;},
    (m:HistoryScope['member'])=>{m.health={...m.health,confirmedAt:day(19)};},
    (m:HistoryScope['member'])=>{m.restrictions.confirmedAt=day(19);},
  ]) {
    const {scope}=setup();
    const result=compareHistory(scope,scope);
    if (!result || 'reason' in result) throw Error(result?.reason);
    const {row,member,period}=scope;
    Object.assign(row.response!,result.selection);
    expect(responseProposal(member,row,period).kind).toBe('increase');
    change(member);
    expect(responseProposal(member,row,period).kind,String(change)).toBe('maintain');
  }
});

test('외부 기록의 잘못된 확인을 이력과 구별하고 직접 선택한 확정본의 두 날짜만 사용한다',()=>{
  const {scope,current,last}=setup();
  const {member,row,period}=current;
  const r=row.response!;
  const found=compareHistory(scope,scope);
  if (!found || 'reason' in found) throw Error(found?.reason);
  const {finalId,...legacy}=found.selection.priorMatch;
  expect(finalId).toBe(last.snapshot.id);
  for(const priorOn of [day(9),day(10),last.row.performedOn]){
    Object.assign(r,{priorOn,priorCheckedOn:day(13),priorMatch:{...legacy,priorOn,checkedOn:day(13)}});
    expect(responseProposal(member,row,period).kind).toBe('maintain');
    expect(compareHistory(scope)).toBeUndefined();
    const before=structuredClone(scope);
    expect(compareHistory(scope,scope)).toEqual(found);
    expect(scope).toEqual(before);
  }
  Object.assign(r,found.selection);
  expect(responseProposal(member,row,period).kind).toBe('increase');
  last.snapshot.id='';
  delete r.priorMatch;
  expect(compareHistory(scope,scope)).toHaveProperty('reason');
});

test('참고용 날짜의 차이나 잘못된 과거 날짜로 같은 실제 수행의 이력 대조를 막지 않는다',()=>{
  const {scope,current,last,finals}=setup();
  const duplicate=structuredClone(last);
  duplicate.snapshot.id='다시 확정';
  duplicate.row.response!.priorOn=day(-45);
  duplicate.row.response!.priorCheckedOn=day(-44);
  current.row.response!.priorOn=day(-60);
  finals.push(duplicate);
  const result=compareHistory(scope,scope);
  if (!result || 'reason' in result) throw Error(result?.reason);
  expect(result.previous.performedOn).toBe(last.row.performedOn);
  expect(result.selection.priorMatch.finalId).toBe(duplicate.snapshot.id);
  expect(current.row.response!.priorOn).toBe(day(-60));
  duplicate.row.response!.rir!++;
  expect(compareHistory(scope,scope)).toHaveProperty('reason');
});

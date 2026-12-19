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
    return {row,member,period,snapshot:{member,plan:period}};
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
  current.row.response!.priorOn=last.row.performedOn;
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
    ({current})=>{current.row.response!.priorOn=day(1);},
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
  expect(compareHistory(scope,scope)).toMatchObject({previous:{performedOn:last.row.performedOn}});
});

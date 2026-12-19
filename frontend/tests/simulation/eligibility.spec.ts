import { selectedPerformance } from '../../src/studio/responseHistory';
import { doseOptions } from '../../src/studio/resistanceDose';
import { expect, test } from '@playwright/test';
import { CARDS, finalizePlan, generatePlan, reviewPlan } from '../../src/studio/model';
import { responseProposal } from '../../src/studio/trainingResponse';
import { cohort, day, observation } from './cohort';

const profiles = cohort.filter(p=>p.path===0 && p.initial.sets===2);
function comparison(p:typeof profiles[number]) {
  const performed = p.days.at(-1)!+6;
  const {member,row,startDate} = observation(p,2,p.initial,day(performed),day(performed-7),false);
  const period = {startDate,weeks:1};
  return {member,row,startDate,compare:()=>responseProposal(member,row,period)};
}

test('여유가 반복돼도 해당 운동의 금지·허가 미확인·미확인 건강 상태에는 시작량을 제시하지 않는다',()=>{
  for(const p of profiles) {
    const {member,row,compare,startDate} = comparison(p);
    const name = CARDS.find(c=>c.id===p.cardId)!.name;
    const before = compare();
    expect(before.kind).toBe('increase');
    row.start = before.dose!;
    const plan = generatePlan(member,startDate,1);
    for(const suffix of ['금지','허가 미확인']) {
      member.health.value = name+' '+suffix;
      const proposal = compare();
      expect(proposal.dose).toBeUndefined();
      expect(proposal.reason).toContain(suffix);
      expect(()=>generatePlan(member,startDate,1)).toThrow();
      expect(()=>finalizePlan(member,plan,reviewPlan(member,plan),'합성 검토자')).toThrow();
    }
    member.health.value = '자전거 금지';
    expect(compare().kind).toBe('increase');
    member.health.status = 'unknown';
    expect(compare().dose).toBeUndefined();
    member.health.status = 'confirmed';
    member.restrictions.status = 'unknown';
    expect(compare().dose).toBeUndefined();
  }
});

test('제외 기간, 가능한 요일, 대체 동작에 따라 시작량을 선택할 수 있는지 구분한다',()=>{
  for(const p of profiles) {
    const {member,compare,startDate} = comparison(p);
    for(const kind of ['exclude','unable'] as const) {
      const choice = {cardId:p.cardId,kind,from:'',to:''};
      member.exerciseChoices = [choice];
      expect(compare().dose).toBeUndefined();
      Object.assign(choice,{from:startDate,to:day(20)});
      expect(compare().dose).toBeUndefined();
      choice.to = startDate;
      expect(!!compare().dose).toBe(!p.days.includes(1));
      member.trainingProfile!.familiarResistanceIds.push('bridge');
      expect(compare().kind).toBe('increase');
      member.exerciseChoices.push({cardId:'bridge',kind:'unable',from:'',to:''});
      expect(!!compare().dose).toBe(!p.days.includes(1));
      member.exerciseChoices.pop();
      member.trainingProfile!.familiarResistanceIds.pop();
      Object.assign(choice,{from:day(7),to:day(13)});
      expect(compare().kind).toBe('increase');
    }
  }
});

test('조건부 중지 안내 뒤의 별도 금지 지시는 보존한다',()=>{
  const {member,compare,startDate,row} = comparison(profiles[0]);
  member.health.value = '통증이 악화될 경우 운동 중지';
  row.start = compare().dose!;
  const plan = generatePlan(member,startDate,1);
  finalizePlan(member,plan,reviewPlan(member,plan),'합성 검토자');
  member.health.value += '. 스쿼트 금지';
  expect(compare().dose).toBeUndefined();
  expect(()=>finalizePlan(member,plan,reviewPlan(member,plan),'합성 검토자')).toThrow();
});

test('날짜 제외로 같은 동작을 연속일에 해야 하면 한 세트로 비교하고 주 경계도 대조한다',()=>{
  const {member,row,startDate,compare} = comparison(profiles[0]);
  member.availableWeekdays = [1,2,4];
  const omit = (offset:number)=>({cardId:row.cardId,kind:'exclude' as const,from:day(14+offset),to:day(14+offset)});
  member.exerciseChoices = [omit(3)];
  expect(compare().dose).toEqual({...row.observed,sets:1});
  row.start = compare().dose!;
  expect(generatePlan(member,startDate,1).sessions.map(s=>s.date)).toEqual([startDate,day(15)]);

  member.availableWeekdays = [1,4,7];
  member.exerciseChoices = [omit(0),omit(13)];
  const compareTwo = ()=>responseProposal(member,row,{startDate,weeks:2});
  expect(compare().kind).toBe('increase');
  expect(compareTwo().dose).toEqual({...row.observed,sets:1});
  expect(generatePlan(member,startDate,2).sessions.map(s=>s.date)).toEqual([day(17),day(20),day(21),day(24)]);
  member.exerciseChoices.pop();
  expect(compareTwo().kind).toBe('increase');
  row.start = compareTwo().dose!;
  expect(generatePlan(member,startDate,2).sessions).toHaveLength(4);
});

test('다른 주에만 가능한 대체 동작으로 이번 주의 연속일을 해소하지 않는다',()=>{
  const {member,row,startDate} = comparison(profiles[0]);
  member.availableWeekdays = [1,2,4];
  member.trainingProfile!.familiarResistanceIds.push('bridge');
  member.exerciseChoices = [
    {cardId:'bridge',kind:'unable',from:day(21),to:day(27)},
    {cardId:row.cardId,kind:'exclude',from:day(24),to:day(24)},
  ];
  const compare = ()=>responseProposal(member,row,{startDate,weeks:2});
  expect(compare().dose).toEqual({...row.observed,sets:1});
  row.start = compare().dose!;
  expect(generatePlan(member,startDate,2).sessions).toHaveLength(4);
  member.exerciseChoices[0].to = day(23);
  expect(compare().kind).toBe('increase');
});

test('같은 목적의 다른 동작은 배치할 수 있어도 연속일 제한은 유지한다',()=>{
  const {member,row,startDate,compare} = comparison(profiles[0]);
  member.availableWeekdays = [1,2,4];
  member.equipment.push('의자');
  member.trainingProfile!.familiarResistanceIds.push('chair-squat');
  member.exerciseChoices = [
    {cardId:row.cardId,kind:'exclude',from:day(15),to:day(17)},
    {cardId:'chair-squat',kind:'unable',from:day(17),to:day(17)},
  ];
  expect(compare().dose).toEqual({...row.observed,sets:1});
  row.start = compare().dose!;
  const plan = generatePlan(member,startDate,1);
  expect(plan.sessions.map(s=>s.date)).toEqual([day(14),day(15)]);
  finalizePlan(member,plan,reviewPlan(member,plan),'합성 검토자');
  member.equipment.pop();
  expect(compare().dose).toBeUndefined();
});

test('회차별 장소가 다르거나 대여를 받지 못한 날은 사용 가능한 대체 동작에서 뺀다',()=>{
  const {member,row,compare} = comparison(profiles[0]);
  member.trainingProfile!.familiarResistanceIds.push('chair-squat');
  member.exerciseChoices = [{cardId:row.cardId,kind:'exclude',from:day(14),to:day(14)}];
  const chair = {id:'chair',equipment:'의자',count:1,access:'received' as const,start:day(15),end:day(19)};
  member.inventory = {weekly:['a','b'],places:[
    {id:'a',name:'첫 장소',complete:true,items:[chair]},
    {id:'b',name:'둘째 장소',complete:true,items:[]},
  ]};
  expect(compare().dose).toBeUndefined();
  chair.start = day(14);
  expect(compare().kind).toBe('increase');
  member.inventory.weekly.reverse();
  expect(compare().dose).toBeUndefined();
  member.inventory.weekly.reverse();
  member.inventory.places[0].items[0].access = 'absent';
  expect(compare().dose).toBeUndefined();
});

test('요일 미지정 시 다른 동작의 상시 제외나 과거 제외로 대여일 후보를 늘리지 않는다',()=>{
  const {member,row,compare,startDate} = comparison({...profiles[0],cardId:'chair-squat'});
  member.availableWeekdays = null;
  member.inventory = {weekly:[],places:[{id:'a',name:'대여 장소',complete:true,items:[
    {id:'chair',equipment:'의자',count:1,access:'received',start:day(15),end:day(18)},
  ]}]};
  row.equipmentKey = doseOptions(member,row.cardId)[0].key;
  for(const [from,to] of [['',''],[day(7),day(13)]]) {
    member.exerciseChoices = [{cardId:'bridge',kind:'exclude',from,to}];
    expect(compare().dose).toBeUndefined();
    expect(()=>generatePlan(member,startDate,1)).toThrow();
  }
  member.availableWeekdays = [2,5];
  expect(compare().kind).toBe('maintain');
  const r=row.response!;
  Object.assign(r,selectedPerformance(member,row,{performedOn:r.priorOn,checkedOn:r.priorCheckedOn!}));
  expect(compare().kind).toBe('increase');
  row.start = compare().dose!;
  expect(generatePlan(member,startDate,1).sessions.map(s=>s.date)).toEqual([day(15),day(18)]);
});

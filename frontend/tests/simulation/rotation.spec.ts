import { doseOptions } from '../../src/studio/resistanceDose';
import assert from 'node:assert/strict';
import { test } from '@playwright/test';
import { editPlan, generatePlan, reviewPlan, finalizePlan } from '../../src/studio/model';
import { responseProposal } from '../../src/studio/trainingResponse';
import { cohort, day, observation, type Profile } from './cohort';

function mixed(p:Profile) {
  const {member,row,startDate} = observation(p,0,p.initial,day(-3),'',false);
  member.recentSessions = member.recentResistanceDays = 1;
  member.trainingProfile!.familiarResistanceIds.push('bridge');
  row.start = responseProposal(member,row,{startDate,weeks:2}).dose!;
  assert.deepEqual(row.start,{...p.initial,sets:1});
  return {member,row,startDate};
}

test('회차를 늘릴 때 확인한 두 동작으로 구성하고 합의량과 각 주의 총반복 상한을 보존한다',()=>{
  const profiles = cohort.filter(p=>p.path===0 && p.initial.sets<=2);
  assert.equal(profiles.length,192);
  for(const p of profiles) {
    const {member,row,startDate} = mixed(p);
    const original = structuredClone(member);
    const plan = generatePlan(member,startDate,2);
    const {sessions} = finalizePlan(member,plan,reviewPlan(member,plan),'합성 검토자').plan;
    assert.deepEqual(member,original);
    for(const week of [0,1]) {
      const rows = sessions.slice(week*p.days.length,(week+1)*p.days.length);
      assert.deepEqual(rows.map(s=>s.date),p.days.map(d=>day(week*7+d-1)));
      const chosen = rows.flatMap(s=>s.exercises.filter(e=>e.cardId===row.cardId));
      assert.equal(chosen.length,p.initial.sets);
      for(const {sets,reps,restSeconds} of chosen) assert.deepEqual({sets,reps,restSeconds},row.start);
      for(const s of rows) assert(s.exercises.some(e=>e.cardId==='bridge'));
    }
  }
});

test('대체 동작이 제외된 날을 위해 합의량을 남기고 수기 복제로 상한을 넘기면 차단한다',()=>{
  const {member,row,startDate} = mixed(cohort[0]);
  member.exerciseChoices = [{cardId:'bridge',kind:'unable',from:day(3),to:day(3)}];
  const plan = generatePlan(member,startDate,1);
  const [a,b] = plan.sessions;
  assert(!a.exercises.some(e=>e.cardId===row.cardId));
  const chosen = b.exercises.find(e=>e.cardId===row.cardId)!;
  assert(chosen);
  finalizePlan(member,plan,reviewPlan(member,plan),'합성 검토자');
  const changed = editPlan(plan,p=>{p.sessions[0].exercises.splice(1,0,{...chosen,id:'duplicate'});});
  const review = reviewPlan(member,changed);
  assert(review.findings.some(f=>f.blocking && f.detail.includes('주간 분량')));
  assert.throws(()=>finalizePlan(member,changed,review,'합성 검토자'));
  member.exerciseChoices[0].from = day(0);
  assert.throws(()=>generatePlan(member,startDate,1),/주간 분량/);
});

test('상한이 있는 두 합의를 다른 날에 배치하고 사용 불가한 날은 건너뛴다',()=>{
  const {member,row,startDate} = mixed(cohort[0]);
  const second = {...structuredClone(row),cardId:'bridge',equipmentKey:doseOptions(member,'bridge')[0].key};
  member.trainingProfile!.resistanceRecords!.push(second);
  member.exerciseChoices = [{cardId:'bridge',kind:'unable',from:day(3),to:day(3)}];
  const plan = generatePlan(member,startDate,1);
  const {sessions} = finalizePlan(member,plan,reviewPlan(member,plan),'합성 검토자').plan;
  assert.deepEqual(sessions.map(s=>s.exercises.filter(e=>e.kind==='resistance').map(e=>e.cardId)),[['bridge'],[row.cardId]]);
  assert.equal(second.start!.restSeconds,row.start!.restSeconds);
});

test('다른 장소의 같은 기구에는 지난 장소의 합의나 주간 횟수를 적용하지 않는다',()=>{
  const p = cohort.find(p=>p.cardId==='machine-seated-row')!;
  const {member,row,startDate} = mixed(p);
  member.inventory = {weekly:['a','b'],places:['a','b'].map(id=>({
    id,name:'장소 '+id,complete:true,items:[{id:'row-'+id,equipment:'시티드 로우 머신',access:'available',count:1}],
  }))};
  row.equipmentKey = doseOptions(member,row.cardId)[0].key;
  const plan = generatePlan(member,startDate,1);
  const {sessions} = finalizePlan(member,plan,reviewPlan(member,plan),'합성 검토자').plan;
  const lifts = sessions.map(s=>s.exercises.find(e=>e.cardId===row.cardId));
  assert.equal(lifts[0]?.startBinding?.equipmentKey,row.equipmentKey);
  assert(lifts[1] && !lifts[1].startBinding);
});

test('같은 목적의 두 합의 중 실제로 사용한 동작만 차감한다',()=>{
  const {member,row,startDate} = mixed(cohort[0]);
  member.equipment.push('의자');
  member.trainingProfile!.familiarResistanceIds.push('chair-squat');
  const second = {...structuredClone(row),cardId:'chair-squat',equipmentKey:doseOptions(member,'chair-squat')[0].key};
  member.trainingProfile!.resistanceRecords!.push(second);
  const plan = generatePlan(member,startDate,1);
  const {sessions} = finalizePlan(member,plan,reviewPlan(member,plan),'합성 검토자').plan;
  const actual = sessions.flatMap(s=>s.exercises.filter(e=>e.startBinding).map(e=>e.cardId));
  assert.deepEqual(actual.sort(),['chair-squat','squat']);
});

for(const name of ['스쿼트','힙 브리지'])test(name+' 상한 이내면 그 동작을 회전 계산에 남긴다',()=>{
  const {member,startDate}=mixed(cohort[0]);
  member.health.value=name+' 최대 2세트';
  const p=generatePlan(member,startDate,2);
  assert.equal(p.sessions.flatMap(s=>s.exercises).filter(e=>e.cardId==='squat').length,2);
  finalizePlan(member,p,reviewPlan(member,p),'합성 확인자');
});

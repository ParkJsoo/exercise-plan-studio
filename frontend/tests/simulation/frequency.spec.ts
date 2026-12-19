import { selectedPerformance } from '../../src/studio/responseHistory';
import assert from 'node:assert/strict';
import { test } from '@playwright/test';
import { finalizePlan, generatePlan, reviewPlan } from '../../src/studio/model';
import { compatibleStart, responseProposal } from '../../src/studio/trainingResponse';
import { cohort, day, observation } from './cohort';

test('한 번 수행한 동작을 주 2~7회로 바꿀 때 총반복 상한을 지키는 시작량만 제시한다',()=>{
  test.setTimeout(90_000);
  let manual = 0, automatic = 0;
  for(const p of cohort.filter(p=>p.days===cohort[0].days && p.scale==='rir')) {
    for(let days=2;days<=7;days++) {
      const {member,row,startDate} = observation(p,0,p.initial,day(-3),'',false);
      member.recentSessions = member.recentResistanceDays = 1;
      member.availableWeekdays = null;
      member.preferredDaysPerWeek = member.daysPerWeek = days;
      const response = row.response!;
      if (p.path===1) response.rir = p.target-1;
      if (p.path===2) response.fatigue = 'high';
      if (p.path===3) Object.assign(response,{rir:p.target+1,...selectedPerformance(member,row,{performedOn:day(-10),checkedOn:day(-9)})});
      const proposal = responseProposal(member,row,{startDate,weeks:1});
      const total = p.initial.sets*p.initial.reps;
      const candidate = p.initial.reps-(p.path===1?1:0);
      const reps = Math.min(Math.floor(total/days),candidate);
      const dose = {sets:1,reps,restSeconds:p.initial.restSeconds};
      if (reps<candidate) {
        assert.equal(proposal.kind,'check');
        assert(!proposal.dose);
        assert.deepEqual(proposal.reductionLimits,[dose]);
        row.start = {...dose,reps:reps+1};
        assert(!compatibleStart(row,proposal));
        assert.throws(()=>generatePlan(member,startDate,1),/주간 분량/);
        manual++;
      } else {
        assert.deepEqual(proposal.dose,dose);
        automatic++;
      }
      row.start = dose;
      assert(compatibleStart(row,proposal));
      const plan = generatePlan(member,startDate,1);
      const {sessions} = finalizePlan(member,plan,reviewPlan(member,plan),'합성 검토자').plan;
      const lifts = sessions.flatMap(s=>s.exercises.filter(e=>e.cardId===p.cardId));
      assert.equal(lifts.length,days);
      assert(lifts.reduce((sum,e)=>sum+e.sets!*e.reps!,0)<=total);
    }
  }
  assert.deepEqual({manual,automatic},{manual:1152,automatic:384});
});

test('회차별 한 번도 배정할 수 없다면 빈도를 재확인하고 다른 동작을 섞을 때는 실제 회차에서 판단한다',()=>{
  const p = cohort[0];
  const {member,row,startDate} = observation(p,0,{...p.initial,reps:1},day(-3),'',false);
  member.recentSessions = member.recentResistanceDays = 1;
  const compare = ()=>responseProposal(member,row,{startDate,weeks:1});
  assert.equal(compare().kind,'check');
  assert(!compare().reductionLimits);
  member.trainingProfile!.familiarResistanceIds.push('bridge');
  assert.equal(compare().kind,'maintain');
  member.exerciseChoices = [{cardId:row.cardId,kind:'exclude',from:startDate,to:startDate}];
  row.start = compare().dose!;
  const plan = generatePlan(member,startDate,1);
  finalizePlan(member,plan,reviewPlan(member,plan),'합성 검토자');
});

test('목록에만 있고 장비가 없거나 금지된 동작은 주간 반복을 분산할 수 없다',()=>{
  const p = cohort[0];
  const {member,row,startDate} = observation(p,0,p.initial,day(-3),'',false);
  member.recentSessions = member.recentResistanceDays = 1;
  member.trainingProfile!.familiarResistanceIds.push('chair-squat');
  const compare = ()=>responseProposal(member,row,{startDate,weeks:1});
  assert.equal(compare().reductionLimits?.[0].reps,4);
  row.start = compare().reductionLimits![0];
  const plan = generatePlan(member,startDate,1);
  finalizePlan(member,plan,reviewPlan(member,plan),'합성 검토자');
  member.equipment.push('의자');
  assert.equal(compare().kind,'maintain');
  member.health.value = '의자 앉았다 일어나기 금지';
  assert.equal(compare().reductionLimits?.[0].reps,4);
});

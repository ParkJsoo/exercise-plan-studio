import assert from 'node:assert/strict';
import { finalizePlan, generatePlan, reviewIsCurrent, reviewPlan, sessionMinutes, type Plan, type Review } from '../../src/studio/model';
import { responseProposal } from '../../src/studio/trainingResponse';
import { day, observation, weeks, type Profile } from './cohort';

export function simulate(p:Profile, log:(week:number,signal:string,kind:string,sets?:number,reps?:number)=>void) {
  let amount = {...p.initial}, paused = false, priorOn = '';
  let performedOn = day(p.days.at(-1)!-8);
  let previous:{plan:Plan;review:Review}|undefined;
  for(let i=0;i<weeks;i++) {
    const {member,row,startDate,signal,kind,dose} = observation(p,i,amount,performedOn,priorOn,paused);
    const original = structuredClone(member);
    const proposal = responseProposal(member,row,{startDate,weeks:1});
    assert.deepEqual(member,original);
    assert.equal(proposal.kind,kind,signal+' · '+proposal.kind+' · '+proposal.reason);
    assert.deepEqual(proposal.dose,dose);
    if(previous) {
      assert(!reviewIsCurrent(previous.review,member,previous.plan));
      assert.throws(()=>finalizePlan(member,previous!.plan,previous!.review,'합성 검토자'),/다시 검토/);
    }
    const draft = ()=>generatePlan(member,startDate,1);
    if(!dose) {
      row.start = {...amount};
      assert.throws(draft,/수행 반응 확인/);
      paused = true;
      priorOn = '';
    } else {
      if(kind!=='maintain') assert.throws(draft,/시작량을 선택/);
      row.start = {...dose};
      const plan = draft(), review = reviewPlan(member,plan);
      assert.deepEqual(review.findings.filter(f=>f.blocking).map(f=>f.detail),[]);
      const snap = finalizePlan(member,plan,review,'합성 검토자');
      assert.deepEqual(snap.plan.sessions.map(s=>s.date),p.days.map(d=>day(7*i+d-1)));
      for(const s of snap.plan.sessions) {
        assert(sessionMinutes(s)<=p.minutes+1e-9);
        const lifts = s.exercises.filter(e=>e.kind==='resistance');
        assert.equal(lifts.length,1);
        const {cardId,sets,reps,restSeconds} = lifts[0];
        assert.equal(cardId,p.cardId);
        assert.deepEqual({sets,reps,restSeconds},dose);
        assert(Object.isFrozen(lifts[0]));
      }
      previous = {plan,review};
      paused = false;
      priorOn = signal==='margin' ? performedOn : '';
      performedOn = snap.plan.sessions.at(-1)!.date;
      amount = {...dose};
    }
    log(i+1,signal,proposal.kind,dose?.sets,dose?.reps);
  }
}

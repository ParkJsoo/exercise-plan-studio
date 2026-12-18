import {expect,test} from '@playwright/test';
import {blankMember,editPlan,finalizePlan,generatePlan,reviewIsCurrent,reviewKey,reviewPlan,type Member} from '../src/studio/model';
import {editionState,planEvidence,weekMeasures} from '../src/studio/plan/evidence';
import {edition} from '../src/studio/plan/references';
import {decodeWorkspace} from '../src/studio/storage';

const start='2026-12-30', today='2026-12-19';
const fact={status:'confirmed' as const,source:'합성 면담',confirmedAt:'2026-12-14',value:'실내 활동'};
function member():Member {
  return {...blankMember(),age:35,experience:'걷기 경험',activity:'주말 산책',daysPerWeek:2,minutes:30,
    equipment:['맨몸'],health:{...fact,value:'현재 증상 없음'},information:fact,
    restrictions:{...fact,status:'not_applicable',value:''}};
}

test('문헌 범위는 확인된 회원, 대조한 원문과 실제 운동 종류로 제한한다',()=>{
  const m=member(),p=generatePlan(m,start,2);
  const refs=(patch:Partial<Member>)=>planEvidence({...m,...patch},p,false,today).rows.map(r=>r.id);
  expect(refs({age:18})).toEqual(['who-start','who-moderate','who-vigorous','who-strength-days']);
  for(const age of [19,64])expect(refs({age})).toContain('kr-rest-days');
  for(const age of [null,17,65,28.5])expect(refs({age})).toEqual([]);
  for(const status of ['unknown','conflict'] as const)expect(refs({health:{...fact,status}})).toEqual([]);
  expect(refs({goal:'rehab'})).toEqual([]);
  expect(refs({restrictions:fact})).toEqual([]);
  expect(planEvidence(m,p,true,today).rows).toEqual([]);
  const unconfirmed=editPlan(p,d=>{d.origin='imported'; d.sourceConfirmed=false;});
  expect(planEvidence(m,unconfirmed,false,today).rows).toEqual([]);
  const lifts=editPlan(p,d=>{for(const s of d.sessions)s.exercises=s.exercises.filter(e=>e.kind!=='aerobic');});
  expect(planEvidence(m,lifts,false,today).rows.map(r=>r.id)).not.toContain('who-moderate');
});

test('자료 유효 기한이 지나면 대안과 검토 키가 바뀌고 인용을 보류한다',()=>{
  const m=member(),p=generatePlan(m,start,2);
  expect(editionState('2026-12-17')).toBe('unavailable');
  expect(editionState('2027-03-18')).toBe('active');
  expect(planEvidence(m,p,false,'2027-03-19')).toEqual({status:'expired',rows:[]});
  expect(reviewKey(m,p,0,'2027-03-18')).not.toEqual(reviewKey(m,p,0,'2027-03-19'));
});

test('시작일부터 7일씩 집계하고 같은 날의 회차와 운동일, 미확인 시간을 구분한다',()=>{
  const p=generatePlan(member(),start,2);
  expect(weekMeasures({...member(),goal:'rehab'},p)).toEqual([]);
  const rows=weekMeasures(member(),p);
  expect(rows.map(r=>r.start)).toEqual([start,'2027-01-06']);
  expect(rows[0].resistanceDays).toBe(2);
  const changed=editPlan(p,d=>{
    d.sessions[1].date=start;
    d.sessions[0].exercises.find(e=>e.kind==='aerobic')!.minutes=null;
  });
  expect(weekMeasures(member(),changed)[0]).toEqual({start,count:2,resistanceDays:1,amount:null});
  expect(weekMeasures(member(),changed)[1]).toEqual(rows[1]);
  changed.sessions[0].date='2026-12-29';
  expect(weekMeasures(member(),changed)).toEqual([]);
});

test('판본과 인용 변조를 거부하고 기존 확정본과 문헌 없는 옛 기록도 복원한다',()=>{
  const m=member(),p=generatePlan(m,start,2),review=reviewPlan(m,p);
  expect(review.evidence?.digest).toBe(edition.digest);
  const stale=structuredClone(review);
  stale.evidence!.digest='old';
  expect(reviewIsCurrent(stale,m,p)).toBe(false);
  const forged=structuredClone(review);
  forged.evidence!.citations.push('다른 판본의 문구');
  expect(()=>finalizePlan(m,p,forged,'합성')).toThrow(/다시 검토/);
  const snapshot=finalizePlan(m,p,review,'합성');
  const next=editPlan(p,d=>{d.sessions[0].exercises[1].reps=6;});
  expect(reviewIsCurrent(review,m,next)).toBe(false);
  expect(Object.isFrozen(snapshot.review.evidence!.citations)).toBe(true);
  const workspace={version:1,setup:{mode:'new',source:'',startDate:start,weeks:2},
    member:m,plan:next,body:null,bodyRevision:0,finals:[{snapshot,body:null}]};
  expect(decodeWorkspace(workspace).finals[0].snapshot).toEqual(snapshot);
  const tampered=structuredClone(workspace);
  tampered.finals[0].snapshot.review.evidence!.citations.push('변조된 주장');
  expect(reviewIsCurrent(tampered.finals[0].snapshot.review,m,p)).toBe(false);
  expect(()=>decodeWorkspace(tampered)).toThrow(/확정본의 문헌/);
  const old=structuredClone(workspace);
  old.finals[0].snapshot.review.policyVersion='studio-2026-12-15.104';
  delete old.finals[0].snapshot.review.evidence;
  expect(decodeWorkspace(old).finals[0].snapshot.review.evidence).toBeUndefined();
});

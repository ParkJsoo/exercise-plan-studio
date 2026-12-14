import { expect, test } from '@playwright/test';
import { blankMember, emptyPlan, finalizePlan, makeExercise, reviewPlan, type Member } from '../src/studio/model';
import { doseOptions, matchesMovementRestriction, matchesRecord, type ResistanceRecord } from '../src/studio/resistanceDose';
import { emptyResponse, responseHold } from '../src/studio/trainingResponse';

const chest='machine-chest-press';
const aliases=[
  [chest,'체스트 프레스','체스트프레스 머신','체스트 프레스(머신)','체스트 프레스 (체스트 프레스 머신)'],
  ['machine-leg-press','레그 프레스','레그 프레스 머신','레그프레스（머신）'],
  ['machine-seated-row','시티드 로우','시티드 로우 머신','시티드 로우(머신)'],
  ['machine-hip-thrust','힙 쓰러스트','힙 쓰러스트 머신','힙 쓰러스트(머신)'],
];

function setup(cardId:string) {
  const fact={status:'confirmed' as const,source:'합성 관찰',value:'장소 확인',confirmedAt:'2026-12-14'};
  const m:Member={...blankMember(),age:35,daysPerWeek:2,minutes:45,goal:'strength',
    equipment:aliases.map(([id])=>makeExercise(id).equipment),experience:'머신 사용 시연',activity:'운동 기록 대조',
    health:fact,information:fact,restrictions:{...fact,status:'not_applicable',value:''},
    trainingProfile:{familiarResistanceIds:[cardId],aerobicCardId:null,maxAerobicMinutes:null,maxResistanceSets:null}};
  const ex=makeExercise(cardId);
  ex.cardId='custom';
  const session={id:'one',title:'합성 회차',date:fact.confirmedAt,exercises:[ex]};
  const plan=emptyPlan(m,session.date,1);
  plan.sessions=[session];
  const dose={sets:ex.sets,reps:ex.reps,restSeconds:ex.restSeconds};
  const row:ResistanceRecord={cardId,equipmentKey:doseOptions(m,cardId)[0].key,source:'합성 관찰',
    performedOn:'2026-12-11',observed:dose,start:{...dose},response:{...emptyResponse(),pain:'none',fatigue:'usual',
      recovery:'ready',completed:true,sameLoad:true,checkedOn:'2026-12-13',rpe:6,targetRpe:6}};
  m.trainingProfile!.resistanceRecords=[row];
  return {m,ex,plan,session,row};
}

test('머신 별칭은 새 통증·미회복 보류를 유지하고 합의량이나 관찰 기록의 근거가 되지 않는다',()=>{
  for(const [id,...names] of aliases) {
    const {m,ex,plan,session,row}=setup(id);
    expect(matchesRecord(row,session,ex)).toBe(true);
    finalizePlan(m,plan,reviewPlan(m,plan),'합성');
    for(const name of names) {
      ex.name=name;
      expect(matchesRecord(row,session,ex),name).toBe(false);
      expect(reviewPlan(m,plan).findings.some(f=>f.blocking && f.detail.includes('정확한 이름')),name).toBe(true);
      for(const patch of [{pain:'new'},{pain:'worse'},{recovery:'partial'},{recovery:'not_ready'}] as const) {
        Object.assign(row.response!,{pain:'none',recovery:'ready'},patch);
        expect(responseHold(m,'custom',name,ex.equipment),name).toBeTruthy();
        const review=reviewPlan(m,plan);
        expect(review.findings.some(f=>f.blocking && f.status==='conflict' && f.title.includes('수행 반응')),name).toBe(true);
        expect(()=>finalizePlan(m,plan,{...review,findings:[]},'합성'),name).toThrow();
      }
      Object.assign(row.response!,{pain:'none',recovery:'ready'});
    }
  }
});

test('동일 머신 별칭의 세트 상한은 합산하고 다른 머신은 분리한다',()=>{
  for(const [id,...names] of aliases) {
    const {m,ex,plan,session}=setup(id);
    m.trainingProfile!.resistanceRecords=[];
    m.trainingProfile!.maxResistanceSets=2;
    session.exercises.push(makeExercise(id));
    for(const name of names) {
      ex.name=name;
      const review=reviewPlan(m,plan);
      expect(review.findings.some(f=>f.blocking && f.title.includes('세트 상한') && f.detail.includes('4세트')),name).toBe(true);
      expect(()=>finalizePlan(m,plan,review,'합성'),name).toThrow();
    }
    session.exercises[0]=makeExercise(id===chest?'machine-leg-press':chest);
    finalizePlan(m,plan,reviewPlan(m,plan),'합성');
  }
});

test('동작 일부나 다른 장비 명칭으로 보류와 기록을 연결하지 않는다',()=>{
  for(const [id,other] of [['machine-seated-row','시티드 로우'],['machine-hip-thrust','힙 쓰러스트'],
    [chest,'서스펜션 체스트 프레스'],[chest,'레그 프레스 머신'],[chest,'체스트 프레스 보조 동작']]) {
    const {m,ex,session,row}=setup(id);
    row.response!.pain='new';
    expect(matchesMovementRestriction(other,makeExercise(id)),other).toBe(false);
    expect(responseHold(m,'custom',other),other).toBeUndefined();
    expect(matchesRecord(row,session,{...ex,name:other})).toBe(false);
  }
});

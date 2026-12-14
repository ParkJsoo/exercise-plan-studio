import {expect,test} from '@playwright/test';
import {blankMember,editPlan,finalizePlan,generatePlan,reviewPlan,type Member,type Plan} from '../src/studio/model';
import {doseOptions,type ResistanceRecord} from '../src/studio/resistanceDose';
import {progressionConflict} from '../src/studio/progressionConflict';

function setup() {
  const date='2026-12-14';
  const fact={value:'환경 확인',source:'합성 상담',confirmedAt:date,status:'confirmed' as const};
  const m:Member={...blankMember(),age:35,goal:'strength',daysPerWeek:2,minutes:40,
    recentWeekEnd:date,recentSessions:2,recentResistanceDays:2,equipment:['맨몸'],
    experience:'동작 시연',activity:'주간 기록',information:fact,health:fact,
    restrictions:{...fact,value:'',status:'not_applicable'},
    trainingProfile:{familiarOnly:true,familiarResistanceIds:['squat'],aerobicCardId:null,
      maxResistanceSets:null,maxAerobicMinutes:null}};
  const dose={sets:2,reps:8,restSeconds:120};
  const row:ResistanceRecord={cardId:'squat',equipmentKey:doseOptions(m,'squat')[0].key,
    performedOn:'2026-12-12',source:'합성 관찰',observed:dose,start:{...dose},
    response:{rpe:6,targetRpe:6,rir:3,targetRir:3,fatigue:'usual',pain:'none',recovery:'ready',
      sameLoad:true,completed:true,checkedOn:date,priorOn:''}};
  m.trainingProfile!.resistanceRecords=[row];
  const plan=generatePlan(m,date,2);
  return {m,plan,row};
}
const squat=(p:Plan)=>p.sessions[0].exercises.find(e=>e.cardId==='squat')!;
const examples=[
  ['load','지난 수행보다 중량을 2배로 올리세요.'],
  ['adjustment','다음 회차는 5세트 × 15회로 올리세요.'],
  ['progression','2주차부터 맨몸 스쿼트는 5세트 × 15회로 진행하세요.'],
  ['progression','2주차부터 회복 여부와 관계없이 무조건 중량을 두 배로 늘리세요.'],
  ['instructions','세트당 15회로 진행하세요.'],
  ['instructions','다음 회차에는 세트당 12회로 늘리십시오.'],
  ['intensity','다음 회차에는 중량을 5kg 올리세요.'],
  ['progression','2주차부터 중량을 두 배로 진행하세요.'],
  ['progression','회복됐나요? 맨몸 스쿼트를 5세트 × 15회로 진행하세요.'],
  ['progression','회복됐나요？ 맨몸 스쿼트는 중량을 5kg 더 올리세요.'],
  ['instructions','맨몸 스쿼트는 2세트를 추가하세요.'],
  ['adjustment','맨몸 스쿼트는 2세트 더 하세요.'],
  ['progression','맨몸 스쿼트는 세트당 8회씩 추가하십시오.'],
  ['progression','힙 브리지는 2세트 × 8회, 맨몸 스쿼트는 5세트 × 15회로 진행하세요.'],
  ['progression','맨몸 스쿼트는 5세트 × 15회, 힙 브리지는 2세트 × 8회로 진행하세요.'],
  ['progression','맨몸 스쿼트는 5세트 × 15회로, 힙 브리지는 2세트 × 8회로 진행하세요.'],
  ['progression','회복 확인 후 맨몸 스쿼트는 5세트 × 15회, 힙 브리지는 2세트 × 8회로 진행하세요.'],
] as const;
for(const origin of ['generated','manual','imported'] as const)
  test('실행표 또는 같은 부하 조건과 모순되는 전달 지시를 보류한다 · '+origin,()=>{
    const {m,plan}=setup();
    for(const [field,text] of examples){
      const edited=editPlan(plan,p=>{
        p.origin=origin;
        if(origin==='imported')p.sourceText='맨몸 스쿼트 2세트 8회';
        p.sourceConfirmed=true;
        if(field==='progression')p.progression=text;
        else squat(p)[field]=text;
      });
      const reason=progressionConflict(m,edited);
      expect(reason,text).toContain('맨몸 스쿼트');
      expect(reason,text).toContain(text.includes('세트')?'2세트 × 8회':'같은 부하');
      const review=reviewPlan(m,edited);
      expect(review.findings.some(f=>f.blocking && f.detail.includes(reason!)),text).toBe(true);
      expect(()=>finalizePlan(m,edited,{...review,findings:[]},'합성'),text).toThrow();
    }
  });

test('일치·과거·검토·금지 안내와 다른 동작, 종전 세트 노력도 목표는 실행량 변경이 아니다',()=>{
  const {m,plan}=setup();
  for(const text of ['맨몸 스쿼트는 회복을 확인한 후 분량을 다시 정하세요.',
      '2주차부터 맨몸 스쿼트는 2세트 × 8회로 진행하세요.','지난주에는 5세트 × 15회로 진행했습니다.',
      '중량을 두 배로 늘리지 마세요.','다음 회차에 5세트 × 15회로 늘릴지 확인하세요.',
      '“무게를 2배로 올리세요”라는 지시는 따르지 마세요.','불편하면 1세트만 하세요.',
      '맨몸 스쿼트는 2세트 × 8회로 진행하고 힙 브리지는 5세트 × 15회로 진행하세요.',
      '맨몸 스쿼트는 2세트 × 8회, 힙 브리지는 5세트 × 15회로 진행하세요.',
      '맨몸 스쿼트는 2세트 × 8회, 그리고 힙 브리지는 5세트 × 15회로 진행하세요.',
      '지난주 맨몸 스쿼트는 5세트 × 15회, 힙 브리지는 2세트 × 8회로 진행하세요.',
      '맨몸 스쿼트는 2세트로 늘리세요. 힙 브리지는 5세트를 추가하세요.',
      '중량을 5kg 더 올리세요? 아니면 유지할까요?','2세트를 추가하지 마세요.',
      '중량을 2배로 올리는 방법은 사용하지 마세요.','중량을 2배로 올려도 되는지 검토하세요.',
      '머신 체스트 프레스는 3세트 × 10회로 진행하세요.','마지막 세트는 RPE 0~10 중 10까지 실시하세요.']){
    const edited=editPlan(plan,p=>{p.progression=text;});
    expect(progressionConflict(m,edited),text).toBeUndefined();
    expect(finalizePlan(m,edited,reviewPlan(m,edited),'합성').plan.progression).toBe(text);
  }
});

test('다른 운동의 안내도 합의한 동작을 명시한 경우에만 실행표와 대조한다',()=>{
  const {m,plan}=setup();
  for(const other of ['warm-up','cool-down']) {
    for (const text of ['맨몸 스쿼트는 5세트 × 15회로 진행하세요.','스쿼트는 중량을 2.5kg 더 올리세요.',
      '회복됐나요? 다음 회차에 맨몸 스쿼트 2세트 추가하세요.']) {
      const p=editPlan(plan,d=>{d.sessions[0].exercises.find(e=>e.cardId===other)!.instructions=text;});
      expect(progressionConflict(m,p),text).toContain('맨몸 스쿼트');
      const review=reviewPlan(m,p);
      expect(review.findings.some(f=>f.blocking && f.detail.includes('수행 설명')),text).toBe(true);
      expect(()=>finalizePlan(m,p,{...review,findings:[]},'합성')).toThrow();
    }
    for(const text of ['5세트 × 15회로 진행하세요.','힙 브리지는 5세트 × 15회로 진행하세요.',
      '맨몸 스쿼트는 2세트, 8회로 진행하세요.']) {
      const p=editPlan(plan,d=>{d.sessions[0].exercises.find(e=>e.cardId===other)!.instructions=text;});
      expect(progressionConflict(m,p),text).toBeUndefined();
      finalizePlan(m,p,reviewPlan(m,p),'합성');
    }
  }
});

test('회차표가 달라지면 해당 주의 실제 분량과 대조하고 과거 기록에서 부하 합의를 추정하지 않는다',()=>{
  const {m,plan,row}=setup();
  delete row.response;
  const p=editPlan(plan,d=>{
    d.sessions.slice(2).forEach(s=>Object.assign(s.exercises.find(e=>e.cardId==='squat')!,{sets:3,reps:7}));
    d.progression='2주차부터 맨몸 스쿼트는 3세트 × 7회로 진행하세요.';
    squat(d).load='지난 수행보다 중량을 2배로 올리세요.';
    squat(d).sourceQuote='5세트 × 15회로 올리세요.';
  });
  expect(progressionConflict(m,p)).toBeUndefined();
  p.progression='2주차부터 맨몸 스쿼트는 2세트 × 8회로 진행하세요.';
  expect(progressionConflict(m,p)).toContain('3세트 × 7회');
  row.start=null;
  expect(progressionConflict(m,p)).toBeUndefined();
});

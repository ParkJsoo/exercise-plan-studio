import {expect,test} from '@playwright/test';
import {blankMember,editPlan,finalizePlan,generatePlan,reviewPlan,type Member} from '../src/studio/model';
import {doseOptions,type ResistanceRecord} from '../src/studio/resistanceDose';
import {emptyResponse,responseProposal,type TrainingResponse} from '../src/studio/trainingResponse';
import {projectPlan} from '../src/studio/handoutDocument';

const date='2026-12-14';
function scenario(cardId='squat',patch:Partial<TrainingResponse>={pain:'new'}) {
  const fact={value:'실내 운동 환경',status:'confirmed' as const,confirmedAt:date,source:'합성 면담'};
  const m:Member={...blankMember(),age:39,goal:'strength',daysPerWeek:2,minutes:40,activity:'주간 기록',experience:'동작 시연',
    equipment:['맨몸','체스트 프레스 머신','레그 프레스 머신'],information:fact,health:fact,restrictions:{...fact,status:'not_applicable',value:''},
    trainingProfile:{familiarOnly:true,familiarResistanceIds:[cardId,'bridge'],aerobicCardId:null,maxAerobicMinutes:null,maxResistanceSets:null}};
  const original=generatePlan(m,date,1);
  const row:ResistanceRecord={cardId,source:'합성 기록',performedOn:'2026-12-11',equipmentKey:doseOptions(m,cardId)[0].key,
    observed:{sets:2,reps:8,restSeconds:120},start:null,response:{...emptyResponse(),checkedOn:date,pain:'none',fatigue:'usual',
      recovery:'ready',completed:true,sameLoad:true,rpe:6,targetRpe:6,...patch}};
  m.trainingProfile!.resistanceRecords=[row];
  const plan=editPlan(original,d=>{for(const s of d.sessions)s.exercises=s.exercises.filter(e=>e.cardId!==cardId);});
  return {m,row,original,plan};
}

test('통증·회복으로 보류한 동작을 행에서 삭제한 뒤에도 다른 전달 칸의 실행 지시는 차단한다',()=>{
  for (const patch of [{pain:'new'},{pain:'worse'},{recovery:'not_ready'},{recovery:'partial'}] as const) {
    const {m,row,original,plan}=scenario('squat',patch);
    expect(responseProposal(m,row,plan).kind).toBe('hold');
    expect(()=>generatePlan(m,date,1)).toThrow(/수행 반응/);
    expect(reviewPlan(m,original).findings.some(f=>f.blocking)).toBe(true);
    finalizePlan(m,plan,reviewPlan(m,plan),'합성');
    const order='맨몸 스쿼트를 2세트 × 8회로 진행하세요.';
    for (const field of ['progression','title','instructions','load','intensity','adjustment','purpose'] as const) {
      const p=editPlan(plan,d=>{
        if(field==='progression')d.progression=order;
        else if(field==='title')d.sessions[0].title=order;
        else d.sessions[0].exercises[0][field]=order;
      });
      const review=reviewPlan(m,p);
      expect(review.findings.some(f=>f.blocking && f.detail.includes('맨몸 스쿼트')),field).toBe(true);
      expect(()=>finalizePlan(m,p,{...review,findings:[]},'합성'),field).toThrow();
    }
  }
});

test('보류한 운동의 지시를 과거 수행·중단 조건·대체 동작과 구분한다',()=>{
  const {m,plan}=scenario();
  for (const direction of ['맨몸 스쿼트를 하세요','스쿼트 2세트 × 8회','회복됐나요? 맨몸 스쿼트를 해 주세요.',
    '힙 브리지는 보류하고 맨몸 스쿼트를 하세요.','힙 브리지 대신 스쿼트 10회 후 통증 여부를 확인하세요.',
    '내일부터 매일 맨몸 스쿼트 실시','맨몸 스쿼트를 하세요. 통증 시 중단하세요.',
    '맨몸 스쿼트 2세트를 진행하세요. 이후 상태를 확인하세요.',
    '맨몸 스쿼트 2세트 수행 후 통증이 있으면 중단하세요.',
    '맨몸 스쿼트 2세트를 진행하세요 통증 시 중단하세요.']) {
    plan.progression=direction;
    expect(()=>finalizePlan(m,plan,reviewPlan(m,plan),'합성'),direction).toThrow();
  }
  for (const note of ['맨몸 스쿼트를 보류하고 힙 브리지를 하세요.','맨몸 스쿼트 2세트 대신 힙 브리지를 하세요.',
    '맨몸 스쿼트를 하지 말고 힙 브리지를 하세요.','맨몸 스쿼트가 가능한지 확인하세요.',
    '지난주 맨몸 스쿼트 2세트 × 8회 수행 기록','맨몸 스쿼트 2세트는 보류합니다.',
    '맨몸 스쿼트 2세트 수행 후 통증 악화로 보류','맨몸 스쿼트 2세트 실시 후 통증이 발생하여 중단했습니다.',
    '맨몸 스쿼트 2세트 수행 후 통증 기록','맨몸 스쿼트 2세트 수행함',
    '맨몸 스쿼트 2세트를 실시한 후 통증이 있었다','“맨몸 스쿼트 2세트를 진행하세요”라는 지시는 따르지 마세요.',
    '통증이 있으면 맨몸 스쿼트를 중단하세요.','맨몸 스쿼트 2세트가 가능할까요?',
    '덤벨 고블릿 스쿼트를 하세요.','맨몸 스쿼트에서 통증이 발생하면 즉시 멈추세요.']) {
    plan.progression=note;
    const review=reviewPlan(m,plan);
    expect(review.findings.filter(f=>f.blocking),note).toEqual([]);
    expect(projectPlan(finalizePlan(m,plan,review,'합성'),null,1).plan!.progression).toBe(note);
  }
});

test('머신 명칭 변형으로도 해당 운동의 보류를 유지하고 다른 머신은 구분한다',()=>{
  const {m,plan}=scenario('machine-chest-press',{recovery:'partial'});
  for(const alias of ['머신 체스트 프레스','체스트프레스','체스트 프레스 머신','체스트 프레스（머신）']){
    plan.progression=alias+'를 2세트 실시하세요.';
    expect(reviewPlan(m,plan).findings.some(f=>f.blocking && f.detail.includes('머신 체스트 프레스')),alias).toBe(true);
  }
  plan.progression='체스트 프레스는 제외하고 레그 프레스 머신을 2세트 실시하세요.';
  finalizePlan(m,plan,reviewPlan(m,plan),'합성');
  plan.progression='서스펜션 체스트 프레스를 2세트 실시하세요.';
  expect(reviewPlan(m,plan).findings.some(f=>f.title.includes('수행 반응') && f.blocking)).toBe(false);
});

test('분량을 먼저 실행한 뒤 확인·기록·조건부 중단하라는 안내는 계속 보류한다',()=>{
  const {m,plan}=scenario();
  for(const text of ['맨몸 스쿼트 2세트를 실시한 뒤 통증 여부를 확인하세요',
    '맨몸 스쿼트 2세트 × 8회로 진행하고 통증이 있으면 중단하세요',
    '맨몸 스쿼트 10회 후 통증 여부를 기록하세요',
    '맨몸 스쿼트는 매일 10회 하고 통증이 있으면 중단하세요','맨몸 스쿼트 10회 후 반응을 확인하세요',
    '스쿼트를 10회씩 수행한 후에 불편 여부를 기록해 주세요.',
    '“맨몸 스쿼트 10회를 하세요.”라는 지시를 보류합니다. 다음 회차에 스쿼트 2세트를 하세요.',
    '“맨몸 스쿼트 10회를 하세요.”라는 지시대로 수행하세요.']) {
    const p=editPlan(plan,d=>{d.sessions[0].exercises[0].instructions=text;});
    const review=reviewPlan(m,p);
    expect(review.findings.some(f=>f.blocking && f.detail.includes('보류한 동작')),text).toBe(true);
    expect(()=>finalizePlan(m,p,{...review,findings:[]},'합성'),text).toThrow();
  }
});

test('과거 수행, 인용한 지시의 취소와 회피 안내는 원문 그대로 전달한다',()=>{
  const {m,plan}=scenario();
  for(const text of ['맨몸 스쿼트 2세트를 수행했고 통증은 없습니다',
    '“맨몸 스쿼트 10회를 하세요.”라는 지시를 보류합니다.',
    '"맨몸 스쿼트 2세트 × 8회를 하세요!"라는 안내는 따르지 마세요.',
    '맨몸 스쿼트 2세트는 피하세요','스쿼트 2세트는 피하십시오.',
    '스쿼트 2세트를 실시한 후 통증을 기록했습니다.','맨몸 스쿼트 2세트 × 8회로 진행했고 통증으로 중단했습니다.']) {
    const p=editPlan(plan,d=>{d.progression=text;});
    const review=reviewPlan(m,p);
    expect(review.findings.filter(f=>f.blocking),text).toEqual([]);
    expect(projectPlan(finalizePlan(m,p,review,'합성'),null,1).plan!.progression).toBe(text);
  }
});

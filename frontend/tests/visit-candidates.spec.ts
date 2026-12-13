import { expect, test } from '@playwright/test';
import { newVisit, reviewVisit, suggestVisitActions } from '../src/studio/visitModel';

function atLibrary(cap=6) {
  const d = newVisit('2026-06-01');
  const fact = {status:'confirmed' as const, value:'직접 확인', source:'합성 문진', confirmedAt:d.date};
  d.reason='교대 중 짧은 활동';
  d.question='교대 직후 어떻게 시작할까요?';
  d.place='도서관 열람실 밖 평지';
  d.preference='조용한 실내 활동';
  Object.assign(d.member,{age:39, activity:'실내 이동', experience:'평지 보행', equipment:['맨몸'],
    information:fact, health:fact, restrictions:{...fact, status:'not_applicable',value:''}, minutes:cap,
    trainingProfile:{aerobicCardId:'walk', familiarResistanceIds:[], maxAerobicMinutes:cap, maxResistanceSets:null}});
  return d;
}

test('교대 중 걷기 후보는 시작·휴식·대안을 제시하고 시점과 실행량·실측은 합의 전까지 비운다',()=>{
  for (const cap of [6,3]) {
    const d = atLibrary(cap);
    const a = suggestVisitActions(d).find(action=>action.kind==='exercise')!;
    expect(a).toMatchObject({cardId:'walk',where:d.place,status:'candidate',fieldCheck:'',when:'',amount:'',minutes:null});
    expect(a.rationale).toContain('상한 '+cap+'분');
    expect(a.rationale).toContain(d.preference);
    expect(a.method).toContain('평탄');
    expect(a.rest).toContain('총시간');
    expect(a.intensity).toContain('말');
    expect(a.alternative).toContain('붐비');
    expect(a.adjustment).toContain('중단');
    d.actions=[{...a,status:'selected'}];
    expect(reviewVisit(d).findings.some(f=>f.blocking && f.actionId===a.id)).toBe(true);
  }
});

test('자전거만 선호하면 장비를 대조하고 기간 계획 시작량과 상한을 합의량으로 사용하지 않는다',()=>{
  const d=atLibrary();
  d.place='집 작은방';
  d.preference='집에서는 걷기 대신 고정식 자전거만 가능합니다.';
  d.member.trainingProfile={...d.member.trainingProfile!,aerobicCardId:'cycle',startAerobicMinutes:4};
  const exercises=()=>suggestVisitActions(d).filter(a=>a.kind==='exercise');
  expect(exercises()).toEqual([]);
  d.member.equipment.push('자전거');
  expect(exercises()).toHaveLength(1);
  const [a]=exercises();
  expect(a).toMatchObject({cardId:'cycle',amount:'',minutes:null,fieldCheck:''});
  expect(a.rationale).toContain('시작량 4분');
  expect(a.rationale).toContain('상한 6분');
  expect(a.alternative).toContain('안장');
  d.preference='고정식 자전거는 불가';
  expect(exercises()).toEqual([]);
});

test('측정 설명·확인 부족은 운동을 자동 제안하지 않고 근력 목표는 확인한 동작과 장비를 대조한다',()=>{
  const d=atLibrary();
  d.question='측정 결과 설명만 원합니다';
  expect(suggestVisitActions(d).map(a=>a.checkType)).toEqual(['measurement']);
  const noAge={...d,member:{...d.member,age:null}};
  expect(suggestVisitActions(noAge)[0].rationale).toContain('측정일과 단위');
  expect(suggestVisitActions(noAge)[0].rationale).not.toContain('성인');
  noAge.question='체성분 결과로 운동을 해도 될까요?';
  expect(suggestVisitActions(noAge)[0].rationale).toMatch(/측정일과 단위.*운동 제안 보류/);
  d.question='동작을 어떻게 시작할까요?';
  d.member.goal='strength';
  d.member.trainingProfile={...d.member.trainingProfile!,familiarOnly:true,familiarResistanceIds:['chair-squat']};
  const exercises=()=>suggestVisitActions(d).filter(a=>a.kind==='exercise');
  expect(exercises()).toEqual([]);
  d.member.equipment.push('의자');
  expect(exercises().map(a=>a.cardId)).toEqual(['chair-squat']);
  d.member.health.status='unknown';
  expect(exercises()).toEqual([]);
  d.handoff.active=true;
  expect(suggestVisitActions(d)).toEqual([]);
});

test('상담 후보와 수기 운동도 정보에 적힌 걷기 금지와 시간 제한에 맞아야 한다',()=>{
  const d=atLibrary();
  d.preference='걷기만';
  d.member.information={...d.member.information,value:'걷기 금지'};
  expect(suggestVisitActions(d).map(a=>a.kind)).toEqual(['check']);
  d.member.information.value='걷기 최대 3분';
  const a=suggestVisitActions(d).find(a=>a.kind==='exercise')!;
  expect(a.rationale).toContain('걷기 최대 3분');
  d.actions=[{...a,status:'selected',minutes:4,amount:'총 4분',when:'점심 뒤',fieldCheck:'동작 확인'}];
  expect(reviewVisit(d).findings.some(f=>f.blocking && f.detail.includes('걷기 최대 3분'))).toBe(true);
});

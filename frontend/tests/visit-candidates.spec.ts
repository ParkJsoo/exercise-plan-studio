import { expect, test } from '@playwright/test';
import { editVisit, finalizeVisit, newVisit, reviewVisit, suggestVisitActions } from '../src/studio/visitModel';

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

test('단일 걷기 선호는 확인과 걷기만 제시하고 부정·복합·불분명한 문장은 대조할 원문을 남긴다',()=>{
  const d=atLibrary(15);
  d.question='점심 후 실내에서 8분 이내로 걸을까요?';
  for (const preference of ['실내 걷기 8분 이내','실내 복도 걷기만','점심 뒤 실내 걷기 6분 이내','퇴근 후 실내 걷기 최대 ５분']) {
    d.preference=preference;
    const actions=suggestVisitActions(d);
    expect(actions.map(a=>a.cardId || a.kind)).toEqual(['check','walk']);
    expect(actions[1].rationale).toContain(preference);
    expect(actions[1]).toMatchObject({status:'candidate',when:'',amount:'',minutes:null,fieldCheck:''});
  }
  for (const preference of ['걷기 금지','걷기 8분인지 10분인지 모름','실내 걷기 8분 이내. 통증 있음',
    '실내 걷기 8분 이내 또는 자전거','실내 걷기 0분 이내','걷기 8분 이상','걷기 미확인']) {
    d.preference=preference;
    const actions=suggestVisitActions(d);
    expect(actions.map(a=>a.kind)).toEqual(['check']);
    expect(actions[0].rationale).toContain(preference);
  }
});

test('걷기 선호의 상한을 카드와 수기에 적용하고 변경한 뒤에는 지난 판을 보존하며 재검토한다',()=>{
  for (const manual of [true,false]) {
    const d=atLibrary(15);
    if (manual) d.member.trainingProfile=undefined;
    Object.assign(d,{summary:'통로의 혼잡 여부를 살펴보세요.',professional:'합성 상담자',teachBack:'언제 시작할지 설명함',
      preference:'점심 뒤 실내 걷기 6분 이내',nextCheck:'실내 통로를 확인하세요.'});
    const a=suggestVisitActions(d)[1];
    d.actions=[{...a,...(manual?{title:'실내 복도 걷기',cardId:''}:{}),status:'selected',minutes:6,amount:'휴식 포함 총 6분',when:'점심 뒤',fieldCheck:'직접 확인'}];
    const reviewed=reviewVisit(d);
    const first=finalizeVisit(d,reviewed);
    const next=editVisit(d,n=>{n.preference='점심 뒤 실내 걷기 5분 이내';});
    expect(next.actions[0]).toMatchObject({status:'candidate',fieldCheck:''});
    expect(()=>finalizeVisit(next,reviewed)).toThrow();
    Object.assign(next.actions[0],{status:'selected',fieldCheck:'다시 확인'});
    const blocked=reviewVisit(next);
    expect(blocked.findings.some(f=>f.blocking && f.status==='conflict' && f.detail.includes(next.preference))).toBe(true);
    expect(()=>finalizeVisit(next,blocked)).toThrow();
    Object.assign(next.actions[0],{minutes:5,amount:'휴식 포함 총 5분'});
    expect(finalizeVisit(next,reviewVisit(next)).selected[0].minutes).toBe(5);
    expect(first.selected[0].minutes).toBe(6);
  }
});

test('수기 운동의 동사·실행량과 대안에서도 걷기 상한과 금지 기록을 대조한다',()=>{
  const d=atLibrary(15);
  d.member.trainingProfile=undefined;
  Object.assign(d,{summary:'복도 이동',professional:'합성 확인',teachBack:'본인 설명',nextCheck:'통로 확인',preference:'실내 걷기 8분 이내'});
  const original=suggestVisitActions(d)[1];
  for (const part of [{method:'실내 복도를 천천히 걸으세요.'},{method:'천천히 걸어 보세요.'},{amount:'걷기 총 9분'},{alternative:'대신 복도 걷기 9분'}]) {
    d.actions=[{...original,title:'복도 한 바퀴',purpose:'점심시간 실내 이동',cardId:'',method:'천천히 이동',alternative:'여건이 안 되면 휴식',
      status:'selected',minutes:9,amount:'휴식 포함 총 9분',when:'점심 뒤',fieldCheck:'직접 확인',...part}];
    expect(reviewVisit(d).findings.some(f=>f.blocking && f.detail.includes(d.preference))).toBe(true);
    expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
  }
  d.member.equipment.push('자전거');
  Object.assign(d.actions[0],{cardId:'cycle',title:'고정식 자전거',equipment:'자전거',alternative:'대신 복도에서 10분 걷기'});
  expect(reviewVisit(d).findings.some(f=>f.blocking && f.detail.includes(d.preference))).toBe(true);
  Object.assign(d.actions[0],{...original,minutes:9,amount:'휴식 포함 총 9분',status:'selected',when:'점심 뒤',fieldCheck:'대조 완료'});
  for(const suffix of [' (휴식 포함)','입니다','인지 10분인지 모름']){
    d.preference='실내 걷기 8분 이내'+suffix;
    expect(reviewVisit(d).findings.some(f=>f.blocking && f.detail.includes(d.preference))).toBe(true);
  }
  d.preference='걷기 금지';
  expect(reviewVisit(d).findings.some(f=>f.blocking && f.detail.includes(d.preference))).toBe(true);
});

test('질문의 걷기 시간은 자동 선택하지 않고 선호보다 짧아도 원문과 대조한다',()=>{
  const d=atLibrary(12);
  Object.assign(d,{question:'휴게실에서 ５분 이내로만 걸을까요?',preference:'걷기만 최대 9분',
    summary:'혼잡하면 쉬세요.',professional:'합성 상담자',teachBack:'시점 설명'});
  const walk=suggestVisitActions(d)[1];
  expect(walk).toMatchObject({status:'candidate',minutes:null,amount:'',fieldCheck:''});
  expect(walk.rationale).toContain(d.question);
  d.actions=[{...walk,status:'selected',minutes:9,amount:'총 9분',when:'자정',fieldCheck:'보행 확인'}];
  expect(reviewVisit(d).findings.some(f=>f.blocking && f.detail.includes(d.question))).toBe(true);
  expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
  Object.assign(d.actions[0],{minutes:5,amount:'총 5분'});
  expect(finalizeVisit(d,reviewVisit(d)).selected).toHaveLength(1);
  d.preference='걷기 최대 4분';
  expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
});

test('같은 시점·장소에 선택한 운동만 합산하고 보류·시점 변경을 반영한다',()=>{
  const d=atLibrary(10);
  Object.assign(d,{summary:'교대 직전 활동',professional:'합성 상담자',teachBack:'시점 설명'});
  d.actions=suggestVisitActions(d).filter(a=>a.kind==='exercise').map((a,i)=>({...a,status:'selected',
    minutes:7,amount:i?'1세트 4회':'총 7분',when:i?'화요일 교대 전':'화요일 교대전',where:i?'매표소 대기실':'매표소대기실',fieldCheck:'시범 확인'}));
  expect(reviewVisit(d).findings.some(f=>f.blocking && f.detail.includes('합계 14분'))).toBe(true);
  expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
  for(const change of [{when:'수요일 교대 전'},{where:'별관'},{status:'held',holdReason:'시간 부족'},{minutes:3}]) {
    const next=editVisit(d,n=>{Object.assign(n.actions[1],change);});
    expect(finalizeVisit(next,reviewVisit(next)).kind).toBe('practice');
  }
});

test('걷는 시간 질문과 선호 상한은 가능 시간이 없어도 같은 시점의 두 걷기를 합쳐 대조한다',()=>{
  const d=atLibrary(12);
  Object.assign(d,{question:'5분 이내로 걷는 게 좋을까요?',preference:'걷기만',summary:'합성 보행',professional:'합성 상담',teachBack:'시점 설명'});
  const a=suggestVisitActions(d)[1];
  d.actions=[{...a,status:'selected',minutes:9,amount:'총 9분',when:'저녁',fieldCheck:'시범 확인'}];
  expect(reviewVisit(d).findings.some(f=>f.blocking && f.detail.includes(d.question))).toBe(true);
  Object.assign(d.actions[0],{minutes:4,amount:'총 4분'});
  d.actions.push({...d.actions[0],id:'return',method:'돌아올 때도 통로를 비우고 천천히 걸으세요.'});
  for (const minutes of [null,12]) {
    d.member.minutes=minutes;
    expect(reviewVisit(d).findings.some(f=>f.blocking && f.detail.includes('걷기 합계 8분'))).toBe(true);
  }
  d.question='어디서 시작할까요?';
  d.preference='걷기 최대 7분';
  expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
  d.preference='걷기 최대 8분';
  expect(finalizeVisit(d,reviewVisit(d)).selected).toHaveLength(2);
});

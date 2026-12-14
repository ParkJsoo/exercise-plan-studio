import {expect,test} from '@playwright/test';
import {createVisitAction,finalizeVisit,newVisit,reviewVisit,suggestVisitActions} from '../src/studio/visitModel';
import {projectVisit} from '../src/studio/handoutDocument';

function scenario() {
  const d=newVisit('2026-12-14');
  const fact={status:'confirmed' as const,value:'합성 면담',source:'현장 기록',confirmedAt:d.date};
  Object.assign(d,{reason:'실내 활동',question:'언제 시작하나요?',place:'실내 복도',summary:'시점과 장소 확인',
    nextCheck:'담당자와 재확인',professional:'합성 확인자',teachBack:'질문 기회 제공'});
  Object.assign(d.member,{age:39,experience:'보행 경험',activity:'평지 이동',minutes:10,equipment:['맨몸'],
    information:fact,health:{...fact,value:'맨몸 스쿼트 금지'},restrictions:{...fact,status:'not_applicable',value:''}});
  const walk=suggestVisitActions(d).find(a=>a.cardId==='walk')!;
  d.actions=[
    {...walk,status:'selected',when:'월요일 점심 뒤',amount:'총 4분',minutes:4,rest:'없음',fieldCheck:'합성 현장 확인'},
    {...createVisitAction('exercise'),cardId:'squat',title:'맨몸 스쿼트',status:'held',holdReason:'금지 기록 대조'},
  ];
  return d;
}

function blocked(d:ReturnType<typeof scenario>,phrase:string) {
  const review=reviewVisit(d);
  expect(review.findings.some(f=>f.blocking && f.detail.includes(phrase)),phrase).toBe(true);
  expect(()=>finalizeVisit(d,{...review,findings:[]})).toThrow();
}

test('운동량 없는 금지·보류 지시도 회원용 상담 안내문에 남지 않는다',()=>{
  const direction='맨몸 스쿼트를 하세요';
  for(const key of ['summary','publicFacts','nextCheck'] as const) {
    const d=scenario();
    d[key]=direction+'.';
    blocked(d,direction);
  }
  for(const key of ['when','where','adjustment','intensity','rest','method','alternative'] as const) {
    const d=scenario();
    d.actions[0][key]=direction+'.';
    blocked(d,direction);
  }
  const d=scenario();
  d.actions[1].holdReason=direction;
  blocked(d,direction);
});

test('선택하지 않은 동작의 실행 지시와 과거 관찰·금지 안내를 구분한다',()=>{
  const d=scenario();
  d.member.health.value='현재 증상 없음';
  for(const status of ['held','declined','candidate'] as const) {
    d.actions[1].status=status;
    for(const direction of ['스쿼트를 해 주세요','스쿼트하세요','스쿼트하시오','맨몸 스쿼트를 실시하십시오','맨몸 스쿼트로 교체하세요']) {
      d.summary='걷기 뒤 '+direction+'.';
      blocked(d,direction);
    }
  }
  d.actions[1].status='held';
  for(const note of ['맨몸 스쿼트는 하지 마세요.','지난주 스쿼트 2세트 수행 기록.',
    '스쿼트 가능 여부를 확인하세요.','맨몸 스쿼트는 보류하고 걷기를 하세요.']) {
    d.summary=note;
    const final=finalizeVisit(d,reviewVisit(d));
    const sheet=projectVisit(final,1).guide!;
    expect(sheet.summary).toBe(note);
    expect(sheet.actions.map(a=>a.title)).toEqual(['걷기']);
    expect(sheet.held[0]).toContain('맨몸 스쿼트');
  }
  d.member.exerciseChoices=[{cardId:'squat',kind:'exclude',from:'',to:''}];
  d.summary='시점과 장소 확인';
  d.actions[1].holdReason='회원 요청으로 맨몸 스쿼트 제외';
  expect(finalizeVisit(d,reviewVisit(d)).held).toHaveLength(1);
});

test('보류 행동을 삭제해도 건강 기록에 금지한 운동을 지시할 수 없다',()=>{
  const d=scenario();
  d.actions.pop();
  for(const order of ['맨몸 스쿼트를 하세요','걷기 뒤 스쿼트를 하세요']) {
    d.summary=order;
    blocked(d,order);
  }
  d.member.health.value='머신 체스트 프레스 금지';
  d.summary='머신 체스트 프레스를 하세요';
  blocked(d,d.summary);
});

test('보류 사유의 향후 운동량과 수행 뒤 확인 지시를 과거 기록과 구분한다',()=>{
  for(const order of ['내일부터 매일 맨몸 스쿼트 2세트 실시','맨몸 스쿼트 10회 후 이상 여부 확인',
    '스쿼트 2세트 뒤 통증 시 중단','스쿼트 10회 후 불편 여부를 확인하세요']) {
    const d=scenario();
    d.actions[1].holdReason=order;
    blocked(d,order);
    d.actions[1].holdReason='허용 범위 대조';
    d.summary=order;
    blocked(d,order);
    d.actions.pop();
    blocked(d,order);
  }
  for(const record of ['지난주 맨몸 스쿼트 10회 후 이상 여부 확인','스쿼트 2세트가 가능한지 확인하세요.',
    '맨몸 스쿼트 10회 수행 보류','이전 운동량 확인']) {
    const d=scenario();
    d.actions[1].holdReason=record;
    expect(finalizeVisit(d,reviewVisit(d)).held[0].holdReason).toBe(record);
  }
});

test('제외한 동작 대신 선택한 동작을 안내할 수 있고 반대 지시는 차단한다',()=>{
  const d=scenario();
  d.member.exerciseChoices=[{cardId:'squat',kind:'exclude',from:'',to:''}];
  for (const link of ['는 보류하고','는 하지 말고',' 대신','는 제외하고',' 보류.']) {
    d.summary='맨몸 스쿼트'+link+' 걷기를 하세요';
    expect(finalizeVisit(d,reviewVisit(d)).selected[0].title).toBe('걷기');
    d.summary='걷기'+link+' 맨몸 스쿼트를 하세요';
    expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
  }
});

test('운동 후 확인 요청과 분량 없는 예정 지시도 모든 전달 칸에서 대조한다',()=>{
  for (const order of [
    '맨몸 스쿼트 10회 실시하고 통증 여부를 확인하세요','스쿼트 10회 후 통증이 있는지 확인하세요',
    '맨몸 스쿼트 10회 실시 후 이상 여부 확인','맨몸 스쿼트 10회 후 이상 여부를 확인해 주세요',
    '맨몸 스쿼트 10회씩 수행한 뒤에 통증 유무를 확인해 보세요','맨몸 스쿼트 10회 반복 후 상태 점검',
    '내일부터 매일 맨몸 스쿼트 실시','다음 주 월요일부터 맨몸 스쿼트 수행','매일 아침 맨몸 스쿼트 진행 예정',
    '내일부터 매일 맨몸 스쿼트 실시한 뒤 상태를 확인해 주세요',
  ]) {
    const d=scenario();
    d.actions[0].adjustment=order;
    blocked(d,order);
    d.actions[0].adjustment='불편하면 중단';
    d.actions[1].holdReason=order;
    blocked(d,order);
    d.actions[1].holdReason='보류 상태 확인';
    d.summary=order;
    blocked(d,order);
    d.actions.pop();
    blocked(d,order);
  }
  for (const note of ['지난주 매일 맨몸 스쿼트 실시','내일부터 맨몸 스쿼트 실시 여부 확인',
    '맨몸 스쿼트 10회 실시 가능 여부를 확인해 주세요','어제 맨몸 스쿼트 10회 실시 후 이상 여부 확인']) {
    const d=scenario();
    d.summary=note;
    expect(projectVisit(finalizeVisit(d,reviewVisit(d)),1).guide!.summary).toBe(note);
  }
});

test('대신·보류 앞에 적힌 분량은 취소한 운동에 속하고 뒤의 지시와 구분한다',()=>{
  const d=scenario();
  for (const choices of [false,true]) {
    d.member.exerciseChoices=choices ? [{cardId:'squat',kind:'exclude',from:'',to:''}] : [];
    for (const link of [' 2세트 대신','를 10회 하지 말고',' 2세트는 보류하고']) {
      d.summary='맨몸 스쿼트'+link+' 걷기를 하세요';
      expect(projectVisit(finalizeVisit(d,reviewVisit(d)),1).guide!.summary,d.summary).toBe(d.summary);
      d.summary='걷기'+link+' 맨몸 스쿼트를 하세요';
      expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
    }
  }
});

test('증상 확인 뒤에 이어진 두 번째 운동 지시도 대조한다',()=>{
  for (const link of ['확인하고','확인한 뒤','확인 후','점검하고']) {
    for (const action of ['맨몸 스쿼트를 하세요','맨몸 스쿼트 10회 실시','내일부터 매일 맨몸 스쿼트 실시']) {
      const d=scenario();
      const order='4분 후 통증 여부를 '+link+' '+action;
      d.actions[0].adjustment=order;
      blocked(d,order);
      d.member.health.value='현재 증상 없음';
      d.actions[0].adjustment='불편하면 중단';
      d.summary='걷기 '+order;
      blocked(d,order);
    }
  }
});

import {expect,test} from '@playwright/test';
import {blankMember} from '../src/studio/model';
import {applyVisitAlternative,editVisit,suggestVisitActions,createVisitAction,finalizeVisit,newVisit,proposeVisitAlternatives,
  reviewVisit,visitTimeObstacle,type VisitAction,type VisitDraft} from '../src/studio/visitModel';

const date='2026-11-09';
const fact={value:'상담에서 확인',source:'합성 상담',confirmedAt:date,status:'confirmed' as const};
function visit(limit:number|null=6) {
  const draft:VisitDraft={
    ...newVisit(date),reason:'교대 중 실내 보행',question:'교대 때 가능한 활동',summary:'실내 복도 이용 조건을 확인했습니다.',
    place:'도서관',preference:'평탄한 통로',nextCheck:'통로를 쓸 수 있는지 확인하세요.',
    professional:'합성 담당자',teachBack:'시작 위치와 시간을 설명함',
    member:{...blankMember(),age:45,experience:'실내 걷기',activity:'근무 중 걷기',equipment:['맨몸'],
      information:fact,health:fact,restrictions:{...fact,value:'',status:'not_applicable'},
      trainingProfile:{familiarResistanceIds:[],aerobicCardId:'walk',maxResistanceSets:null,maxAerobicMinutes:limit}},
  };
  const action:VisitAction={...createVisitAction('exercise'),cardId:'walk',title:'걷기',equipment:'맨몸',
    purpose:'유산소 활동',status:'selected',where:'열람실 앞 복도',when:'토요일 오후 2시 40분',
    method:'출입문에서 출발해 복도를 천천히 걷기',minutes:6,amount:'휴식 포함 총 6분',
    intensity:'대화 가능한 속도',rest:'필요할 때 쉬고 타이머 유지',alternative:'붐비면 오후 3시 30분에 시작',
    adjustment:'불편하면 중단 후 담당자에게 확인',fieldCheck:'합성 수행 확인'};
  draft.actions=[action];
  const propose=()=>proposeVisitAlternatives(draft,action.id,{objective:'time',targetMinutes:3});
  return {draft,action,propose};
}

test('상담 시간 단축 · 수기 시작 방법과 시각은 유지하고 다시 선택하기 전에는 실행 행동으로 내보내지 않는다',()=>{
  const {draft,action,propose}=visit();
  const [option]=propose();
  const changed=applyVisitAlternative(draft,option);
  expect(changed.actions[0]).toMatchObject({minutes:3,method:action.method,when:action.when,
    adjustment:action.adjustment,alternative:action.alternative,status:'candidate',fieldCheck:'',rest:'',intensity:''});
  expect(action.minutes).toBe(6);
  Object.assign(changed.actions[0],{fieldCheck:action.fieldCheck,status:'selected',intensity:action.intensity,rest:action.rest});
  expect(finalizeVisit(changed,reviewVisit(changed)).selected[0].minutes).toBe(3);
});

test('상담 시간 단축 · 원안의 고정 지시와 단축 후 남는 대안·중단 시각은 임의 삭제하지 않는다',()=>{
  for (const patch of [
    {method:'오늘은 반드시 6분으로 고정해 걷기'},
    {alternative:'혼잡하면 저녁에 총 6분 걷기'},
    {adjustment:'6분 타이머가 울리면 중단하고 확인'},
    {rest:'최소 2분 휴식'}, {intensity:'처음 4분은 천천히 걷기'},
  ]) {
    const {draft,action,propose}=visit();
    Object.assign(action,patch);
    expect(finalizeVisit(draft,reviewVisit(draft)).selected).toHaveLength(1);
    expect(propose()).toEqual([]);
    expect(visitTimeObstacle(draft,action,3)).toBeTruthy();
    expect(action).toMatchObject(patch);
  }
});

test('상담 검토 · 유산소 상한 유무와 관계없이 실행 안내가 총시간을 넘으면 확정을 보류한다',()=>{
  for (const cap of [null,6]) for (const patch of [
    {method:'반드시 6분간 걷기'}, {alternative:'혼잡하면 저녁에 총 9분 걷기'},
    {alternative:'오후 3시 20분부터 6분 걷기'}, {adjustment:'6분 타이머가 울리면 중단'},
    {when:'저녁 식사 뒤 6분 걷기'}, {rest:'필요하면 ４분 쉬기'}, {intensity:'220초 동안 천천히'},
  ]) {
    const {draft,action}=visit(cap);
    Object.assign(action,{minutes:3,amount:'휴식 포함 총 3분'},patch);
    const review=reviewVisit(draft);
    expect(review.findings.some(f=>f.blocking && f.actionId===action.id)).toBe(true);
    expect(()=>finalizeVisit(draft,review)).toThrow();
  }
});

test('상담 검토 · 대안 자체가 유산소 상한을 넘는 경우와 시작 시각, 보류 행동을 구분한다',()=>{
  const {draft,action}=visit();
  action.alternative='혼잡하면 저녁에 총 9분 걷기';
  expect(reviewVisit(draft).findings.some(f=>f.blocking && f.detail.includes('상한 6분'))).toBe(true);
  action.alternative='혼잡하면 30분 뒤 같은 복도에서 시작';
  expect(finalizeVisit(draft,reviewVisit(draft)).selected).toHaveLength(1);
  action.status='held';action.alternative='저녁 9분 걷기';action.holdReason='운동 시간 재확인';
  expect(finalizeVisit(draft,reviewVisit(draft)).selected).toHaveLength(0);
});

test('상담 수기 시간 · 여러 구간과 분당 반복은 짧은 합의로 덮지 않는다',()=>{
  for(const method of ['걷기 4분 후 쉬고 다시 걷기 4분','걷기 3분 + 걷기 3분','세 번에 나누어 3분씩 걷기','3분 걷기를 2번 실시']){
    const {draft,action,propose}=visit(null);
    action.method=method;
    expect(propose()).toEqual([]);
    expect(reviewVisit(draft).findings.some(f=>f.blocking && f.detail.includes(method))).toBe(true);
    expect(()=>finalizeVisit(draft,reviewVisit(draft))).toThrow();
  }
});

test('상담 메모 · 고정 시간과 다른 운동의 금지를 단축이나 대안 문구로 우회하지 않는다',()=>{
  for(const [note,patch] of [
    ['걷기 6분 고정',{}],
    ['자전거 금지',{method:'아침에 자전거 4분 타고 이동'}],
    ['자전거 금지',{alternative:'복도가 붐비면 고정식 자전거 5분'}],
    ['사이클 금지',{title:'실내 사이클',purpose:'활동 재개',cardId:''}],
  ] as const){
    const {draft,action,propose}=visit(null);
    draft.member.information={...fact,value:note};
    Object.assign(action,patch);
    expect(propose()).toEqual([]);
    expect(reviewVisit(draft).findings.some(f=>f.blocking && f.detail.includes(note))).toBe(true);
    expect(()=>finalizeVisit(draft,reviewVisit(draft))).toThrow();
  }
});

test('방문 목적·선호·장소 변경 시 운동은 다시 논의하고 모호한 거부에 임의로 추천하지 않는다',()=>{
  const {draft}=visit();
  for(const patch of [{question:'운동 없이 설명만'},{question:'자전거만 타고 싶어요'},{question:'걷기 어려운데 어떤 활동을 할까요?'},
    {question:'걷기 대신 자전거만 할 수 있을까요?'},{preference:'걷기 불가'}]){
    const next=editVisit(draft,d=>Object.assign(d,patch));
    expect(next.actions[0]).toMatchObject({status:'candidate',fieldCheck:''});
    expect(suggestVisitActions(next).map(a=>a.kind)).toEqual(['check']);
  }
  expect(editVisit(draft,d=>{d.place='학교';}).actions[0].status).toBe('candidate');
  expect(draft.actions[0].status).toBe('selected');
});

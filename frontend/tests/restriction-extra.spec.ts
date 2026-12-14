import { expect, test } from '@playwright/test';
import { blankMember, finalizePlan, generatePlan, reviewPlan, type Member } from '../src/studio/model';
import { restrictionIssue } from '../src/studio/restrictionNotes';
import { editVisit, finalizeVisit, newVisit, proposeVisitAlternatives, reviewVisit, suggestVisitActions } from '../src/studio/visitModel';

const date='2026-12-10';
function member(value:string):Member {
  const fact={status:'confirmed' as const,source:'합성 문진',confirmedAt:date,value:'환경 대조'};
  return {...blankMember(),age:40,goal:'body_composition',experience:'기구 시연 확인',activity:'실내 이동',
    equipment:['레그 프레스 머신','시티드 로우 머신','체스트 프레스 머신'],daysPerWeek:3,minutes:45,
    information:fact,health:{...fact,value},restrictions:{...fact,status:'not_applicable',value:''}};
}

function visit(){
  const d=newVisit(date,{member:member('불편 없음')});
  Object.assign(d,{reason:'근무 중 짧은 활동',question:'어디에서 시작할까요?',summary:'통로 여건을 살펴보세요.',
    place:'연수원 복도',professional:'합성 상담자',teachBack:'휴게시간과 장소를 설명함',nextCheck:'담당자에게 현재 허용 범위를 확인하세요.'});
  const walk=suggestVisitActions(d).find(a=>a.cardId==='walk')!;
  d.actions=[{...walk,status:'selected',amount:'휴식 포함 총 7분',minutes:7,when:'화요일 점심 후',fieldCheck:'시범 및 합의 확인'}];
  return d;
}

test('해제는 해당 운동에만 적용하고 조건·과거·미확인·보류 기록이 있으면 확정을 막는다',()=>{
  const plan=generatePlan(member('불편 없음'),'2026-12-14',1);
  expect(plan.sessions.some(s=>s.exercises.some(ex=>ex.cardId==='walk'))).toBe(true);
  for(const note of [
    '걷지 마세요 / 자전거 금지 해제','걷기는 하지 마시고 자전거 금지 해제','걸으면 안 됩니다 / 자전거 허용',
    '걷기 / 자전거 금지','걷기 및 자전거 금지','걷기 금지 해제, 현재 걷기 금지',
    '통증이 없으면 걷기 금지 해제','재검 후 걷기 금지 해제','내일부터 걷기 금지 해제','지난주 걷기 금지 해제',
    '걷기 금지 해제 여부 미확인','걷기 금지 해제 전','걷기 금지 해제하지 않음','보행 금지 해제 보류',
    '걷기 금지 해제 예정','걷기 금지 해제 확인 필요','걷기 금지 아님?','걷지 않도록 하세요','걸으면 안 돼요',
    '걷기 금지 해제 확인, 단 아직 승인 전','걷기 금지 해제 확인, 미확인',
    '재검 후 자전거 금지 해제 및 걷기 금지 해제','걷기 금지 해제 및 자전거 허용 모두 미확인',
    '걷기 금지 해제, 자전거 허용 모두 미확인','걷기 중 통증이 있으면 즉시 중단, 지금은 걷기 금지',
    '걷기 삼가세요','걷기 자제 요망','당분간 걷기 보류',
  ]){
    const m=member(note);
    expect(()=>generatePlan(m,plan.startDate,1),note).toThrow();
    expect(()=>finalizePlan(m,plan,reviewPlan(m,plan),'합성 확인자'),note).toThrow();
    const d=visit();
    d.member.health.value=note;
    expect(suggestVisitActions(d).some(a=>a.cardId==='walk'),note).toBe(false);
    expect(()=>finalizeVisit(d,reviewVisit(d)),note).toThrow();
  }
});

test('현재 해제 완료·금지 없음·증상 발생 시 중단은 그 자체로 현재 운동 금지가 아니다',()=>{
  for(const note of [
    '걷기 금지가 해제되었습니다','걷기 금지 해제 완료','걷기 금지 해제 확인','걷기 금지 사항이 없습니다',
    '걷기 금지 해제, 자전거 보류','걷기 금지 해제, 자전거 6분 이내','걷기 및 자전거 금지 해제','걷기 중 통증이 있으면 즉시 중단','보행 중 불편 시 중단',
    '보행은 금지되지 않았습니다','통증이 생기면 걷기를 즉시 중단','걷기 제한 없음','걷기 금지하지 않음',
  ]){
    const m=member(note);
    expect(generatePlan(m,'2026-12-14',1).sessions,note).toHaveLength(3);
    const d=visit();
    d.member.health.value=note;
    expect(finalizeVisit(d,reviewVisit(d)).selected[0].cardId,note).toBe('walk');
    d.member.restrictions.status='unknown';
    expect(()=>finalizeVisit(d,reviewVisit(d)),note).toThrow();
  }
});

test('각 운동의 허용과 금지를 분리하되 다른 운동의 대안으로 금지를 우회하지 않는다',()=>{
  const walk={cardId:'walk',name:'걷기'};
  const cycle={cardId:'cycle',name:'고정식 자전거'};
  for(const note of ['자전거는 금지하고 걷기는 허용','걷기는 가능하지만 자전거는 금지','걷기 허용 및 자전거 금지',
    '걷기 허용 / 자전거 금지','걷기 금지 해제, 자전거 금지 유지']){
    const m=member(note);
    expect(restrictionIssue(m,walk),note).toBeNull();
    expect(restrictionIssue(m,cycle)?.status,note).toBe('conflict');
    expect(restrictionIssue(m,{...walk,alternative:'대신 자전거 타기'})?.detail,note).toContain('대안');
    expect(generatePlan(m,'2026-12-14',1).sessions,note).toHaveLength(3);
  }
});

test('상담 질문·방문 이유의 금지는 수기 재선택과 단축을 막고 보류한 설명 안내는 보존한다',()=>{
  for(const key of ['question','reason'] as const){
    const edited=editVisit(visit(),d=>{d[key]='현재 걷기 금지. 다른 활동을 할 수 있을까요?';});
    expect(edited.actions[0]).toMatchObject({status:'candidate',fieldCheck:''});
    expect(proposeVisitAlternatives(edited,edited.actions[0].id,{objective:'time',targetMinutes:4})).toEqual([]);
    Object.assign(edited.actions[0],{status:'selected',fieldCheck:'합성 재확인',cardId:'',title:'실내 걷기'});
    const review=reviewVisit(edited);
    expect(review.findings.some(f=>f.blocking && f.detail.includes(key==='question'?'상담 질문':'방문 이유')
      && f.detail.includes('현재 걷기 금지'))).toBe(true);
    expect(()=>finalizeVisit(edited,review)).toThrow();
    Object.assign(edited.actions[0],{status:'held',holdReason:'담당자 지시 대조 전 보류'});
    expect(finalizeVisit(edited,reviewVisit(edited))).toMatchObject({kind:'explanation',selected:[]});
  }
});

test('증상 설명에 등장한 걷기로 전체 운동 금지의 범위를 좁히지 않는다',()=>{
  const squat={cardId:'squat',name:'스쿼트'};
  for (const note of ['걸을 때 통증이 심해 운동 금지','산책을 포함한 운동 금지','천천히 걸어도 통증이 있어 운동 중지']){
    const d=visit();
    d.member.health.value=note;
    expect(restrictionIssue(d.member,squat)?.status,note).toBe('conflict');
    expect(suggestVisitActions(d).some(a=>a.kind==='exercise')).toBe(false);
  }
  expect(restrictionIssue(member('걷기 운동 금지'),squat)).toBeNull();
  expect(restrictionIssue(member('근력 운동 금지'),{cardId:'walk',name:'걷기'})).toBeNull();
});

test('운동 제한 없음으로 기록해도 건강 메모의 스쿼트 불허는 생성·검토·확정에서 대조한다',()=>{
  const base:Member={...member('불편 없음'),goal:'fitness',equipment:['맨몸'],experience:'맨몸 스쿼트 경험',minutes:30,daysPerWeek:2};
  const plan=generatePlan(base,'2026-12-14',1);
  expect(plan.sessions.some(s=>s.exercises.some(ex=>ex.cardId==='squat'))).toBe(true);
  for(const note of ['스쿼트는 허용하지 않음','스쿼트가 허용되지 않습니다','스쿼트 허용 안 됨','스쿼트 허용 안 해요']){
    const changed={...base,health:{...base.health,value:note}};
    const review=reviewPlan(changed,plan);
    expect(review.findings.some(f=>f.blocking && f.detail.includes(note)),note).toBe(true);
    expect(()=>finalizePlan(changed,plan,review,'합성 확인자'),note).toThrow();
    expect(()=>generatePlan(changed,plan.startDate,1),note).toThrow();
    expect(restrictionIssue(member(note+', 걷기는 허용'),{cardId:'walk',name:'걷기'})).toBeNull();
  }
});

test('전체 운동 불허는 상담 운동 후보·대안과 확정을 차단하고 허용 문구와 구별한다',()=>{
  for(const note of ['모든 운동을 허용하지 않음','걸을 때 통증이 있어 운동은 허용 안 됩니다']){
    const d=visit();
    d.member.health.value=note;
    expect(suggestVisitActions(d).some(a=>a.kind==='exercise'),note).toBe(false);
    expect(proposeVisitAlternatives(d,d.actions[0].id,{objective:'time',targetMinutes:4})).toEqual([]);
    expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
  }
  expect(restrictionIssue(member('스쿼트를 허용합니다'),{cardId:'squat',name:'맨몸 스쿼트'})).toBeNull();
});

test('걷기 시간 상한을 넘지 않는 경우와 상한을 초과한 경우를 구별한다',()=>{
  const d=visit();
  d.member.health.value='보행 7분 초과 허용하지 않음';
  expect(finalizeVisit(d,reviewVisit(d)).selected[0].minutes).toBe(7);
  d.member.health.value='보행 6분 초과 허용하지 않음';
  expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
});

test('한 문장에 함께 적힌 운동별 불허와 허용은 원문을 구분해 대조한다',()=>{
  const d=visit();
  for(const denial of ['스쿼트 허용 안 됨','스쿼트는 허용하지 않음']){
    d.member.health.value=denial+' / 걷기 허용';
    const issue=restrictionIssue(d.member,{cardId:'squat',name:'맨몸 스쿼트'});
    expect(issue?.detail).toContain('“'+denial+'”');
    expect(restrictionIssue(d.member,{cardId:'walk',name:'걷기'})).toBeNull();
  }
  d.member.health.value='스쿼트 허용 안 됨 / 걷기 허용';
  expect(finalizeVisit(d,reviewVisit(d)).selected[0].cardId).toBe('walk');
});

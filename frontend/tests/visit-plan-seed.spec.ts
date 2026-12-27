import { expect, test } from '@playwright/test';
import { blankMember, type Fact } from '../src/studio/model';
import { createVisitAction, finalizeVisit, newVisit, reviewVisit, type VisitDraft } from '../src/studio/visitModel';
import { pendingPlanFacts, planSeed } from '../src/studio/visit/planSeed';
import { discussionCandidate } from '../src/studio/visit/suggest';

const date='2026-12-12';
const confirmed=new Date('2026-12-12T03:00:00.000Z');
const fact=(value:string):Fact=>({status:'confirmed',value,source:'합성 면담',confirmedAt:'2026-12-11'});
function visit():VisitDraft{
  return {...newVisit(date),reason:'운동 시작 문의',question:'어디서 시작할까요?',summary:'안내문에만 실릴 설명',
    nextCheck:'여건을 다시 살펴보기',teachBack:'확인한 질문 기회',professional:'합성 상담자',place:'실내',preference:'평지',
    member:{...blankMember(),age:34,minutes:20,experience:'걷기 가능',activity:'산책',equipment:['의자'],
      information:fact('활동과 여건을 직접 확인'),health:fact('현재 불편 없음'),restrictions:{...fact(''),status:'not_applicable'}}};
}
const finish=(d:VisitDraft)=>finalizeVisit(d,reviewVisit(d,confirmed),confirmed);

test('실천판에서 확인한 여건과 출처만 옮기며 합의한 분량·주간 일정·확인을 복제하지 않는다',()=>{
  const d=visit();
  d.preference='걷기 선호';
  d.member.goal='strength';
  d.member.daysPerWeek=3;
  d.member.preferredDaysPerWeek=2;
  d.member.preferredMinutes=10;
  d.member.availableWeekdays=[1,3,5];
  d.member.recentSessions=3;
  d.member.memoContext={experience:{raw:'면담 원문',lines:['개인 메모']}};
  d.actions=[{...discussionCandidate(d,'walk'),status:'selected',when:'오늘 오후',
    amount:'걷기와 멈춰 쉬기를 합쳐 15분',minutes:15,intensity:'대화 가능한 속도',rest:'필요할 때 멈춰 쉬며 전체 15분 이내',
    alternative:'실내 평탄한 복도 사용',fieldCheck:'현장에서 보행과 호흡을 확인하고 본인이 시작 방법을 설명함.'}];
  const f=finish(d);
  expect(f.kind).toBe('practice');
  const seed=planSeed(f,d);
  expect(seed).toEqual({visitId:d.id,finalId:f.id,date,confirmedAt:confirmed.toISOString(),changes:[],holds:[],
    place:d.place,question:d.question,preference:d.preference,body:null,
    member:{...blankMember(),age:34,minutes:20,experience:'걷기 가능',activity:'산책',equipment:['의자'],
      information:{...d.member.information,status:'unknown'},health:{...d.member.health,status:'unknown'},
      restrictions:{...d.member.restrictions,status:'unknown'}}});
  seed.member.health.value='새 기록';
  seed.member.equipment.push('자전거');
  expect(f.draft.member).toEqual(d.member);
});

test('선택한 측정값의 수치와 단위·위치·확인일은 기준판에서만 가져오고 초안 변경을 표시한다',()=>{
  const d=visit();
  d.body={measuredOn:'2026-12-10',device:'합성 결과지',conditions:'합성 조건',confirmedBy:'합성 확인자',
    confirmedAt:'2026-12-11T03:00:00.000Z',source:'pdf',values:[
      {metric:'weight',value:128,unit:'lb',page:1,region:'체중'},
      {metric:'height',value:171,unit:'cm',page:2,region:'키'}]};
  d.selectedMetrics=['weight'];
  const f=finish(d);
  d.body.values[0].value=129;
  d.question='다른 질문';
  d.selectedMetrics=['height'];
  const seed=planSeed(f,d);
  expect(seed.changes).toEqual(expect.arrayContaining(['방문 이유·질문','측정 자료']));
  expect(seed.holds).toEqual([]);
  expect(seed.question).toBe(f.draft.question);
  expect(seed.body).toEqual({...d.body,values:[{metric:'weight',value:128,unit:'lb',page:1,region:'체중'}]});
  seed.body!.values[0].value=134;
  expect(f.body!.values[0].value).toBe(128);
  const tampered=structuredClone(f);
  tampered.body!.values[0].value=200;
  expect(planSeed(tampered,d)).toMatchObject({body:null,holds:[expect.any(String)]});
});

test('출처 없는 활동·경험, 선택하지 않은 측정값과 임시 별칭은 이관하지 않는다',()=>{
  const d=visit();
  d.member.information.source='';
  d.member.age=null;
  d.member.minutes=null;
  d.question='별칭 가상123, 가능한 곳은?';
  d.body={measuredOn:date,device:'합성',conditions:'오전',confirmedBy:'합성',confirmedAt:confirmed.toISOString(),
    source:'manual',values:[{metric:'weight',value:53,unit:'kg',page:null,region:''}]};
  const seed=planSeed(finish(d),d);
  expect(seed).toMatchObject({question:'',body:null,member:{age:null,minutes:null,activity:'',experience:'',equipment:[],information:blankMember().information}});
  expect(JSON.stringify(seed)).not.toContain('가상123');
});

test('건강·제한 원래 날짜와 운동별 제외·상한은 유지하되 과거 수행·승인을 옮기지 않는다',()=>{
  const d=visit();
  d.member.restrictions={...fact('자전거 금지'),status:'unknown'};
  d.member.exerciseChoices=[{cardId:'cycle',kind:'exclude',from:'2026-12-11',to:'2027-01-02'}];
  d.member.trainingProfile={familiarResistanceIds:[],aerobicCardId:'walk',startAerobicMinutes:4,maxAerobicMinutes:12,maxResistanceSets:2};
  const seed=planSeed(finish(d),d);
  expect(seed.holds).toEqual([]);
  expect(seed.member.restrictions).toEqual(d.member.restrictions);
  expect(seed.member.exerciseChoices).toEqual(d.member.exerciseChoices);
  expect(seed.member.trainingProfile).toEqual({familiarResistanceIds:[],aerobicCardId:null,maxAerobicMinutes:12,maxResistanceSets:2});
  seed.member.exerciseChoices![0].kind='prefer';
  expect(d.member.exerciseChoices[0].kind).toBe('exclude');
});

test('같은 상담의 선택판만 사용하고 오래된 확인으로 새 제한·보류·인계를 우회하지 않는다',()=>{
  const d=visit(), f=finish(d);
  expect(planSeed(f,visit())).toMatchObject({member:blankMember(),holds:[expect.any(String)]});
  for(const update of [
    (v:VisitDraft)=>{v.member.restrictions= fact('새로 들은 자전거 금지');},
    (v:VisitDraft)=>{v.member.minutes=8;},
    (v:VisitDraft)=>{v.member.health.status='unknown';},
    (v:VisitDraft)=>{v.handoff.active=true;},
    (v:VisitDraft)=>{v.preference='운동 보류';},
    (v:VisitDraft)=>{v.actions=[{...createVisitAction('exercise'),status:'declined'}];},
  ]){
    const current=structuredClone(d);
    update(current);
    const seed=planSeed(f,current);
    expect(seed.changes.length).toBeGreaterThan(0);
    expect(seed.holds.length).toBeGreaterThan(0);
    expect(JSON.stringify(seed)).not.toContain('새로 들은');
  }
});

test('설명판으로 확정했더라도 보류·거절·상충이 있는 판은 선택해 옮길 수 없다',()=>{
  for(const update of [
    (v:VisitDraft)=>{v.member.health.status='conflict';},
    (v:VisitDraft)=>{v.member.restrictions.value='자전거 금지';},
    (v:VisitDraft)=>{v.preference='운동 보류';},
    (v:VisitDraft)=>{v.question='운동 없이 시작할 수 있나요?';},
    (v:VisitDraft)=>{v.preference='걷기 제외';},
    (v:VisitDraft)=>{v.nextCheck='달리기 금지';},
    (v:VisitDraft)=>{v.member.information={...fact('자전거 금지'),status:'unknown'};},
    (v:VisitDraft)=>{v.member.exerciseChoices=[
      {cardId:'cycle',kind:'prefer',from:'',to:''},{cardId:'cycle',kind:'exclude',from:'',to:''}];},
    (v:VisitDraft)=>{v.actions=[{...createVisitAction('exercise'),title:'걷기',status:'held',holdReason:'추가 확인 필요'}];},
    (v:VisitDraft)=>{v.actions=[{...createVisitAction('exercise'),title:'걷기',status:'declined'}];},
  ]){
    const d=visit();
    update(d);
    const seed=planSeed(finish(d),d);
    expect(seed.changes).toEqual([]);
    expect(seed.holds.length).toBeGreaterThan(0);
    if(d.member.health.status==='conflict')expect(seed.member.health.status).toBe('conflict');
  }
});

test('선택하지 않는 원문·임시 별칭이 제한에 섞인 경우 조용히 제한을 지우거나 원문을 복제하지 않는다',()=>{
  const d=visit();
  d.member.restrictions=fact('별칭 합성별. 자전거 금지');
  d.member.experience='합성별 개인 메모';
  const seed=planSeed(finish(d),d);
  expect(seed.holds.length).toBeGreaterThan(0);
  expect(JSON.stringify(seed)).not.toContain('합성별');
});

test('확정판과 그 뒤 수정한 요점·추가 확인에 적은 제한이 사라지지 않는다',()=>{
  const original=visit();
  const first=finish(original);
  for(const [key,text] of [['nextCheck','걷기 금함'],['summary','무릎이 아파요'],['nextCheck','실신 후 확인'],
    ['publicFacts','의사가 계단 금함'],['teachBack','운동 제한 없음. 달리기는 금지']] as const){
    const current={...original,[key]:text};
    expect(planSeed(first,current).holds.length).toBeGreaterThan(0);
    expect(planSeed(finish(current),current).holds.length).toBeGreaterThan(0);
  }
  const noRestriction={...original,summary:'운동 제한 없음'};
  expect(planSeed(finish(noRestriction),noRestriction).holds).toEqual([]);
});

test('출처에 들어간 내부 정보도 자동으로 옮기지 않는다',()=>{
  for(const key of ['health','information','restrictions'] as const){
    const d=visit();
    d.member[key].source='별칭 합성별 (내부 메모)';
    const seed=planSeed(finish(d),d);
    expect(seed.holds.length).toBeGreaterThan(0);
    expect(JSON.stringify(seed)).not.toContain('합성별');
  }
});

test('상담에서만 기록한 활동별 제한이나 제외를 누락한 채 생성하지 않는다',()=>{
  for(const [key,text] of [['preference','걷기는 빼주세요'],['preference','스쿼트는 못 합니다'],
    ['preference','걷기 최대 5분'],['question','걷기 5분만 가능해요']] as const){
    const d={...visit(),[key]:text};
    expect(planSeed(finish(d),d).holds.length,text).toBeGreaterThan(0);
  }
  const d=visit();
  d.member.health={...fact('무릎 통증'),status:'not_applicable'};
  expect(planSeed(finish(d),d).holds.length).toBeGreaterThan(0);
});

test('선택한 측정값에 식별 정보가 섞인 경우 측정값만 제외한다',()=>{
  const d=visit();
  d.body={measuredOn:date,device:'합성',conditions:'내부 메모 별칭 합성별',confirmedBy:'합성',confirmedAt:confirmed.toISOString(),
    source:'manual',values:[{metric:'weight',value:53,unit:'kg',page:null,region:''}]};
  d.selectedMetrics=['weight'];
  const seed=planSeed(finish(d),d);
  expect(seed).toMatchObject({body:null,bodyNotice:expect.any(String),holds:[]});
  expect(JSON.stringify(seed)).not.toContain('합성별');
});

test('기간 조건에서 직접 정정한 건강 기록도 해당 없음과 내용이 상충하면 거부한다',()=>{
  const member=visit().member;
  member.health={...fact('무릎 통증'),status:'not_applicable'};
  expect(pendingPlanFacts(member)).toContain('해당 없음');
  member.health.value='';
  expect(pendingPlanFacts(member)).toBeUndefined();
});

test('장소와 요금 단어만으로 막지 않되 같이 적힌 실제 불편과 제한은 보호한다',()=>{
  const d=visit();
  d.place='아파트 복도';
  d.nextCheck='비가 올 때는 아파트 실내에서 걷기';
  d.summary='평일 회비는 접수 데스크에서 확인하세요.';
  d.teachBack='주말 요금이 궁금합니다.';
  const f=finish(d);
  expect(planSeed(f,d).holds).toEqual([]);
  for(const text of ['아파트에서 무릎이 아파요','평일 회비는 확인했고 걷기 금함','주말 요금이 궁금합니다. 계단 금지','운동은 2027년 1월까지 금지','런지 금함']){
    expect(planSeed(f,{...d,summary:text}).holds.length).toBeGreaterThan(0);
  }
});

test('회원용 출력에 쓰이는 장비 설정에 개인 기록이 섞이면 자동 복제와 직접 적용을 차단한다',()=>{
  const d=visit();
  d.member.equipment=['밴드'];
  d.member.tools={bandGrade:'약한 저항',bandAnchor:'기둥 1번 · 별칭 합성별'};
  const seed=planSeed(finish(d),d);
  expect(seed.holds.length).toBeGreaterThan(0);
  expect(JSON.stringify(seed)).not.toContain('합성별');
  expect(pendingPlanFacts(d.member)).toContain('장비');
});

import {deskWording} from '../src/studio/visit/guideDraft';
import { expect, test } from '@playwright/test';
import { projectVisit } from '../src/studio/handoutDocument';
import { editVisit, finalizeVisit, newVisit, reviewVisit, suggestVisitActions, visitReviewCurrent, type VisitDraft } from '../src/studio/visitModel';
import { decodeVisit, serializeVisit } from '../src/studio/visitStorage';
import { prepareResume } from '../src/studio/visit/interview/resume';
import { exerciseGate } from '../src/studio/visit/restrictions';
import { reduceInterview, startInterview } from '../src/studio/visit/interview/session';
import { summarizeInterview } from '../src/studio/visit/interview/summary';
import { applyPatch, previewPatch, type PatchSelection } from '../src/studio/visit/interview/patch';

const date='2026-12-12';
const open=(d:VisitDraft,text:string)=>reduceInterview(startInterview(d),{
  type:'submit',turn:{id:1,kind:'opening',asked:null,text},
});

test('이전 불편 없음은 새로 들은 걷기 제한 확인을 대신할 수 없다',()=>{
  const d=ready(newVisit(date));
  const s=open(d,'걷기는 당분간 하지 말라고 들었어요.');
  expect(s.safety).toBe(true);
  expect(()=>previewPatch(d,s,{values:{reason:'운동 시작'},safety:'recorded'})).toThrow('허용 범위');
});
function restore(draft:VisitDraft) {
  return decodeVisit(JSON.parse(serializeVisit({version:1,draft,entries:[],handoffAt:null})),draft.id).draft;
}
// Other preconditions are satisfied so each test isolates the relevant restriction.
function ready(d:VisitDraft) {
  return editVisit(d,v=>{
    const source={source:'합성 확인',confirmedAt:date};
    v.reason='운동 시작';
    v.question='걷기는 어떻게 시작할까요?';
    v.member.age=35;
    v.member.activity='출퇴근 걷기';
    v.member.experience='걷기';
    v.member.information={...source,status:'confirmed',value:'활동과 경험 확인'};
    v.member.health={...source,status:'confirmed',value:'현재 불편 없음'};
    if(!v.member.restrictions.value)
      v.member.restrictions={...source,status:'not_applicable',value:''};
  });
}

test('선택한 내용만 한 판에 적용하고 초안·정정 원문·기본 정보·측정값은 보존한다',()=>{
  const d=newVisit(date);
  d.member.age=35;
  d.member.activity='이전에 입력한 활동';
  d.member.information={status:'confirmed',value:'직접 기록',source:'합성',confirmedAt:date};
  d.body={measuredOn:date,source:'manual',conditions:'합성',device:'합성',confirmedAt:date+'T03:00:00.000Z',
    confirmedBy:'합성',values:[{metric:'weight',value:60,unit:'kg',region:'',page:null}]};
  const prior=open(d,'토요일 오전에 집에서 20분 가능해요.');
  const s=reduceInterview(prior,{type:'submit',turn:{id:2,kind:'correction',asked:null,text:'10분',
    correction:{targetTurnId:1,field:'minutes'}}});
  const snapshot=structuredClone({d,s});
  expect(()=>previewPatch(d,s,{values:{question:s.turns[0].text,minutes:'10'}})).toThrow('정정');
  const selection={values:{place:'집',minutes:'10분'}};
  const patch=previewPatch(d,s,selection);
  expect(patch.changes).toEqual([
    {target:'place',before:'',after:'집',turnIds:[1]},
    {target:'minutes',before:null,after:10,turnIds:[2]},
  ]);
  expect(patch.invalidateInformation).toBe(true);
  selection.values.minutes='20분';
  expect(()=>previewPatch(d,s,selection)).toThrow('정정');
  const review=reviewVisit(d);
  const next=applyPatch(d,s,patch);
  expect({d,s}).toEqual(snapshot);
  expect(next).toEqual({...d,revision:d.revision+1,place:'집',member:{...d.member,minutes:10,
    revision:d.member.revision+1,information:{...d.member.information,status:'unknown'}}});
  expect(visitReviewCurrent(review,next)).toBe(false);
  expect(()=>finalizeVisit(next,review)).toThrow('다시 검토');
  expect(()=>applyPatch(next,s,patch)).toThrow();
});

test('여유 시간이 상충하는 두 답변에서 첫 질문 전체를 회원 안내로 옮기지 않는다',()=>{
  const d=newVisit(date);
  const s=reduceInterview(open(d,'집에서 20분 가능해요.'),{type:'submit',
    turn:{id:2,kind:'answer',asked:'minutes',text:'10분'}});
  expect(()=>previewPatch(d,s,{values:{question:s.turns[0].text}})).toThrow('상충');
  const edited=previewPatch(d,s,{values:{question:'집에서 어떻게 시작할까요?',place:'집'}});
  expect(applyPatch(d,s,edited)).toMatchObject({question:'집에서 어떻게 시작할까요?',place:'집',member:{minutes:null}});
});

test('새 방문자·다른 세션·취소·인계 및 미리보기 이후 변경을 원자적으로 거부한다',()=>{
  const d=newVisit(date);
  const s=open(d,'집에서 10분 가능해요.');
  const patch=previewPatch(d,s,{values:{place:'집',minutes:'10'}});
  for(const changed of [startInterview(d),reduceInterview(s,{type:'cancel'}),reduceInterview(s,{type:'stop'}),
      reduceInterview(s,{type:'handoff'}),{...s,token:{...s.token,epoch:1}}])
    expect(()=>applyPatch(d,changed,patch)).toThrow();
  for(const draft of [newVisit(date),editVisit(d,v=>{v.question='직접 수정';}),{...d,place:'기존 값'},
      {...d,handoff:{active:true,procedure:'',record:''}}])
    expect(()=>applyPatch(draft,s,patch)).toThrow();
  patch.changes[0].after='변조';
  expect(()=>applyPatch(d,s,patch)).toThrow();
  expect(d).toMatchObject({place:'',revision:1,member:{minutes:null}});
});

test('허용한 필드·단위만 처리하고 빈값, 개인정보, 상충과 연결 정보 덮어쓰기를 거부한다',()=>{
  const d=newVisit(date);
  d.member.experienceFromMovements=true;
  d.member.information.status='conflict';
  const s=open(d,'운동을 시작하고 싶어요.');
  for(const values of [{place:' '},{question:'연락처 010-0000-0000'},{question:'남기지 마세요'},{experience:'새 경험'},
      {health:'현재 불편 없음'},{actions:[]},{question:'안내',publicFacts:'내부 기록'},
      ...['0','-1','10초','약 10분','20~30분','1.5','10분씩','241','1e2'].map(minutes=>({minutes}))])
    expect(()=>previewPatch(d,s,{values} as PatchSelection)).toThrow();
  expect(applyPatch(d,s,previewPatch(d,s,{values:{}}))).toBe(d);
  const next=applyPatch(d,s,previewPatch(d,s,{values:{activity:'걷기'}}));
  expect(next.member.information).toEqual(d.member.information);
});

test('운동 보류는 기존 선호와 함께 남고 복원해도 운동 제안이 열리지 않는다',()=>{
  const d=newVisit(date);
  d.preference='야외 선호';
  const s=open(d,'오늘은 운동을 정하지 않을래요.');
  expect(()=>previewPatch(d,s,{values:{}})).toThrow('보류');
  const next=applyPatch(d,s,previewPatch(d,s,{values:{},hold:true}));
  expect(next.preference).toBe('야외 선호\n운동 보류');
  const withSetting=previewPatch(d,s,{values:{preference:'토요일 오전'},hold:true});
  expect(withSetting.changes[0].after).toBe('야외 선호\n토요일 오전\n운동 보류');
  const before=ready(d);
  expect(exerciseGate(before)).toBeNull();
  for(const draft of [ready(next),restore(ready(next))]) {
    expect(exerciseGate(draft)?.detail).toContain('보류');
    expect(suggestVisitActions(draft).some(a=>a.kind==='exercise')).toBe(false);
  }
});

test('건강 단서를 직접 처리하기 전에는 적용할 수 없으며 기존 기록에 메모를 덮어쓰지 않는다',()=>{
  const d=newVisit(date);
  const s=open(d,'예전에 무릎이 아팠어요.');
  expect(()=>previewPatch(d,s,{values:{}})).toThrow('제한');
  expect(()=>previewPatch(d,s,{values:{},safety:'recorded'})).toThrow('직접 기록');
  expect(()=>previewPatch(d,s,{values:{},safety:'pending',restrictionNote:' '})).toThrow();
  const direct=editVisit(d,v=>{v.member.restrictions={status:'conflict',value:'기존 제한',source:'합성',confirmedAt:date};});
  const rebased=reduceInterview(s,{type:'rebase',draft:direct});
  expect(()=>previewPatch(direct,rebased,{values:{},safety:'pending',restrictionNote:'새 메모'})).toThrow('기존');
  expect(applyPatch(direct,rebased,previewPatch(direct,rebased,{values:{},safety:'recorded'}))).toBe(direct);
  expect(applyPatch(d,s,previewPatch(d,s,{values:{},safety:'excluded'}))).toBe(d);
});

test('현재 불편만 직접 기록하고 제한 없음을 유지하면 재대조하고 미확인은 실행을 막는다',()=>{
  const d=ready(newVisit(date));
  d.member.health.value='현재 불편을 호소함';
  // A complete health record and "not applicable" satisfy the general fact checks.
  expect(exerciseGate(d)).toBeNull();
  const s=open(d,'지금도 무릎이 아파요.');
  const selection:PatchSelection={values:{},safety:'recorded'};
  expect(()=>previewPatch(d,s,selection)).toThrow('허용 범위');
  const reviewed=editVisit(d,v=>{v.member.restrictions={status:'unknown',value:'',source:'',confirmedAt:''};});
  const rebased=reduceInterview(s,{type:'rebase',draft:reviewed});
  const next=applyPatch(reviewed,rebased,previewPatch(reviewed,rebased,selection));
  expect(exerciseGate(restore(next))?.detail).toContain('제한');
});

test('미확인 제한은 복원 후에도 실행을 막고, 설명 확정과 전달 문서에서는 내부 발화를 제외한다',()=>{
  const d=newVisit(date);
  const s=open(d,'무릎이 아파요. 걷기는 하지 말라고 들었어요.');
  const selection:PatchSelection={values:{reason:'문의',question:'어디에서 확인할 수 있나요?'},
    safety:'pending',restrictionNote:'허용 범위 확인 전'};
  const next=applyPatch(d,s,previewPatch(d,s,selection));
  expect(next.member.restrictions).toEqual({...d.member.restrictions,value:'허용 범위 확인 전'});
  expect(next.member.health).toEqual(d.member.health);
  for(const draft of [ready(next),restore(ready(next))])
    expect(exerciseGate(draft)?.detail).toContain('제한');
  const completed=editVisit(next,v=>{
    v.summary='확인할 곳을 안내했어요.';
    v.nextCheck='담당자에게 문의하세요.';
    v.teachBack='합성 내부 질문 기회 기록';
    v.professional='합성';
  });
  const final=finalizeVisit(completed,reviewVisit(completed));
  expect(final).toMatchObject({kind:'explanation',selected:[]});
  const saved=serializeVisit({version:1,draft:completed,entries:[{final,receipt:null}],handoffAt:null});
  expect(saved).not.toContain('무릎이 아파요');
  expect(saved).not.toContain(s.next.why);
  const guide=JSON.stringify(projectVisit(final,1));
  expect(guide).toContain('어디에서 확인할 수 있나요?');
  expect(guide).not.toMatch(/허용 범위 확인 전|합성 내부|무릎이 아파요/);
});

test('같은 문의로 정정하면 제안 문구를 최신 답변에만 연결하고 다른 요일로 바꾸면 폐기한다',()=>{
  const draft=newVisit(date);
  const first=open(draft,'주말 요금이 궁금해요');
  const second=reduceInterview(first,{type:'submit',turn:{id:2,kind:'correction',asked:null,
    text:'주말 요금만 궁금해요',correction:{field:'request',targetTurnId:1}}});
  const selection={values:{question:'주말 요금은 어디서 확인하나요?'}};
  expect(previewPatch(draft,second,selection).changes[0].turnIds).toEqual([2]);
  const third=reduceInterview(second,{type:'submit',turn:{id:3,kind:'correction',asked:null,
    text:'평일 요금만 궁금해요',correction:{field:'request',targetTurnId:2}}});
  expect(()=>previewPatch(draft,third,selection)).toThrow('정정');
});

test('재개 후 새로 입력한 제한 출처를 보존하고 이전 제한 없음의 출처만 명시적으로 교체한다',()=>{
  const prior=ready(newVisit(date));
  const {draft}=prepareResume({version:1,draft:prior,entries:[],handoffAt:null});
  const {health,restrictions}=prior.member;
  const session=startInterview(draft,0,'recheck',{health,restrictions});
  const selection={values:{},safety:'pending' as const,restrictionNote:'이번 상담의 제한 확인 필요'};
  expect(previewPatch(draft,session,selection).changes[0].before).toContain(restrictions.source);
  const direct=editVisit(draft,v=>{v.member.restrictions.source='새 확인처';});
  const rebased=reduceInterview(session,{type:'rebase',draft:direct});
  expect(()=>previewPatch(direct,rebased,selection)).toThrow('기존 운동 제한 기록');
  expect(direct.member.restrictions.source).toBe('새 확인처');
  const reopened=startInterview(draft,0,'again',{health,restrictions:draft.member.restrictions});
  expect(()=>previewPatch(draft,reopened,selection)).toThrow('기존 운동 제한 기록');
  expect(()=>previewPatch(draft,session,{values:{question:'허리가 아파요.'},reconfirm:{health:true,restrictions:true}})).toThrow('대조');
});

test('방문 목적과 걷기 선호가 충돌하거나 기간 조건이 섞이면 한 번에 적용할 수 없다',()=>{
  const d=newVisit(date);
  for(const question of ['걷기 비선호','걷기는 별로예요.','걷기는 주말에만 원해요.','운동 시작']){
    let s=reduceInterview(startInterview(d),{type:'submit',turn:{id:1,kind:'opening',asked:'purpose',text:question}});
    for(const [asked,text] of [['place','집에서 20분 가능해요.'],['preference','걷기 선호'],
      ['activity','출퇴근 걷기'],['experience','평지 보행 가능']] as const){
      s=reduceInterview(s,{type:'submit',turn:{id:s.turns.length+1,asked,text,kind:'answer',quick:asked!=='place'}});
    }
    const summary=summarizeInterview(d,s,'',{question,place:'집',minutes:'20분',preference:'걷기 선호',
      activity:'출퇴근 걷기',experience:'평지 보행 가능'},'생활 속 활동 방법');
    if(question==='운동 시작')expect(summary?.next.member.exerciseChoices?.[0].kind).toBe('prefer');
    else expect(summary).toBeUndefined();
    expect(d.member.information.status).toBe('unknown');
  }
});

test('시설 안내는 단일 질문만 다루며 건강·추가 질문이나 기존 기록을 덮지 않는다',()=>{
  const d={...newVisit(date),reason:'시설·이용 문의',question:'평일 회비는 어디서 확인하나요?'};
  expect(deskWording(d)?.nextCheck).toContain('평일 회비를');
  expect(deskWording({...d,question:'요금은 어디서 확인하나요?'})?.nextCheck).toContain('요금을');
  for(const question of ['요금은 어디서 확인하나요? 환불은요?','무릎 통증. '+d.question,'기타 문의는 어디서 확인하나요?'])
    expect(deskWording({...d,question})).toBeUndefined();
  expect(deskWording({...d,nextCheck:'확인처 지정'})).toBeUndefined();
  expect(deskWording({...d,reason:'운동 시작'})).toBeUndefined();
});

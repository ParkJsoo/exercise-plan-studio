import { test, expect } from '@playwright/test';
import { suggestedMinutes } from '../src/studio/visit/interview/extract';
import { nextRequest } from '../src/studio/visit/interview/client';
import { newVisit } from '../src/studio/visitModel';
import { reduceInterview, startInterview } from '../src/studio/visit/interview/session';
import type { InterviewSession, Topic, Turn } from '../src/studio/visit/interview/types';

const initial=()=>startInterview(newVisit('2026-12-01'));
function say(s:InterviewSession,text:string,asked:Topic|null=null,correction?:Turn['correction']){
  return reduceInterview(s,{type:'submit',turn:{id:s.turns.length+1,text,asked,correction,
    kind:correction?'correction':asked?'answer':s.turns.length?'note':'opening'}});
}
const start=()=>say(initial(),'헬스장에 세 번 등록했는데 매번 한 달을 못 넘겼어요. 꾸준히 하고 싶어요.');
const several='야근 때문이에요. 토요일 오전에 집에서 20분 가능해요.';

test('장소와 사용 가능한 장비를 함께 말하면 해당 장비를 또 묻지 않는다',()=>{
  const s=say(initial(),'근력 운동을 시작하고 싶어요.','purpose');
  const both=say(s,'집에서 가능해요. 튼튼한 의자 하나 있어요.','place');
  expect(both.candidates.find(c=>c.field==='equipment')).toMatchObject({quote:'튼튼한 의자 하나 있어요',state:'proposed'});
  expect(both.next).toMatchObject({topic:'minutes'});
  expect(nextRequest(both)?.allowed).toEqual(['minutes','preference']);
  for(const text of ['집에서 가능해요. 의자 하나 있으면 좋겠어요.','집에서 가능해요. 밴드가 있어요?',
    '집에서 가능해요. 덤벨은 없어요.','집에서 가능해요. 의자가 있어요. 가족 얘기예요.'])
    expect(say(s,text,'place').candidates.some(c=>c.field==='equipment'),text).toBe(false);
  const schedule=say(initial(),'아이 낮잠 잘 때 운동하고 싶어요.','purpose');
  expect(schedule.next.kind).toBe('ask');
  expect(nextRequest(schedule)).toBeNull();
});

test('명확한 시간과 대략적인 여유 시간을 구분하며 처음이라는 답을 보존한다',()=>{
  const exact=say(initial(),'몸을 좀 움직이고 싶어요. 수요일 저녁에 학교에서 25분 가능해요. 운동은 처음이에요.','purpose');
  expect(exact.next).toMatchObject({topic:'preference'});
  expect(Object.fromEntries(exact.candidates.map(c=>[c.field,c.quote]))).toMatchObject({
    availability:'수요일 저녁',place:'학교',minutes:'25분',experience:'운동은 처음이에요'});
  const approx=say(initial(),'아침 시간을 활용하고 싶어요. 거실에서 18분 정도 여유가 있어요. 운동은 처음이에요.','purpose');
  expect(approx.next).toMatchObject({topic:'minutes'});
  expect(suggestedMinutes(approx.turns[0])).toBe('18분');
  expect(approx.candidates.some(c=>c.field==='minutes')).toBe(false);
  expect(approx.candidates.find(c=>c.field==='experience')?.quote).toBe('운동은 처음이에요');
  expect(say(approx,'15분','minutes').candidates.find(c=>c.field==='minutes')?.quote).toBe('15분');
});

test('아파트 운동실과 실제 통증을 구분하고 구체적인 조작 질문 뒤에는 경험을 먼저 묻는다',()=>{
  const s=say(initial(),'아파트 운동실에 들어가면 기구가 낯설어요. 어디부터 배울까요?','purpose');
  expect(s.next).toMatchObject({topic:'support'});
  const novice=say(s,'사용법이 궁금해요. 운동은 처음이에요.','support');
  expect(novice.candidates.find(c=>c.field==='experience')?.quote).toBe('운동은 처음이에요');
  expect(novice.next).toMatchObject({topic:'place'});
  const help=say(s,'실내 자전거 안장 높이를 맞추는 게 어려워요.','support');
  expect(help.next).toMatchObject({topic:'experience'});
  expect(nextRequest(help)?.allowed).toEqual(['experience']);
  expect(say(help,'잘 모르겠어요.','experience').next).toMatchObject({topic:'place'});
  expect(say(initial(),'예전에 아파트 운동실에 가봤고 걷다가 어지러워요.','purpose').next.kind).toBe('hold');
  for(const text of ['아파트 101동 502호', '아파트 １０１-５０２', '５０２호에서 운동', '집은 14번지']){
    const address=say(initial(),text+' 기구 사용법이 궁금해요.','purpose');
    expect(address.privateNote,text).toBe(true);
    expect(address.candidates).toEqual([]);
    expect(nextRequest(address)).toBeNull();
  }
  for(const text of ['아파트에서 운동하면 등이 아파요.','발이 아파 트레이닝을 쉬어요.','아파트 운동실에서 어지러워요.']){
    const warning=say(initial(),text,'purpose');
    expect(warning.safety,text).toBe(true);
    expect(nextRequest(warning)).toBeNull();
  }
});

test('반복 중단 뒤 답변에 따라 질문, 확인, 설명으로 분기한다',()=>{
  const s=start();
  expect(s.next).toMatchObject({topic:'barrier'});
  for(const [text,topic] of [['야근이 잦았어요.','availability'],[several,'preference'],
    ['뭘 해야 할지 몰랐어요.','support'],['그때 무릎이 아팠어요.','currentDiscomfort']] as const){
    expect(say(s,text,'barrier').next,text).toMatchObject({topic});
  }
  expect(say(s,'오늘은 요금만 궁금해요.','barrier').next.kind).toBe('review');
  expect(say(s,'지금도 아파요. 걷기 보류','barrier').next.kind).toBe('hold');
  expect(say(s,'운동을 정하지 않을래요.').hold).toBe(true);
  expect(s.turns).toHaveLength(1);
});

test('모름은 후보에서 제외하고 다른 문장의 시간은 가용 시간대로 옮기지 않는다',()=>{
  for(const t of ['barrier','preference','activity','equipment','experience'] as const){
    const s=say(start(),'모르겠어요',t);
    expect(s.skipped[t]).toBe('unknown');
    expect(s.candidates.some(c=>c.field===t)).toBe(false);
  }
  const s=say(initial(),'점심에 15분 걷고 싶어요. 저녁은 집에서 가능해요.');
  expect(s.candidates.find(c=>c.field==='availability')?.quote).toBe('저녁');
  expect(say(say(initial(),'요금 궁금해요? 운동도 할까요?'),'운동 시작','priority').next.kind).toBe('ask');
});

test('복수 요청은 목적을 다시 묻고 대체된 메모와 비운 기본 정보는 현재 조건에서 뺀다',()=>{
  const a=say(initial(),'요금이 궁금해요? 운동은 어떻게 시작하나요?');
  expect(a.next).toMatchObject({topic:'priority'});
  expect(say(a,'운동 시작','priority').purpose).toBe('practice');
  const d=newVisit('2026-12-01');
  d.member.minutes=20;
  const s=say(startInterview(d),'야근이 잦아요','barrier');
  const next=say(s,'기구 사용이 막막해요',null,{targetTurnId:1,field:'whole'});
  expect(next.next).toMatchObject({topic:'support'});
  expect(say(next,'운동 선택','support').next).toMatchObject({topic:'place'});
  d.revision++;
  d.member.minutes=null;
  expect(reduceInterview(next,{type:'rebase',draft:d}).known.minutes).toBeUndefined();
  expect(say(initial(),'오늘은 운동을 정하지 않을래요.')).toMatchObject({hold:true,safety:false});
});

test('다른 문장의 가능 표현·희망 시간이 여유 시간으로 바뀌지 않는다',()=>{
  for(const text of ['점심에 15분 걷고 싶어요. 저녁은 집에서 가능해요.','30분 걸었어요. 토요일 가능','30분 하고 싶어요','모르겠어요']){
    const s=say(start(),text,'minutes');
    expect(s.candidates.some(c=>c.field==='minutes')).toBe(false);
    expect(s.known.minutes).toBeUndefined();
    expect(s.skipped.minutes).toBe(text==='모르겠어요'?'unknown':'deferred');
    expect(reduceInterview(s,{type:'reopen',topic:'minutes'}).skipped.minutes).toBeUndefined();
  }
});
test('인용만 일치하는 무관한 장소·활동과 자발적인 운동 보류를 구분한다',()=>{
  const s=say(start(),'야근이 잦았어요.','barrier');
  const a=reduceInterview(s,{type:'proposal',token:s.token,proposal:{quotes:[
    {field:'place',quote:'야근'},{field:'activity',quote:'야근'}],questionId:'availability',reasonCode:'scheduleBarrier'}});
  expect(a.candidates).toEqual(s.candidates);
  expect(a.next).toMatchObject({topic:'availability',model:true});
  expect(say(start(),'운동 보류')).toMatchObject({safety:false,hold:true});
});
test('한 문장에서 조건 네 가지, 시간만 정정해도 다른 출처 보존',()=>{
  const s=say(start(),several,'barrier');
  for(const quote of ['집','토요일 오전','20분','야근'])expect(s.candidates.map(c=>c.quote)).toContain(quote);
  for(const c of s.candidates) expect(s.turns[c.turnId-1].text.slice(c.start,c.end)).toBe(c.quote);
  const a=say(s,'10분',null,{field:'minutes',targetTurnId:2});
  expect(a.candidates.filter(c=>c.state==='proposed').map(c=>c.quote)).toEqual(expect.arrayContaining(['10분','집','토요일 오전']));
  expect(a.candidates.find(c=>c.quote==='20분')?.state).toBe('superseded');
  expect(say(s,'10분 가능').next.kind).toBe('clarify');
  expect(say(s,'20분이 아니라 10분').next.kind).toBe('clarify');
  expect(say(s,'10분',null,{targetTurnId:9,field:'minutes'}).next.kind).toBe('clarify');
});
test('이미 입력한 정보, 보류·거절·모름은 반복하지 않는다',()=>{
  const draft=newVisit('2026-12-01');
  draft.member.age=35;draft.place='집';draft.member.minutes=20;draft.question='어떤 운동을 시작할까요?';
  const before=structuredClone(draft);
  let s=startInterview(draft);
  for(const disposition of ['refused','unknown','deferred'] as const){
    expect(s.next.kind).toBe('ask');
    if(s.next.kind!=='ask')throw Error();
    expect(['place','minutes','purpose']).not.toContain(s.next.topic);
    s=reduceInterview(s,{type:'skip',topic:s.next.topic,disposition});
  }
  expect(s.next.kind).toBe('review');
  expect(Object.values(s.skipped)).toEqual(['refused','unknown','deferred']);
  expect(draft).toEqual(before);
});
test('다른 질문은 실제 답변이 아니며 반복 없이 정리하고 인계를 우선한다',()=>{
  let s=start();
  for(let i=0;i<12;i++)s=reduceInterview(s,{type:'other'});
  expect(s.next.kind).toBe('review');
  expect(s.askedCount).toBe(0);
  expect(s.turns).toHaveLength(1);
  expect(reduceInterview(s,{type:'handoff'}).next.kind).toBe('handoff');
  expect(reduceInterview(s,{type:'stop'}).stopped).toBe(true);
});
test('같은 제출, 늦은 응답, 없는 인용과 이미 들은 주제를 무시한다',()=>{
  const s=say(start(),several,'barrier');
  const e={type:'proposal' as const,token:s.token,proposal:{quotes:[{field:'activity' as const,quote:'달리기'}],
    questionId:'minutes' as const,reasonCode:'missingSetting' as const}};
  expect(reduceInterview(s,{type:'submit',turn:s.turns[1]})).toBe(s);
  const a=reduceInterview(s,e);
  expect(a.next).toEqual(s.next);
  expect(a.candidates).toEqual(s.candidates);
  for(const stale of [a,reduceInterview(s,{type:'cancel'}),say(s,'지금 아파요'),start()]){
    expect(reduceInterview(stale,e)).toBe(stale);
  }
});
test('불명확한 시간과 타인·비공유·제한 단서는 후보에서 제외한다',()=>{
  for(const text of ['30분 하고 싶어요','토요일 10분 일요일 20분 가능','1시간 20분 가능','12.5분 가능',
      '친구가 20분 가능','20분 가능하지 않아요','보내지 마세요. 20분 가능','10분 이내만 허용','10분은 안 돼요']){
    expect(say(start(),text,'minutes').candidates.filter(c=>c.field==='minutes'),text).toEqual([]);
  }
  const past=say(start(),'그때 무릎이 아팠어요.');
  expect(say(past,'괜찮아요','currentDiscomfort').next.kind).toBe('hold');
  const changed=say(say(past,'걷기 제한'), '오늘은 이용료만 궁금해요');
  expect(changed.safety).toBe(true);
  expect(changed.next.kind).toBe('review');
});

test('반복 중단과 지금의 보류 의사를 구분한다',()=>{
  const s=say(initial(),'꾸준히 운동하고 싶은데 매번 그만둬요.','purpose');
  expect(s.hold).toBe(false);
  expect(s.next).toMatchObject({topic:'barrier'});
  expect(say(s,'오늘은 그만할래요.','barrier').hold).toBe(true);
});

test('답변의 주제가 바뀌면 기존 자리의 답으로 간주하지 않는다',()=>{
  const s=say(say(initial(),'운동 시작','purpose'),'이용 요금만 궁금해요','place');
  expect(s.next.kind).toBe('review');
  expect(s.candidates.filter(c=>c.state==='proposed')).toMatchObject([{field:'request',quote:'이용 요금만 궁금해요'}]);
  const t=say(start(),'걷기를 시작하고 싶어요',null,{targetTurnId:1,field:'request'});
  expect(t.candidates.filter(c=>c.state==='proposed')).toMatchObject([{field:'request',quote:'걷기를 시작하고 싶어요'}]);
  for(const marker of ['김민수님은','성함 김민수','김민수 씨가'])
    expect(say(initial(),marker+' 운동 시작').privateNote).toBe(true);
});

test('시설을 이용할 수 있는 시간과 시설에 대한 문의를 구분한다',()=>{
  const s=say(say(initial(),'운동 시작','purpose'),'헬스장','place');
  const continuation=say(s,'헬스장 이용 시간은 20분 가능해요','minutes');
  expect(continuation.next).toMatchObject({topic:'preference'});
  expect(continuation.candidates.filter(c=>c.state==='proposed').map(c=>c.quote)).toEqual(['운동 시작','헬스장','20분']);
  expect(say(s,'평일 회비 문의','minutes').safety).toBe(false);
  expect(say(s,'평일 회비 문의. 걷기는 일회만 허용','minutes').safety).toBe(true);
  const switched=say(s,'주말 이용 시간만 궁금해요','minutes');
  expect(switched.purpose).toBe('facility');
  const restored=say(switched,'운동 시작',null,{targetTurnId:3,field:'request'});
  expect(restored.purpose).toBe('practice');
  expect(restored.next.kind).toBe('ask');
});

test('짧은 장소와 가능 시간은 두 가지로 대조하되 운동량이나 과거 기록은 포함하지 않는다',()=>{
  for(const topic of ['place','minutes'] as const){
    for(const text of ['집 20분','회사 복도 / 20분','공원에서, 20분']){
      const s=say(say(initial(),'운동 시작','purpose'),text,topic);
      expect(s.candidates.map(c=>c.quote)).toEqual(['운동 시작',text.split(/에서| [2/]/)[0],'20분']);
      expect(s.next).toMatchObject({topic:'preference'});
    }
    for(const text of ['공원에서 20분 걸었어요','집 20분 운동 희망','집 20분 말고 공원 15분','집 250분'])
      expect(say(initial(),text,topic).candidates.some(c=>c.field==='minutes')).toBe(false);
  }
});

test('목표와 가능한 시간을 따로 말하면 시간대와 초보 경험을 원문 그대로 남긴다',()=>{
  const s=say(initial(),'운동을 시작하고 싶어요. 평일 퇴근 후 집에서 20분 가능하고 운동은 처음이에요.','purpose');
  const fields=Object.fromEntries(s.candidates.map(c=>[c.field,c.quote]));
  expect(fields).toMatchObject({availability:'평일 퇴근 후',place:'집',minutes:'20분',experience:'운동은 처음이에요'});
  expect(s.next).toMatchObject({topic:'preference'});
  expect(nextRequest(s)).toBeNull(); // Preserve the existing privacy gate on introductions.
  const preference=say(initial(),'아침에 공원에서 30분 가능해요. 실외 운동을 선호해요.','purpose');
  expect(preference.next).toMatchObject({topic:'activity'});
  expect(preference.candidates.find(c=>c.field==='preference')?.quote).toBe('실외 운동을 선호해요');
});

test('대략적인 여유 시간은 확인 전 분량이 아니며 희망·추정·과거·타인·중단은 제안하지 않는다',()=>{
  for(const text of ['집에서 25분 정도 가능해요.','공원에서 약 25분 가능해요.','25분 가량 가능합니다.']){
    const s=say(initial(),text,'purpose');
    expect(suggestedMinutes(s.turns[0])).toBe('25분');
    expect(s.candidates.find(c=>c.field==='minutes')).toBeUndefined();
  }
  for(const text of ['집에서 25분 정도 걷고 싶어요.','지난주에는 25분 정도 가능했어요.',
      '집에서 10분 또는 25분 정도 가능해요.','아마 25분 정도 가능해요.','친구가 집에서 25분 정도 가능해요.',
      '1시간 25분 정도 가능해요.','25분 정도 가능하지 않아요.','25분 정도 가능해요. 운동 중단 지시를 받았어요.',
      '25분 정도 가능해요. 10분으로 정정할게요.','12.5분 정도 가능해요.','25분 정도 가능해요?']){
    expect(suggestedMinutes(say(initial(),text,'purpose').turns[0]),text).toBeUndefined();
  }
});

test('시간을 모른다는 답으로 운동 기구 사용에 어려움이 있다고 판단하지 않는다',()=>{
  const s=say(say(say(initial(),'운동을 시작하고 싶어요.','purpose'),'헬스장','place'),'모르겠어요','minutes');
  expect(s.next).toMatchObject({topic:'preference'});
  expect(nextRequest(s)?.allowed).not.toContain('support');
  expect(nextRequest(s)?.context.cues).not.toContain('unfamiliar');
  expect(say(initial(),'기구 사용법을 모르겠어요.','purpose').next).toMatchObject({topic:'support'});
});

test('대략적인 시간은 장소보다 먼저 한 번 확인하고 반복·미룸·모름에 매달리지 않는다',()=>{
  const before=say(initial(),'운동은 처음이에요. 25분 정도 가능해요.','purpose');
  expect(before.next).toMatchObject({topic:'minutes'});
  expect(reduceInterview(before,{type:'skip',topic:'minutes',disposition:'deferred'}).next).toMatchObject({topic:'place'});
  const atTime=say(say(initial(),'운동 시작','purpose'),'집','place');
  for(const text of ['25분 정도 가능해요.','25분 정도요']){
    const estimate=say(atTime,text,'minutes');
    expect(estimate.next).toMatchObject({topic:'minutes'});
    expect(nextRequest(estimate)).toBeNull();
    expect(say(estimate,text,'minutes').next).toMatchObject({topic:'preference'});
    expect(say(estimate,'잘 모르겠어요','minutes').next).toMatchObject({topic:'preference'});
    expect(say(estimate,'15분','minutes').candidates.filter(c=>c.field==='minutes')).toMatchObject([{quote:'15분'}]);
  }
});

test('주 단위 합계나 뒤따르는 부정·다른 사람의 경험을 한 회차 여건으로 분리하지 않는다',()=>{
  for(const text of ['운동을 시작하고 싶어요. 집에서 20분 가능해요. 주당 합계입니다.',
    '집에서 20분 가능해요. 그건 지금 얘기가 아닙니다.', '집에서 20분 가능해요. 대략적인 예상입니다.',
    '평일 퇴근 후 집에서 25분 정도 가능하고 운동은 처음이에요. 주간 합계예요.',
    '제 조카 이야기입니다. 운동은 처음이에요.', '제 형 얘기입니다. 걷기를 선호해요.']){
    const s=say(initial(),text,'purpose');
    expect(s.candidates.filter(c=>['experience','preference','minutes'].includes(c.field)),text).toEqual([]);
    expect(suggestedMinutes(s.turns[0])).toBeUndefined();
    if(text.startsWith('제 '))expect(nextRequest(s)).toBeNull();
  }
});

test('다른 질문에 운동 경험이나 선호를 말해도 실제 활동이나 장소로 복제하지 않는다',()=>{
  for(const topic of ['activity','preference','place','availability','barrier','equipment'] as const){
    const s=say(initial(),'운동은 처음이에요.',topic);
    expect(s.candidates).toMatchObject([{field:'experience',quote:'운동은 처음이에요'}]);
    expect(s.skipped[topic]).toBe('deferred');
  }
  expect(say(initial(),'걷기를 선호해요.','experience').candidates).toMatchObject([{field:'preference'}]);
});

test('기존 가능 시간과 다른 추정치를 말하면 기존 수치도 일괄 선택에서 보류한다',()=>{
  const base=say(initial(),'운동을 시작하고 싶어요. 집에서 20분 가능해요.','purpose');
  const changed=say(base,'집에서 10분 정도 가능해요. 걷기를 선호해요.','preference');
  expect(changed.next.kind).toBe('clarify');
  expect(changed.candidates.filter(c=>c.field==='minutes')).toMatchObject([{quote:'20분',state:'conflict'}]);
  expect(nextRequest(changed)).toBeNull();
  expect(say(base,'집에서 20분 정도 가능해요.','preference').clarify).toBe(false);
});

test('일정 상담은 중단 사유와 가능한 때·장소가 모이면 정리하고 원할 때만 이어간다',()=>{
  const barrier=say(start(),'야근이 잦았어요.','barrier');
  const when=say(barrier,'주말 오전','availability');
  expect(when.next).toMatchObject({topic:'place'});
  const enough=say(when,'집','place');
  expect(enough.next).toMatchObject({kind:'review',ready:true});
  expect(nextRequest(enough)).toBeNull();
  expect(reduceInterview(enough,{type:'continue'}).next).toMatchObject({topic:'minutes'});
  expect(say(when,'아직 정하지 못했어요','place').next.kind).toBe('ask');
  expect(say(when,'집에서 20분 정도 가능해요.','place').next).toMatchObject({topic:'minutes'});
  for(const text of ['집에서 10~20분 가능해요.','집에서 20분까지 가능해요.','집에서 30분 내외 가능해요.']){
    expect(say(when,text,'place').next).toMatchObject({topic:'minutes'});
  }
  const denied=say(start(),'야근은 없어요.','barrier');
  expect(denied.candidates.find(c=>c.field==='barrier')?.quote).toBe('야근은 없어요.');
  expect(say(say(denied,'주말 오전','availability'),'집','place').next.kind).toBe('ask');
  expect(say(when,'집에서 하면 무릎이 아파요.','place').next.kind).toBe('hold');
  expect(say(enough,'제 연락처는 비공개예요.').next.kind).toBe('clarify');
});

test('다른 질문으로 넘긴 항목은 면담을 이어갈 때만 다시 묻고 명시적으로 미룬 항목은 유지한다',()=>{
  let s=reduceInterview(say(initial(),'운동 시작','purpose'),{type:'skip',topic:'place',disposition:'deferred'});
  for(let i=0;i<10;i++)s=reduceInterview(s,{type:'other'});
  expect(s.next.kind).toBe('review');
  const resumed=reduceInterview(s,{type:'continue'});
  expect(resumed.next).toMatchObject({topic:'minutes'});
  expect(resumed.skipped.place).toBe('deferred');
});

test('활동과 경험까지 알려진 경우 선택 질문을 줄이고 필요하면 다시 열 수 있다',()=>{
  let s=say(initial(),'운동을 시작하고 싶어요. 집에서 20분 가능하고 운동은 처음이에요.','purpose');
  s=say(s,'출퇴근 걷기','activity');
  expect(s.next).toMatchObject({kind:'review',ready:true});
  expect(reduceInterview(s,{type:'continue'}).next).toMatchObject({topic:'preference'});
});

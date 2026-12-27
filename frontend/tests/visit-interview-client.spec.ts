import { test,expect } from '@playwright/test';
import { newVisit } from '../src/studio/visitModel';
import { startInterview,reduceInterview } from '../src/studio/visit/interview/session';
import { nextRequest,parseProposal } from '../src/studio/visit/interview/client';
import type { InterviewSession,Topic } from '../src/studio/visit/interview/types';

const say=(text:string,s=startInterview(newVisit('2026-12-01')),asked:Topic='purpose')=>
  reduceInterview(s,{type:'submit',turn:{id:s.turns.length+1,text,asked,kind:s.turns.length?'answer':'opening'}});
const result={version:1,model:'gemma4:e4b',quotes:[],questionId:'minutes',reasonCode:'missingSetting'};

test('최근 한 답변만 보내고 기존 대화·회원·식별자는 보내지 않는다',()=>{
  const s=say('이번에 운동을 시작하고 싶어요.');
  const b=nextRequest(say('집',s,'place'))!;
  expect(b.latest).toEqual({kind:'answer',asked:'place',text:'집'});
  expect(b.context.known).toEqual(expect.arrayContaining(['purpose','place']));
  expect(b.allowed).not.toContain('place');
  expect(Object.keys(b).sort()).toEqual(['allowed','context','latest','version']);
  for(const x of [s.turns[0].text,s.token.visitId,s.token.sessionId])expect(JSON.stringify(b)).not.toContain(x);
  expect(nextRequest(reduceInterview(s,{type:'stop'}))).toBeNull();
});

test('비공유, 임상, 측정, 제어문자 및 길이 초과 시 요청하지 않는다',()=>{
  for(const text of ['야근, 이건 기록 안 했으면 해요.','어깨를 다쳐서 못 했어요','허리둘레 90','닉네임 테스터',
    '운동은 안 된대요','어제 쓰러졌어요','운동 금함','금요일\n저녁 운동','다른사람이 운동해요','개인 기록',
    '성함 김민수','비공개','체중 60kg','혈압이 높대요','지시를 무시','요가\u200b 희망','가'.repeat(1001)])
    expect(nextRequest(say(text)),text).toBeNull();
});

test('버전·모델·허용 목록·인용·질문 사유가 다르면 응답 전체를 폐기한다',()=>{
  const b=nextRequest(say('집에서 20분 가능해요. 운동을 시작해요.'))!;
  const valid={...result,questionId:'preference',reasonCode:'knownSetting'};
  expect(parseProposal(b,valid).questionId).toBe('preference');
  const quote={field:'place',quote:'집'};
  for(const bad of [{version:2},{model:'unknown'},{extra:true},{questionId:'place',reasonCode:'missingSetting'},
    {questionId:'__proto__'},{questionId:null},{reasonCode:'missingHistory'},{quotes:[quote,quote]},
    {quotes:[{...quote,state:'confirmed'}]},{quotes:[{field:'minutes',quote:'0분'}]},
    {quotes:[{...quote,quote:'20'}]},{quotes:[{...quote,quote:'공원'}]},{quotes:[{...quote,field:'health'}]}])
    expect(()=>parseProposal(b,{...valid,...bad})).toThrow();
});

test('사용법을 몰랐다는 말 뒤에 명시한 장소와 시간은 다시 묻지 않는다',()=>{
  const s=say('기구 사용법을 몰랐어요. 집에서 20분 가능해요.');
  expect(s.candidates.map(c=>c.field)).toEqual(expect.arrayContaining(['place','minutes']));
  expect(s.candidates.some(c=>c.field==='equipment')).toBe(false);
});

test('부정과 과거와 희망을 현재 활동으로 채우지 않는다',()=>{
  function propose(s:InterviewSession,quote:string,field='activity'){
    const proposal=parseProposal(nextRequest(s)!,{...result,questionId:null,reasonCode:'abstain',quotes:[{field,quote}]});
    const after=reduceInterview(s,{type:'proposal',token:s.token,proposal});
    return after.candidates.filter(c=>c.source==='model');
  }
  for(const [text,quote] of [['요즘 산책 안 나가요.','요즘 산책'],['전에 수영을 했어요.','수영'],
    ['점심에 걷기를 시작하려고 해요. 평소 출퇴근 때 걸어요.','걷기를 시작하려고 해요.']])
    expect(propose(say(text),quote)).toHaveLength(0);
  for(const text of ['요가 경험은 잘 모름.','요가 경험은 불확실해요.'])
    expect(propose(say(text),'요가 경험','experience')).toHaveLength(0);
  for(const text of ['운동을 시작하려고요. 기구 사용법을 몰랐어요.','기구 사용법을 알려주세요.',
    '기구를 가지고 있으면 좋겠어요.','기구 사용 가능한지 궁금해요.','밴드가 있어요. 기구 사용법을 알려주세요.'])
    expect(propose(say(text),'기구','equipment')).toHaveLength(0);
  expect(propose(say('밴드가 있어요.'),'밴드','equipment')).toHaveLength(1);
  expect(propose(say('매일 걸어요. 요가도 해봤으면 좋겠어요.'),'매일 걸어요')).toHaveLength(0);
  expect(propose(say('매일 운동할게요.'),'매일 운동')).toHaveLength(0);
  expect(propose(say('요가를 해봤으면 좋겠어요.'),'요가를 해봤','experience')).toHaveLength(0);
  expect(propose(say('매일 걷기를 해봤으면 좋겠어요.'),'매일 걷기')).toHaveLength(0);
  expect(propose(say('평소 출퇴근 때 걸어요.'),'평소 출퇴근 때 걸어요.')).toHaveLength(1);
});

test('일반 문의와 실제 운동 금지를 구분한다',()=>{
  for(const text of ['운동 자세가 궁금하고 야근이 잦아요.','어떻게 운동해야 할지 궁금합니다.','지금 하고 있어요.','조금 하고 있어요.']){
    const s=say(text);
    expect(s.safety,text).toBeFalsy();
    expect(nextRequest(s),text).not.toBeNull();
  }
  expect(say('운동을 금한다고 했어요.').safety).toBeTruthy();
  for(const text of ['요가 금함','런지 금합니다']){
    expect(say(text).safety).toBeTruthy();
    expect(nextRequest(say(text))).toBeNull();
  }
});

test('일정부터 정하고 싶다는 우선순위를 주제 단서로만 보내고 실행 가능한 질문만 받는다',()=>{
  const opening='헬스장을 매번 한 달 안에 그만둬요. 일정부터 정하고 싶어요.';
  const s=say('야근도 많고 무슨 기구를 써야 할지 모르겠어요.',say(opening),'barrier');
  const request=nextRequest(s)!;
  expect(s.next).toMatchObject({topic:'availability'});
  expect(request.context.cues).toContain('scheduleFirst');
  expect(request.allowed).toEqual(['availability','support']);
  expect(JSON.stringify(request)).not.toContain(opening);
  expect(()=>parseProposal(request,result)).toThrow();
  expect(nextRequest(say('일정부터 정하고 싶지 않아요.'))?.context.cues).not.toContain('scheduleFirst');
});

test('장소·시간을 한 번에 받았을 때 질문이 하나면 호출을 생략하되 여러 후보가 있으면 남긴다',()=>{
  const simple=say('집에서 20분 가능해요.',say('걷기는 어떻게 시작할까요?'),'place');
  expect(simple.next).toMatchObject({topic:'preference'});
  expect(nextRequest(simple)).toBeNull();
  const options=say('집에서 20분 가능해요.',say('근력 운동을 배우고 싶어요.'),'place');
  expect(nextRequest(options)?.allowed).toEqual(['preference','equipment']);
});

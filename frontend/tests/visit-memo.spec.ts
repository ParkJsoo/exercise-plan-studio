import {openMemberSections} from './memberSections';
import {expect,test} from '@playwright/test';
import {combineInterview,reviewPhrases} from '../src/studio/visit/localInterview';
import {interviewCaution,parseTranscript} from '../src/studio/visit/transcript';
import {applyInterview,fieldEligible,holdWording,visitorQuestion} from '../src/studio/visit/memo';
import {serializeVisit,readVisit} from '../src/studio/visitStorage';
import {newVisit,editVisit,createVisitAction} from '../src/studio/visitModel';

const night='46세 야근 비오면 우산 부담 퇴근 버스 놓칠까 걷기 시작 고민. 평소 출근일만 두 정거장 걸음. 작년 주말 탁구. 시청 별관 지하 연결 통로, 야근 후 환복 직후 12분 여유, 버스 전까지만. 걷기 10분 희망. 막차 시간과 통로 개방 여부 확인';
const unavailable='담당자 허용 범위 모름. 구체 운동 보류.';
const base=()=>newVisit('2026-01-01');

test('가능 시간과 희망량이 달라도 질문에 수치를 보태거나 건강과 합의를 대신 확인하지 않는다',()=>{
  const values=parseTranscript(night);
  expect(values).toMatchObject({age:'46',minutes:'12',walkMinutes:'10',when:'야근 후 환복 직후',preference:'버스 전까지만'});
  const question=visitorQuestion(values);
  expect(question).toContain('퇴근 버스를 놓칠까');
  expect(question).not.toMatch(/46|분/);
  const next=applyInterview(base(),{...values,question},'운동 시작');
  expect(next.member.health.status).toBe('unknown');
  expect(next.member.restrictions.status).toBe('unknown');
  expect(next.actions[0]).toMatchObject({status:'candidate',fieldCheck:'',minutes:10});
  expect(next.summary).toBe('');
  expect(next.nextCheck).toBe('막차 시간과 통로 개방 여부를 미리 확인하세요.');
  expect(visitorQuestion({question:'식후 걷기 시작 고민'})).toBe('식후 걷기를 어떻게 시작하면 좋을까요?');
  expect(visitorQuestion({question:'걷기는 5분 이내 가능할까요?'})).toBe('걷기는 5분 이내 가능할까요?');
});

test('정정과 상충 시간은 AI로 복원하지 않고 과거 경험은 현재 활동과 구분한다',()=>{
  for(const suffix of ['정정, 근무 변경으로 시간은 다시 정할게요.', '시간은 미정.', '7분만.','16분 가능.']){
    const {values}=combineInterview(night+'. '+suffix,{minutes:'12분',walkMinutes:'10분',when:'야근 후 환복 직후'});
    expect(values.minutes,suffix).toBeUndefined();
    expect(values.walkMinutes,suffix).toBeUndefined();
    expect(values.when,suffix).toBeUndefined();
  }
  expect(parseTranscript('작년엔 매일 30분 걸었어요. 요즘 매일 수영해요.')).toEqual({
    experience:'작년엔 매일 30분 걸었어요',activity:'요즘 매일 수영해요',
  });
});

test('일괄 응답은 개별 대조가 필요한 원문과 기존 기록에 사용하지 않는다',()=>{
  const a=parseTranscript(night);
  expect(fieldEligible(base(),a,night)).toBe(true);
  for(const suffix of [unavailable,'담당자 걷기 금지','아직 가끔 무릎이 아파요','넘어질까 걱정','5분만','허가 받음','개인정보','오늘만','사번 123']){
    expect(fieldEligible(base(),a,night+'. '+suffix),suffix).toBe(false);
  }
  const prior=base();
  prior.member.health.status='conflict';
  expect(fieldEligible(prior,a,night)).toBe(false);
  expect(holdWording(unavailable+' 정정')).toBeUndefined();
  expect(holdWording('운동 보류? 허용 범위 미확인.')).toBeUndefined();
  expect(holdWording(unavailable+' 지금은 운동 허용 확인 완료.')).toBeUndefined();
  expect(holdWording('걷기를 보류할까요?')).toBeUndefined();
});

test('원문 수정과 AI 중단, 수동 질문 수정 후의 입력을 보존한다',async({page})=>{
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'메모로 상담 시작'}).click();
  const text=page.getByLabel('회원이 한 말',{exact:true});
  await expect(text).toBeFocused();
  await text.fill(night);
  let resume!:()=>void;
  const wait=new Promise<void>(r=>{resume=r;});
  await page.route('**/consultation/excerpts',async route=>{
    await wait;
    await route.fulfill({json:{quotes:{question:'과거 메모'}}});
  });
  await page.getByRole('button',{name:'AI · 원문 인용 · 문헌 근거'}).click();
  await page.getByRole('button',{name:'로컬 AI로 정리'}).click();
  await page.getByRole('button',{name:'정리 중단'}).click();
  resume();
  await text.fill(night+'. 현재 통증 있음.');
  await expect(page.getByRole('button',{name:/운동 제한 모두 없음/})).toHaveCount(0);
  await page.getByLabel('회원용 질문',{exact:true}).fill('비 오는 날 어떻게 시작할까요?');
  await page.getByLabel('정리한 나이',{exact:true}).fill('47');
  await expect(page.getByLabel('회원용 질문',{exact:true})).toHaveValue('비 오는 날 어떻게 시작할까요?');
  await expect(text).toHaveValue(night+'. 현재 통증 있음.');
});

test('보류 의사를 확인해야 운동을 선택하지 않은 설명 초안을 검토할 수 있다',async({page})=>{
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'메모로 상담 시작'}).click();
  await page.getByLabel('회원이 한 말',{exact:true}).fill('평소 산책. 작년 수영. 수술 후 운동을 어떻게 시작할까요? '+unavailable);
  await page.getByRole('dialog').getByRole('button',{name:'운동 시작',exact:true}).click();
  await page.getByRole('button',{name:'운동 보류 · 설명 초안 검토'}).click();
  await expect(page.getByLabel('오늘 상담의 요점')).toHaveValue(/정하지 않았습니다/);
  await expect(page.getByLabel('먼저 확인하거나 다시 상담할 내용')).toHaveValue(/담당자/);
  await expect(page.getByRole('button',{name:'처음 질문을 방문자의 말로 기록'})).toHaveCount(0);
  await page.getByRole('button',{name:'정보·측정',exact:true}).click();
  await page.getByRole('button',{name:'항목별 출처와 상세 기록 열기'}).click();
  await expect(page.getByLabel('확인 상태 · 활동·실천 여건',{exact:true})).toHaveValue('unknown');
  await page.getByRole('button',{name:'검토 준비',exact:true}).click();
  await page.getByRole('button',{name:'현재 상담 내용 검토'}).click();
  await expect(page.getByRole('button',{name:'방문자 안내문 확정'})).toBeDisabled();
});

test('질문에 포함된 신체 증상, 가족의 정보, 회원 식별어를 일반 상담으로 단정하지 않는다',()=>{
  for(const cue of ['가슴이 답답한데','다리가 아픈데','발목이 뻐근한데','엄마의','지난 주에 어지러워서']){
    const text=night.replace('야근',cue);
    const values=combineInterview(text,{age:'46세',question:'걷기 시작 고민'}).values;
    expect(fieldEligible(base(),values,text),cue).toBe(false);
  }
  for(const cue of ['회원코드 A77','회원\n코드 A77','회원 ＩＤ A77','고객 번호 000','비밀','직원아이디 12']){
    const text=night.replace('야근',cue);
    expect(combineInterview(text,{question:'걷기 시작 고민'}).values,cue).toEqual({});
  }
  expect(parseTranscript('지난달 출근길 걸었음')).toEqual({experience:'지난달 출근길 걸었음'});
  expect(parseTranscript('엄마 점심 직후 15분 여유. 걷기 10분 희망.')).toEqual({});
});

test('보류 초안에서 선택으로 전환하면 자동 문구만 지우고 상담자가 고친 내용은 보존한다',()=>{
  const next=applyInterview(base(),parseTranscript(night),'운동 시작');
  Object.assign(next,holdWording(unavailable));
  const select=(v:typeof next)=>{v.actions[0].status='selected';};
  const corrected=editVisit(next,v=>{v.question='다시 시작할까요?';});
  expect(corrected.nextCheck).toBe(next.nextCheck);
  const check=editVisit(next,v=>{v.actions[0].kind='check';select(v);});
  expect(check.nextCheck).toBe(next.nextCheck);
  const resumed=editVisit(next,select);
  expect(resumed.summary).toBe('');
  expect(resumed.nextCheck).toBe('');
  const manual=editVisit({...next,summary:'수동 요점',nextCheck:'수동 확인 사항'},select);
  expect(manual.summary).toBe('수동 요점');
  expect(manual.nextCheck).toBe('수동 확인 사항');
});

test('저장 후에도 이전 분량의 답변은 새 현장 확인을 대신하지 않는다',()=>{
  const next=applyInterview(base(),parseTranscript(night),'운동 시작');
  next.teachBack='10분 걷기로 설명함';
  next.actions[0].fieldCheck='왕복 확인';
  const changed=editVisit(next,v=>{v.actions[0].minutes=7;v.actions[0].fieldCheck='';});
  const raw=serializeVisit({draft:changed,version:1,entries:[],handoffAt:null});
  const restored=readVisit({getItem:()=>raw},changed.id).value.draft;
  expect(restored.previousTeachBack).toBe(next.teachBack);
  expect(restored.fromMemo).toBe(true);
  expect(restored.teachBack).toBe('');
});

test('재활 제한이 있는 회원은 메모 덮어쓰기 없이 항목별 상담으로 전환한다',async({page})=>{
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await page.goto('/?view=tools');
  await button('새 운동계획 만들기').click();
  await openMemberSections(page,'check');
  await button('재활 허용 범위 입력').click();
  await page.getByLabel('프로토콜·수술/상태',{exact:true}).fill('합성 제한표');
  await button('시작으로').click();
  await expect(button('메모로 상담 시작')).toHaveCount(0);
  await button('항목별로 입력').click();
  await expect(page.getByRole('region',{name:'상담 전환 확인'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button('항목별로 입력')).toBeFocused();
  await button('항목별로 입력').click();
  await button('저장하지 않고 상담 시작').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await button('정보·측정').click();
  await page.getByText('불편·건강 상태와 운동 제한',{exact:true}).click();
  await expect(page.getByText(/유지한 재활 정보/)).toContainText('합성 제한표');
});

test('안내 초안을 저장한 뒤 질문이나 실천 합의가 바뀌면 직접 수정한 문장만 보존한다',()=>{
  const d=editVisit(base(),v=>{
    v.fromMemo=true;
    v.question='어떤 활동을 할 수 있나요?';
    v.summary='운동 범위를 확인해야 합니다.';
    v.nextCheck='담당자와 먼저 상의하세요.';
    v.suggestedSummary=true;
    v.suggestedCheck=true;
  });
  const token=serializeVisit({draft:d,entries:[],version:1,handoffAt:null});
  const restored=readVisit({getItem:()=>token},d.id).value.draft;
  const changed=editVisit(restored,v=>{v.question='질문 변경';});
  expect([changed.summary,changed.nextCheck]).toEqual(['','']);
  const edited=editVisit(restored,v=>{v.nextCheck='직접 고친 확인 사항';});
  const agreed=editVisit(edited,v=>{v.actions.push({...createVisitAction('exercise'),status:'selected'});});
  expect(agreed.summary).toBe('');
  expect(agreed.nextCheck).toBe('직접 고친 확인 사항');
  expect(agreed.suggestedSummary).toBeUndefined();
  expect(agreed.suggestedCheck).toBeUndefined();
});

test('전달 문장에 없는 수치와 정정·미확인 표현은 대조용으로만 보여준다',()=>{
  const written={question:'어느 시간이 좋을까요?',summary:'화요일에 시간을 내고 싶으시군요.',check:'시간을 확인하세요.'};
  const memo='화요일 20분, 목요일 10분. 두 번 말고 오늘만. 아직 못 물어봄.';
  expect(reviewPhrases(memo,written)).toEqual(['20분','목요일','10분','두 번','말고','오늘만','아직','못 물어']);
  const revised={...written,summary:'15분이 필요합니다.'};
  expect(reviewPhrases('걷기는 5분 이내, 준비는 5분',revised)).toEqual(['5분 이내','5분']);
  expect(reviewPhrases('5분 이하',{...written,summary:'5분'})).toEqual(['5분 이하']);
  expect(reviewPhrases('5분 이하',{...written,summary:'5 분이하'})).toEqual([]);
  expect(reviewPhrases('여덟 개 중 다섯 개. 당분간 하지 말랬는데 기간은 못 들었음.',written))
    .toEqual(['여덟 개','다섯 개','당분간','지 말랬','못 들었']);
  expect(written.summary).toBe('화요일에 시간을 내고 싶으시군요.');
});

test('전해 들은 제한과 정정 전 기간을 개별 확인으로 돌린다',()=>{
  const written={question:'어떤 방법이 좋을까요?',summary:'수업이 고민이시군요.',check:'기간을 확인하세요.'};
  for(const text of ['뒤로 젖히면 안 된대요.', '들어가면 안 됩니다.', '석 달이라고 했나요? 실제로는 한 달이에요.']){
    expect(interviewCaution(text)).toContain('별도');
  }
  expect(reviewPhrases('석 달이라고 했나요? 실제로는 한 달이에요.',written)).toEqual(['석 달','라고 했나요','한 달']);
  const question='수업을 넉 달 들었다고 했나요?';
  const changed=question+' 등록한 지 넉 달이고 실제 수강은 두 달이에요.';
  const limit='걷기 8분 희망. 걸으면 안 된대요.';
  expect(parseTranscript(changed).question).toBeUndefined();
  expect(combineInterview(changed,{question}).values.question).toBeUndefined();
  expect(parseTranscript(limit).walkMinutes).toBeUndefined();
  expect(combineInterview(limit,{walkMinutes:'8분'}).values.walkMinutes).toBeUndefined();
  expect(reviewPhrases('젖히면 안 된대요.',written)).toEqual(['안 된대']);
});

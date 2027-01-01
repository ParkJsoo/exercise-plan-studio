import {expect,test} from '@playwright/test';
import {combineInterview} from '../src/studio/visit/localInterview';
import {requestHold} from '../src/studio/visit/requestHold';
import {sourcePair,twoQuestions} from '../src/studio/visit/sourcePair';

const questions='접수는 언제 하나요? 연습은 어디서 하나요?';
const note='처음 찾아왔어요. '+questions;
const none='이사하고 길이 멀어졌어요. 어제 두 번 다녀왔어요.';

test('두 요청의 일부 또는 단순 관찰을 인용·기본 정리로 되살리지 않는다',()=>{
  for(const memo of [note,'신청 방법이 궁금하고요. 대기자 명단은 어디서 보는지도요.',
    '운동복 고르는 기준이랑 수건은 어디에 두는지 알려 주세요.','출발 시점과 순서를 알려 주세요.','출발 타이밍이랑 교대 방법도 알려 주세요.',
    '출발 시간은 언제죠? 모둠도 나눠 주시면 좋겠어요.','걷기는 언제 시작하나요? 신청은 어디서 받나요','걷기 시작 고민 / 준비물 문의','운동 시작 고민, 준비물 문의','접수는 언제 하고 연습은 어디서 하나요？',
    '출입구가 어디인지 궁금해요. 수건도 빌릴 수 있나요?',
    '공을 고르는 법도 알고 싶고 순서도 궁금해요.']){
    expect(requestHold(memo),memo).toBe('multiple');
    expect(sourcePair(memo)).toBeUndefined();
    expect(combineInterview(memo,{question:memo.split('. ').at(-1)}).values.question).toBeUndefined();
  }
  for(const memo of [none,'시간이 언제죠? 답 안 주셔도 돼요.','걸으면 땀이 나요.','궁금한 점: 없음.','질문: 미확인.','오후반은 있나요? 이 질문은 철회합니다.', '동생이 “접수는 언제 하나요?” 하고 물었어요.',
    '친구가 어디서 걷는지 궁금하다고 했어요.','운동은 기록만 했어요.','등록할 수 있나요? 이미 해결됐어요.']){
    expect(requestHold(memo),memo).toBe('unclear');
    expect(combineInterview(memo,{question:'운동은 기록만 했어요'}).values.question).toBeUndefined();
  }
  expect(requestHold('이전 방법과 어떻게 다른가요?')).toBeUndefined();
  expect(requestHold('지난번 수업 시간과 몇 분 차이인가요?')).toBeUndefined();
  expect(requestHold('접수는 어디서 받나요')).toBeUndefined();
  expect(requestHold('어느 반이 맞는지 어떻게 확인하죠?')).toBeUndefined();
  expect(requestHold('밤에 갈까요, 낮에 갈까요?')).toBeUndefined();
  const withdrawn='접수는 언제 하나요?\n내부 기록. 방문자가 질문을 철회했습니다.';
  expect(combineInterview(withdrawn,{question:'접수는 언제 하나요?'}).values.question).toBeUndefined();
  expect(twoQuestions(note)).toBe(questions);
  expect(twoQuestions('씨름을 처음 배워요. '+questions)).toBe(questions);
  expect(twoQuestions('김가상 씨와 함께 왔어요. '+questions)).toBeUndefined();
  for(const memo of ['통증이 있어요. '+note,'내부 기록. '+note,note+' 다른 반은 있나요?',
    '신청자 김가상 '+questions,'상담기록 김가상 '+questions,'차트 김가상 '+questions,
    '기록자 김가상 '+questions,'김가상입니다, '+questions,'운동 시작 고민. '+note,
    '입구도 궁금해요. '+note,'언제 모이나요? 먼저 도착했어요. 어디에 줄을 서나요?']){
    expect(twoQuestions(memo),memo).toBeUndefined();
  }
});

for(const width of [1366,820,390]) test('자동 작성은 보류하고 확인한 두 질문만 함께 옮긴다 '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'메모로 상담 시작'}).click();
  await page.getByRole('button',{name:'AI · 원문 인용 · 문헌 근거'}).click();
  const dialog=page.getByRole('dialog');
  const memo=dialog.getByLabel('회원이 한 말',{exact:true});
  const question=dialog.getByLabel('회원용 질문',{exact:true});
  const write=dialog.getByText('AI로 안내문 작성');
  const copy=dialog.getByText('두 질문 함께 옮기기');
  let calls=0;
  await page.route('**/api/v1/consultation/*',r=>{calls++;return r.abort();});
  await memo.fill(none);
  await write.click();
  await expect(dialog.getByRole('status').filter({hasText:'현재 질문'})).toBeVisible();
  await expect(dialog.getByText('회원용 안내문 초안')).toHaveCount(0);
  await expect(question).toHaveValue('');
  await expect(copy).toHaveCount(0);
  await dialog.getByText('운동 시작',{exact:true}).click();
  await expect(dialog.getByRole('button',{name:'입력한 내용으로 계속'})).toBeDisabled();
  await memo.fill(note);
  for(const button of [write,dialog.getByText('AI로 원문 질문 찾기')]){
    await button.click();
    await expect(dialog.getByText(/여러 질문이/)).toBeVisible();
    await expect(question).toHaveValue('');
    await expect(memo).toHaveValue(note);
  }
  expect(calls).toBe(0);
  await copy.click();
  await expect(question).toHaveValue(questions);
  await expect(copy).toHaveCount(0);
  await expect(memo).toHaveJSProperty('readOnly',true);
  await question.fill('등록은 언제 하나요? 연습은 어디서 하나요?');
  await dialog.getByRole('button',{name:'입력한 내용으로 계속'}).click();
  await expect(page.getByLabel('오늘 해결할 질문')).toHaveValue('등록은 언제 하나요? 연습은 어디서 하나요?');
});

test('서버 보류도 연결 실패와 구분하고 직접 편집을 유지한다',async({page})=>{
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'메모로 상담 시작'}).click();
  await page.getByRole('button',{name:'AI · 원문 인용 · 문헌 근거'}).click();
  await page.route('**/consultation/wording',r=>r.fulfill({json:{hold:'unclear',draft:null}}));
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('회원이 한 말',{exact:true}).fill('오늘 수업은 어디서 하나요?');
  await dialog.getByText('AI로 안내문 작성').click();
  await expect(dialog.getByText(/현재 질문을 확인하기/)).toBeVisible();
  await dialog.getByLabel('회원용 질문',{exact:true}).fill('직접 입력한 질문');
  await expect(dialog.getByLabel('회원용 질문',{exact:true})).toHaveValue('직접 입력한 질문');
});

const earlier='동료가 “같이 갈래요?”라고 했는데 전 먼저 가요. ';
const answered='실내화가 필요한가요? 그건 방금 안내를 받았어요. ';
const current='저녁반은  어디서 만나나요?';

test('해결한 질문과 다른 사람의 질문을 현재 질문이나 활동으로 쓰지 않는다',()=>{
  for(const ask of ['수업료도 확인해 줘요.', '대여료도 좀요.']){
    expect(requestHold('동료가 “같이 갈래요?”라고 했는데 저는 '+ask+' '+current)).toBeTruthy();
  }
  for(const before of [earlier,answered,"동생이 '몇 시에 출발해?' 하고 물어봤어요. ",'친구는 “공은 어디다 둬?” 하고 묻던데 저는 줄만 써요. ']){
    const memo=before+current;
    expect(requestHold(memo)).toBeUndefined();
    expect(sourcePair(memo)).toBeUndefined();
    expect(twoQuestions(memo)).toBeUndefined();
    expect(combineInterview(memo,{question:before,activity:before}).values).toEqual({question:current});
    for(const tail of ['실명 김가상은 몇 조인가요?',
    '저는 김가상인데요 어느 조로 가면 되나요?', '김가상입니다 어느 조인가요?','김가상 카톡은 어디서 확인하나요?',
      '운동하면 기운이 나요.','계단을 오르면 열이 나요.','그분도 언제 시작하는지 궁금해요.',
      '또 누가 참여하는지도 물어봅니다.','관람만 했어요.','그건 질문이 없어요.','지금은 몇 시죠? 신청은 어디서 하죠?',
      '출발 시간이 궁금하고 위치도 알려 주세요.','통증이 있어도 되나요?','김가상 씨는 언제 오나요?',
      '어디서 하죠? 그 질문은 거둘게요.','친구가 또 어디서 하냐고 물었어요.']){
      expect(requestHold(before+tail),tail).toBeTruthy();
      expect(combineInterview(before+tail,{question:tail}).values.question).toBeUndefined();
    }
  }
});

for(const width of [1366,820,390]) test('현재 질문만 따로 옮기고 원문 변경과 직접 수정을 보호한다 '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'메모로 상담 시작'}).click();
  await page.getByRole('button',{name:'AI · 원문 인용 · 문헌 근거'}).click();
  const dialog=page.getByRole('dialog');
  const field=(name:string)=>dialog.getByLabel(name,{exact:true});
  const button=(name:string)=>dialog.getByRole('button',{name,exact:true});
  const memo=field('회원이 한 말');
  let calls=0;
  await page.route('**/api/v1/consultation/*',r=>{calls++;return r.abort();});
  await memo.fill(earlier+current);
  await expect(field('회원용 질문')).toHaveValue(current);
  await button('AI로 원문 질문 찾기').click();
  await expect(dialog.locator('mark')).toHaveText(current);
  await expect(dialog.getByText(/Qwen3가 찾은/)).toHaveCount(0);
  await button('선택한 구절로 초안 채우기').click();
  await expect(field('회원의 질문')).toHaveValue(current);
  await expect(field('상담 요점')).toHaveValue('');
  await expect(field('먼저 확인할 내용')).toHaveValue('');
  await memo.fill(earlier+'저는 옆에서 들었어요.');
  await expect(field('회원용 질문')).toHaveValue('');
  await expect(dialog.locator('mark')).toHaveCount(0);
  await memo.fill(answered+'손이 미끄러울 때 쓰는 용품이 궁금해요.');
  await button('AI로 안내문 작성').click();
  await expect(field('회원의 질문')).toHaveValue('손이 미끄러울 때 쓰는 용품이 궁금해요.');
  await expect(field('상담 요점')).toHaveValue('');
  await expect(button('실천 미정 · 설명 안내 검토')).toBeDisabled();
  await field('회원의 질문').fill('직접 수정한 질문');
  await expect(memo).toHaveJSProperty('readOnly',true);
  await expect(field('회원의 질문')).toHaveValue('직접 수정한 질문');
  expect(calls).toBe(0);
});

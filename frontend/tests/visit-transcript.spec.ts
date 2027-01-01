import { expect, test } from '@playwright/test';
import { interviewQuotes, parseTranscript } from '../src/studio/visit/transcript';

test('한 번 기록한 회원 말에서 질문과 여건, 걷고 싶은 시간과 가능한 시간을 분리한다', () => {
  const question = '주말에는 사람이 많아 걱정이에요. 한적할 때 걸을 수 있을까요?';
  const answer = [
    question, '만 52세입니다.', '요즘 매일 계단으로 출근해요.', '예전에는 수영을 배웠어요.',
    '동네 공원에서 20분 가능해요.', '아침 식사 전까지만 가능.', '옷을 갈아입고 바로 8분만 걷고 싶어요.',
    '현재 불편이나 운동 제한은 없어요.',
  ].join(' ');
  expect(parseTranscript(answer)).toEqual({
    question, age: '52', activity: '요즘 매일 계단으로 출근해요', experience: '예전에는 수영을 배웠어요',
    place: '동네 공원', minutes: '20', preference: '아침 식사 전까지만 가능', when: '옷을 갈아입고 바로', walkMinutes: '8',
  });
});

test('줄바꿈과 구두점으로 나눈 메모와 대화가 섞여도 원문을 유지한다', () => {
  expect(parseTranscript('저는 41살이고 평소 주 2회 수영해요, 경험: 배드민턴\n가능 시간: 30분; 퇴근 후 집 근처에서 15분 걸을래요.')).toEqual({
    age: '41', activity: '평소 주 2회 수영해요', experience: '배드민턴', minutes: '30', when: '퇴근 후', place: '집 근처', walkMinutes: '15',
  });
});

test('상충하는 수치나 장소는 선택하지 않고 같은 말은 한 번만 남긴다', () => {
  expect(parseTranscript('41살. 42세. 12분 가능. 15분 가능. 장소: 공원. 장소: 실내. 아침 8분 걸을래요. 저녁 5분 걷고 싶어요.')).toEqual({});
  expect(parseTranscript('질문: 비가 오면요?\n장소: 체육관\n장소: 체육관')).toEqual({question: '비가 오면요?', place: '체육관'});
});

test('건강, 허가, 합의, 범위, 부정, 시각, 과거 활동을 실천 계획으로 만들지 않는다', () => {
  for (const statement of [
    '운동 제한은 없어요. 허가받음. 합의 완료.', '공원에서는 20분 불가능해요.', '집이나 공원에서 10분 가능.',
    '아버지는 60살이에요.', '10~15분 가능해요.', '3.5분 가능해요.', '30분 이상 걷지 말라셨어요.',
    '아침 7시 30분 걸을래요.', '퇴근 후 1시간 10분 걷고 싶어요.', '무릎이 불편해요.', '',
  ]) expect(parseTranscript(statement), statement).toEqual({});
  expect(parseTranscript('예전에 10분 걸어봤어요. 15분 걸어도 될까요?')).toEqual({ experience: '예전에 10분 걸어봤어요', question: '15분 걸어도 될까요?' });
});

test('소개는 안내문 질문에 섞지 않고 뒤늦게 번복한 시간과 장소를 비워 둔다', () => {
  expect(parseTranscript('저는 가상회원이에요. 어디서 걸으면 좋나요?')).toEqual({question: '어디서 걸으면 좋나요?'});
  expect(parseTranscript('퇴근 후 공원에서 10분 걷고 싶어요. 공원은 못 가요. 10분은 무리예요.')).toEqual({});
});

for (const width of [390,820,1366]) test(width+'px 면담 원문과 수정한 후보를 대조하고 별도로 건강과 합의를 확인한다',async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:/항목별로 입력/}).click();
  await page.getByRole('button',{name:/회원의 말로 한 번에 입력/}).click();
  const dialog=page.getByRole('dialog');
  const original=dialog.getByLabel('회원이 한 말');
  await expect(original).toBeFocused();
  await original.fill('걷기 시작해도 될까요? 46살이에요. 평소에 걸어요. 예전에 수영을 했어요. 회사 복도에서 12분 가능해요. 퇴근 직후 10분 걷고 싶어요. 무릎이 불편해요.');
  await dialog.getByText('운동 시작',{exact:true}).click();
  await expect(dialog.getByLabel('정리한 가능 시간 (분)')).toHaveValue('12');
  await expect(dialog.getByLabel('정리한 휴식 포함 총시간 (분)')).toHaveValue('10');
  await dialog.getByLabel('정리한 가능한 장소').fill('별관 복도');
  await expect(original).toHaveAttribute('readonly','');
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
  await dialog.getByRole('button',{name:/활동 여건 확인하고 걷기 후보 추가/}).click();
  await expect(page.locator('.transcript-reference')).toContainText('무릎이 불편해요');
  for(const name of ['현재 불편 없음 확인','운동 제한 없음 확인'])
    await expect(page.getByRole('button',{name,exact:true})).toHaveAttribute('aria-pressed','false');
  await page.getByRole('button',{name:'행동 함께 고르기 →'}).click();
  await expect(page.getByLabel('어디서 할지',{exact:true})).toHaveValue('별관 복도');
  await expect(page.getByLabel('선택 상태',{exact:true})).toHaveValue('candidate');
  await expect(page.getByText('걷기 안내 문구 선택')).toHaveCount(0);
  await page.getByRole('button',{name:'오늘 질문',exact:true}).click();
  await expect(page.getByLabel('오늘 해결할 질문')).toHaveValue('걷기 시작해도 될까요?');
  await expect(page.getByRole('button',{name:/회원의 말로 한 번에 입력/})).toHaveCount(0);
});

test('상담 입력을 취소하면 초안에 반영하지 않는다',async({page})=>{
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:/항목별로 입력/}).click();
  await page.getByRole('button',{name:/회원의 말로 한 번에 입력/}).click();
  await page.getByLabel('회원이 한 말').fill('설명만 들을 수 있을까요?');
  page.once('dialog',d=>d.accept());
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByLabel('오늘 해결할 질문')).toHaveValue('');
});

test('분량 정정, 운동 보류와 일회성 의사를 반복 걷기로 넘기지 않는다',()=>{
  for(const suffix of ['7분만 할게요.', '운동은 보류할게요.', '의사 선생님이 운동을 금지했어요.', '오늘만 하고 싶어요.']){
    expect(parseTranscript('퇴근 후 10분 걷고 싶어요. '+suffix)).toEqual({});
  }
  expect(parseTranscript('오늘 퇴근 후 한 번만 10분 걸을래요.')).toEqual({});
});

test('내부 기록이 질문이나 실천 후보에 들어가지 않는다',()=>{
  expect(parseTranscript('상담자 비공개 메모 피로 걱정. 운동은 어떻게 하나요?')).toEqual({});
  expect(parseTranscript('내부 메모: 퇴근 직후 10분 걸을래요.\n어디서 운동할까요?')).toEqual({question:'어디서 운동할까요?'});
});

test('인용한 숫자는 한 사람의 한 문맥에서만 가능한 시간과 걷기 희망량으로 구분한다', () => {
  const raw={age:'42',minutes:'15',walkMinutes:'10'};
  expect(interviewQuotes('42세. 15분 가능. 10분 걷고 싶어.',raw)).toEqual(raw);
  expect(interviewQuotes('42세. 친구가 32세. 15분 가능.',raw)).toEqual({});
  expect(interviewQuotes('15분 가능. 15분 가능.',raw)).toEqual({});
  expect(interviewQuotes('15분 가능. 20분 가능. 10분 걷고 싶어.',raw)).toEqual({});
  expect(interviewQuotes('15분 가능. 정정 10분.',raw)).toEqual({});
  expect(interviewQuotes('10분 걷고 싶어. 10분은 못 해요.',raw)).toEqual({});
});

test('생략된 시간과 빈 인용은 다른 항목에서 채우지 않는다', () => {
  expect(parseTranscript('질문: 운동은 언제 할까요?')).toEqual({question:'운동은 언제 할까요?'});
  expect(parseTranscript('집에서 15분 가능해요.')).toEqual({place:'집',minutes:'15'});
  for(const raw of [null,[],{}, {minutes:'',walkMinutes:'15분'}, {age:42}])
    expect(interviewQuotes('42세. 15분 가능.',raw)).toEqual({});
});

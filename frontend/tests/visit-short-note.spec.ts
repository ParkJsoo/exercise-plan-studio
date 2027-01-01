import { expect, test } from '@playwright/test';
import { parseTranscript } from '../src/studio/visit/transcript';

test('짧은 메모에서 시간 여유와 희망량, 확인할 사항을 따로 읽는다', () => {
  const notes = ['51세','퇴근 후 산책 가능?', '출근일 두 정거장 걸음', '작년 주말 수영', '구청 지하 통로',
    '15분 가능', '막차 전까지만 가능', '근무 후 환복 직후 걷기 8분 희망', '확인: 막차 시간과 통로 개방 여부'];
  for (const separator of ['/', ' / ', '，', ', ', '\n', ' | ']) {
    expect(parseTranscript(notes.join(separator))).toEqual({
      age: '51', question: notes[1], activity: notes[2], experience: notes[3], place: notes[4],
      minutes: '15', preference: notes[6], when: '근무 후 환복 직후', walkMinutes: '8', check: '막차 시간과 통로 개방 여부',
    });
  }
});

test('다른 순서의 메모와 명시한 시작 시점도 원문대로 제시한다', () => {
  expect(parseTranscript('경험: 자전거, 아침 식후 공원에서 5분 걷기 희망, 확인사항: 개방 시간')).toEqual({
    experience:'자전거', place:'공원', when:'아침 식후', walkMinutes:'5', check:'개방 시간',
  });
  expect(parseTranscript('장소: 강당 / 확인: 날씨 / 재확인: 운영일 / 장소: 운동장')).toEqual({});
});

test('과거 활동과 부정, 제한, 정정, 상충을 현재 걷기 의사로 쓰지 않는다', () => {
  for (const note of ['지난 주말 걷기 10분 희망', '퇴근 후 걷기 10분 희망 안함', '아침 걷기 5~10분 희망',
    '매일 걷기 10분 희망/걷기 금지', '매일 걷기 10분 희망/7분으로 변경', '걷기 10분 희망/걷기 7분 희망',
    '평소 걷기 10분', '10/15분 걷기 희망', '퇴근 후 10/15분 걷기 희망', '운동 제한 있음 / 걷기 10분 희망', '7시 10분 걷기 희망', '가족 퇴근 후 걷기 10분 희망']) {
    expect(parseTranscript(note).walkMinutes,note).toBeUndefined();
    expect(parseTranscript(note).when,note).toBeUndefined();
  }
});

test('상담자 내부 기록과 개인 식별 정보, 의료 지시는 확인 문구로 옮기지 않는다', () => {
  for (const note of ['확인: 담당자 연락처', '확인: 운동 허가 여부', '재확인: 운동 제한 상태',
    '비공개 메모/확인: 약속 시간', '이름: 가상회원/확인: 운동장 운영일', '확인: 합의 완료 여부']) {
    expect(parseTranscript(note),note).toEqual({});
  }
});

test('합의 전에는 안내 후보만 보이며 시간 변경 후 다시 확인한 값으로 요점을 만든다',async({page})=>{
  await page.setViewportSize({width:820,height:1024});
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.goto('/?view=tools');
  await click('항목별로 입력');
  await page.getByRole('button',{name:/회원의 말로 한 번에 입력/}).click();
  await field('회원이 한 말').fill('48세/퇴근 후 걷기 시작?/평소 걸음/작년 탁구/회사 복도/15분 가능/퇴근 직후 걷기 10분 희망/확인: 개방 시간');
  await click('활동 여건 확인하고 걷기 후보 추가');
  const preview=field('걷기 안내 초안');
  await expect(preview).toHaveCount(0);
  await click('현재 불편 없음 확인');
  await expect(preview).toHaveCount(0);
  await click('운동 제한 없음 확인');
  await expect(preview).toContainText('10분');
  await click('이 초안으로 현장 확인');
  const observation=field('현장 수행 확인');
  await expect(observation).toBeFocused();
  await expect(observation).toHaveValue('');
  await expect(field('오늘 상담의 요점')).toHaveValue('');
  await observation.fill('걷기 확인');
  await field('행동에 드는 시간 (분)').fill('7');
  await expect(observation).toHaveValue('');
  await observation.fill('휴식 방법을 시연함');
  await click('합의한 행동으로 선택하고 검토 준비');
  const summary=field('오늘 상담의 요점');
  await expect(summary).toHaveValue(/회사 복도.*7분/);
  await expect(field('먼저 확인하거나 다시 상담할 내용')).toHaveValue(/개방 시간/);
  await expect(field('방문자가 말한 내용·질문 기회 기록')).toHaveValue('');
  await click('행동 선택');
  await field('행동에 드는 시간 (분)').fill('6');
  await expect(summary).toHaveValue('');
  await observation.fill('다시 확인');
  await click('합의한 행동으로 선택하고 검토 준비');
  await expect(summary).toHaveValue(/6분/);
  await summary.fill('상담자가 직접 정리한 문장');
  await click('행동 선택');
  await field('행동에 드는 시간 (분)').fill('5');
  await expect(summary).toHaveValue('상담자가 직접 정리한 문장');
});

test('설명만 선택하면 합의나 현장 관찰 없이 추가 확인 안내 초안을 만든다',async({page})=>{
  await page.goto('/?view=tools');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('항목별로 입력');
  await page.getByRole('button',{name:/회원의 말로 한 번에 입력/}).click();
  await page.getByLabel('회원이 한 말').fill('운동할 공간은 어디가 좋을까요?/확인: 체육관 운영일');
  await page.getByRole('dialog').getByText('생활 속 활동 방법',{exact:true}).click();
  await click('입력한 내용으로 계속');
  await click('설명만 정리하기');
  await expect(page.getByLabel('오늘 상담의 요점')).toHaveValue(/실천을 정하지 않았습니다/);
  await expect(page.getByLabel('먼저 확인하거나 다시 상담할 내용')).toHaveValue(/체육관 운영일/);
});

test('짧은 시간 정정이나 제한이 있으면 기존 걷기 시점과 분량을 제안하지 않는다',()=>{
  for(const end of ['7분만','7분 이내','운동 제한이 있음','골절로 운동 불가','걷기는 불가']){
    const parsed=parseTranscript('퇴근 직후 걷기 10분 희망/'+end);
    expect(parsed.walkMinutes,end).toBeUndefined();
    expect(parsed.when,end).toBeUndefined();
  }
});

test('낯선 라벨과 내부 기록은 안내문에 들어갈 장소나 확인 사항으로 쓰지 않는다',()=>{
  for(const text of ['확인: 환자 암 수술 일정','환자 메모: 우울증 상담센터','장소: 우울증 상담센터','담당자 의견: 회사 복도','확인: 갑상선 수술 날짜']){
    const parsed=parseTranscript(text+'/퇴근 직후 걷기 10분 희망');
    expect(parsed.place,text).toBeUndefined();
    expect(parsed.check,text).toBeUndefined();
  }
});

test('시간 라벨이 붙어도 상충하는 가능 시간을 비운다', () => {
  for (const label of ['시간', '시간은', '시간이', '하루에', '한 번에', '가능 시간']) {
    expect(parseTranscript(label + ': 7분 가능').minutes, label).toBe('7');
    expect(parseTranscript('15분 가능 / ' + label + ': 7분 가능 / 퇴근 직후 걷기 10분 희망').minutes, label).toBeUndefined();
  }
});

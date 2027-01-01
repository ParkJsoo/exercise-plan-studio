import {expect,test} from '@playwright/test';
import {actions,expectRevisedWalk} from './browserTask';

const walk='43세 퇴근 후 걷기 시작 고민. 평소 산책. 작년 수영. 학교 운동장, 15분 가능. 저녁 식후 10분 걷고 싶어요. 운동장 개방 시간 확인.';

test('처음 연 빈 상담에서 바로 복귀하고 확인 전 체성분 입력은 닫기 전에 보호한다',async({page})=>{
  const {button,field,fill}=actions(page);
  const go=async(name:string)=>button(name).click();
  await page.goto('/?view=tools');
  await go('항목별로 입력');
  await go('시작 화면으로');
  await expect(page.getByRole('heading',{name:'작업 선택'})).toBeFocused();
  await go('항목별로 입력');
  await go('정보·측정');
  await page.getByText('선택 측정 자료 대조·입력',{exact:true}).click();
  await fill('기기 표기 (선택)','합성 장비');
  await go('시작 화면으로');
  await expect(page.getByRole('region',{name:'방문자 전환 확인'})).toContainText('체성분 원본과 확인 전 입력은 저장해도 사라집니다.');
  await go('현재 상담 유지');
  await expect(field('기기 표기 (선택)')).toHaveValue('합성 장비');
});

test('운동 보류 이유를 먼저 기록하고 접은 실행 조건은 펼치거나 다시 선택할 때 유지한다',async({page})=>{
  const {button,field,fill}=actions(page);
  const go=async(name:string)=>button(name).click();
  await page.goto('/?view=tools');
  await go('항목별로 입력');
  await go('행동 선택');
  await go('운동 행동 직접 추가');
  await fill('행동 이름','실내 자전거');
  await fill('행동에 드는 시간 (분)','8');
  await go('이 행동 보류');
  await expect(field('선택 상태')).toHaveValue('held');
  await expect(field('행동에 드는 시간 (분)')).toBeHidden();
  await fill('보류 이유와 필요한 확인','장비 사용 전 담당자 확인');
  await go('실행 조건 펼치기');
  await expect(field('행동에 드는 시간 (분)')).toHaveValue('8');
  await go('실행 조건 접기');
  await field('선택 상태').selectOption('candidate');
  await expect(field('행동에 드는 시간 (분)')).toHaveValue('8');
  await field('선택 상태').selectOption('held');
  await expect(field('보류 이유와 필요한 확인')).toHaveValue('장비 사용 전 담당자 확인');
});

for(const limit of [15,20])test(`가능 시간 ${limit}분 안에서 소수로 정한 총시간의 입력 검증과 합의·확정 기준이 일치한다`,async({page})=>{
  const {button,field,fill}=actions(page);
  await page.goto('/?view=tools');
  await button('메모로 상담 시작').click();
  await fill('회원이 한 말',walk.replace('15분 가능',limit+'분 가능'));
  await page.getByRole('button',{name:/운동 제한 모두 없음/}).click();
  const minutes=field('휴식 포함 총시간 (분) · 최대 '+limit+'분');
  const valid=()=>minutes.evaluate((input:HTMLInputElement)=>input.validity.valid);
  for(const value of ['', '-1', '0', String(limit+0.5)]){
    await minutes.fill(value);
    expect(await valid()).toBe(false);
    await expect(page.getByRole('alert')).toContainText('0분보다 길고 '+limit+'분 이내');
    await expect(field('직접 관찰한 내용')).toBeDisabled();
    await expect(field('회원 답변')).toBeDisabled();
  }
  await minutes.fill('0.5');
  expect(await valid()).toBe(true);
  await fill('직접 관찰한 내용','걷다가 쉬는 동작 확인');
  await fill('회원 답변','걷고 쉬는 방법을 다시 설명함');
  await button('회원과 0.5분 걷기 합의 후 검토').click();
  await fill('검토 상담자','합성 상담자');
  await page.getByRole('checkbox',{name:/상담자로서 요점/}).check();
  await button('방문자 안내문 확정').click();
  await expect(field('방문자용 확정 안내문')).toContainText('총 0.5분');
});

for(const [width,height] of [[320,640],[390,844],[820,1024],[1440,900]])test.describe(width+'px',()=>{
  test.use({viewport:{width,height},hasTouch:width<1000});
  test('메모의 대조와 보류 선택지가 보이고 보류 초안에 운동 지시를 넣지 않는다',async({page})=>{
    const {button,field,fill,hit,fits}=actions(page);
    await page.goto('/?view=tools');
    await hit('메모로 상담 시작');
    await fill('회원이 한 말','수술 후 운동을 어떻게 시작할까요? 담당자 허용 범위 모름. 구체 운동 보류.');
    await page.getByRole('dialog').getByRole('button',{name:'운동 시작',exact:true}).click();
    const hold=button('운동 보류 · 설명 초안 검토');
    await expect(hold).toBeInViewport({ratio:0.95});
    if(width<740)await hit('정리한 항목 보기');
    await expect(hold).toBeInViewport({ratio:0.95});
    await expect(field('정리한 휴식 포함 총시간 (분)')).toHaveCount(0);
    await fits();
    await hit('운동 보류 · 설명 초안 검토');
    await expect(field('오늘 상담의 요점')).toHaveValue(/구체적인 실천을 정하지 않았습니다/);
    await expect(field('먼저 확인하거나 다시 상담할 내용')).toHaveValue(/담당자/);
  });

  test('직접 바꾼 걷기 시간은 재확인하고 상담자 작성과 전달 후 초점을 현재 작업에 둔다',async({page})=>{
    await page.clock.setFixedTime(new Date('2026-12-21T02:10:54+09:00'));
    const {button,field,fill,hit,fits}=actions(page);
    await page.goto('/?view=tools');
    await hit('메모로 상담 시작');
    await fill('회원이 한 말',walk);
    const checked=page.getByRole('button',{name:/운동 제한 모두 없음/});
    await expect(checked).toBeInViewport({ratio:0.95});
    await checked.click();
    if(width<740)await hit('시간 조절·현장 기록으로 이동');
    const minutes=field('휴식 포함 총시간 (분) · 최대 15분');
    await expect(minutes).toBeInViewport();
    await fill('직접 관찰한 내용','천천히 걸음');
    await fill('회원 답변','이전 답변');
    await minutes.fill('16');
    await expect(field('직접 관찰한 내용')).toBeDisabled();
    await minutes.fill('9');
    await expect(field('직접 관찰한 내용')).toHaveValue('');
    await expect(field('회원 답변')).toHaveValue('');
    await expect(button('회원과 9분 걷기 합의 후 검토')).toBeDisabled();
    await fill('직접 관찰한 내용','걷다가 쉬는 동작 확인');
    await fill('회원 답변','개방 시간을 확인하겠다고 답함');
    await hit('회원과 9분 걷기 합의 후 검토');
    await expect(field('검토 상담자')).toBeFocused();
    await hit('상담자 입력');
    await expect(field('검토 상담자')).toBeFocused();
    await expect(field('검토 상담자')).toBeInViewport();
    if(width>=1101)await expect(field('방문자용 안내문 미리보기').getByRole('heading',{level:1})).toBeInViewport();
    await fill('검토 상담자','합성 상담자');
    await page.getByRole('checkbox',{name:/상담자로서 요점/}).check();
    await hit('방문자 안내문 확정');
    const guide=field('방문자용 확정 안내문');
    await expectRevisedWalk(guide,10,9);
    if(width>=1101){
      await expect(guide.getByRole('heading',{level:1})).toBeInViewport();
      await expect(button('PDF 파일 받기')).toBeInViewport();
    }
    await expect(guide).not.toContainText(/이전 답변|개방 시간을 확인하겠다고 답함/);
    await hit('전달 기록으로 이동');
    await field('실제 전달 방식').selectOption('screen');
    await fill('전달 확인자','합성 전달자');
    await hit('실제 전달 확인 기록');
    const receipt=page.getByRole('heading',{name:'전달 기록',exact:true});
    await expect(receipt).toBeFocused();
    await expect(receipt).toBeInViewport();
    await expect(page.getByRole('status').filter({hasText:'합성 전달자'})).toBeInViewport();
    await fits();
    await hit('확정본 선택으로 돌아가기');
    await expect(button('안내문 1판 · 전달 확인')).toBeFocused();
    await expect(button('안내문 1판 · 전달 확인')).toBeInViewport();
  });
});

test('항목별로 작성한 안내도 검토를 떠나지 않고 상담자를 입력하고 다시 확인한다',async({page})=>{
  const {field,fill,hit,button}=actions(page);
  await page.goto('/?view=tools');
  await hit('항목별로 입력');
  await fill('오늘 해결할 질문','운영 시간은 어떻게 확인하나요?');
  await hit('운동 시작');
  await hit('설명 안내 바로 작성');
  await fill('오늘 상담의 요점','운영 시간 확인 방법을 안내했습니다.');
  await fill('먼저 확인하거나 다시 상담할 내용','방문 전에 휴관일을 확인하세요.');
  await fill('방문자가 말한 내용·질문 기회 기록','추가 질문 기회 제공');
  await hit('현재 상담 내용 검토');
  await expect(page.getByRole('heading',{name:'안내문 확정 전 검토'})).toBeFocused();
  const ack=page.getByRole('checkbox',{name:/상담자로서 요점/});
  await ack.check();
  await expect(button('방문자 안내문 확정')).toBeDisabled();
  await hit('상담자 입력');
  await expect(field('검토 상담자')).toBeFocused();
  await field('검토 상담자').pressSequentially('QA');
  await expect(field('검토 상담자')).toBeFocused();
  await fill('검토 상담자','합성 상담자');
  await expect(ack).not.toBeChecked();
  await expect(field('방문자용 안내문 미리보기')).toContainText('합성 상담자');
  await ack.check();
  await hit('방문자 안내문 확정');
  await expect(field('방문자용 확정 안내문')).toContainText('방문 전에 휴관일을 확인하세요.');
});

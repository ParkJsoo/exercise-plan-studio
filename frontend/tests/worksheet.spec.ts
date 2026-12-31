import { openSchedule, openAlternatives } from './editorTools';
import { openMemberSections } from './memberSections';
import { expect,test } from '@playwright/test';

for(const width of [390,768,1440]) test(width+'px 회차 목록에서 세트·반복·휴식을 고쳐 다른 보기와 상세 설정에 반영한다', async({page})=>{
  await page.setViewportSize({width,height:880});
  await page.goto('/?studio=1');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('새 운동계획 만들기');
  await page.getByLabel('실제 나이',{exact:true}).fill('40');
  await click('3회');await click('45분');
  await openMemberSections(page,'training');
  await page.getByRole('checkbox',{name:'의자',exact:true}).check();
  if(width<1101)await click('계획 준비');
  await page.getByLabel('계획 시작일',{exact:true}).fill('2026-12-14');
  await click('운동계획 초안 만들기');
  const row=page.locator('.sheet-line').filter({hasText:'의자 앉았다 일어나기'}).first();
  const dose=row.locator('.dose-row');
  const reps=dose.getByLabel(/세트당 반복$/);
  await dose.getByLabel(/세트$/).fill('3');
  await reps.fill('9');
  await dose.getByLabel(/휴식 \(초\)$/).fill('75');
  await row.locator('summary').first().click();
  await expect(dose).toBeHidden();
  for(const [key,value] of [['세트','3'],['세트당 반복','9'],['세트 사이 휴식 (초)','75']])
    await expect(row.getByLabel(key,{exact:true})).toHaveValue(value);
  await row.locator('summary').first().click();
  const jump=page.getByLabel('편집할 회차',{exact:true});
  await expect(page.getByRole('button',{name:'이전 회차'})).toBeDisabled();
  await jump.selectOption('3');
  await expect(page.getByLabel('세션 날짜',{exact:true})).toHaveValue('2026-12-21');
  await click('이전 회차');
  await expect(jump).toHaveValue('2');
  await click('다음 회차');
  await expect(jump).toHaveValue('3');
  await jump.selectOption('0');
  await expect(reps).toHaveValue('9');
  await openSchedule(page);
  await click('일');
  await page.getByLabel('보기 기준일',{exact:true}).fill('2026-12-15');
  await expect(jump).toHaveValue('-1');
  await jump.selectOption('0');
  for(const view of ['일','월','기간','주']){
    await click(view);
    await expect(reps).toHaveValue('9');
  }
  await openSchedule(page);
  await click('일');
  await page.getByLabel('보기 기준일',{exact:true}).fill('2026-12-16');
  await openAlternatives(page);
  await click('세션 대안');
  await click('주');
  await expect(page.getByLabel('세션 날짜',{exact:true})).toHaveValue('2026-12-16');
  await expect(page.locator('.alternative-panel')).toBeVisible();
  await openSchedule(page);
  await click('기간');
  const schedule=page.locator('.schedule-list');
  await schedule.locator('button').last().click();
  const date=page.getByLabel('세션 날짜',{exact:true});
  const chosen=await date.inputValue();
  expect(chosen).not.toBe('2026-12-14');
  for(const view of ['주','월','일','기간']){
    await click(view);
    await expect(date).toHaveValue(chosen);
    await expect.poll(()=>schedule.evaluate(list=>{
      const box=list.getBoundingClientRect(), item=list.querySelector('[aria-pressed=true]')!.getBoundingClientRect();
      return item.left>=box.left-1 && item.right<=box.right+1 && item.top>=box.top-1 && item.bottom<=box.bottom+1;
    })).toBe(true);
  }
  await schedule.locator('button').first().click();
  await expect(reps).toHaveValue('9');
  if(width<1101)await click('검토·확정');
  await click('전체 계획 검토');
  if(width<1101)await click('계획·대안');
  await reps.fill('');
  await expect(reps).toHaveValue('');
  await reps.fill('7');
  if(width<1101)await click('검토·확정');
  await expect(page.locator('.review-status')).toContainText('평가 갱신 필요');
  if(width<1101)await click('계획·대안');
  await row.locator('summary').first().click();
  await row.getByRole('button',{name:'운동 대안 비교',exact:true}).click();
  await expect(page.locator('.alternative-panel')).toBeVisible();
  expect(await page.evaluate(()=>document.body.scrollWidth)).toBeLessThanOrEqual(width);
});

test('걷기 분량을 바꿀 때 휴식과 전환을 포함한 시간 초과를 검토 전에도 확인한다',async({page})=>{
  await page.setViewportSize({width:1280,height:720});
  await page.goto('/?studio=1');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('새 운동계획 만들기');
  await page.getByLabel('실제 나이',{exact:true}).fill('44');
  await click('3회');
  await click('30분');
  await click('운동계획 초안 만들기');
  const duration=page.locator('.round-time');
  const walk=page.getByLabel('5번 걷기 시간 (분)',{exact:true});
  await walk.fill('22');
  await expect(duration).toContainText('34분 54초');
  await expect(duration).toContainText('4분 54초 초과');
  await expect(page.locator('.dose-overrun:visible')).toHaveCount(1);
  await walk.fill('');
  await expect(duration).toContainText('시간 계산 대기');
  await expect(duration).not.toContainText('초과');
  await walk.fill('17.1');
  await expect(duration).toContainText('예상 30분 / 30분');
  await expect(duration).not.toContainText('초과');
});

test('한 회차만 있는 계획도 빈 달에서 원래 회차를 바로 찾는다',async({page})=>{
  await page.setViewportSize({width:1280,height:800});
  await page.goto('/?studio=1');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('새 운동계획 만들기');
  await page.getByLabel('실제 나이',{exact:true}).fill('40');
  await page.getByLabel('주당 가능 횟수',{exact:true}).fill('1');
  await click('30분');
  await page.getByLabel('계획 시작일',{exact:true}).fill('2026-12-14');
  await page.getByLabel('계획 기간 (주)',{exact:true}).fill('1');
  await click('운동계획 초안 만들기');
  await openSchedule(page);
  await click('월');
  await page.getByLabel('보기 기준일',{exact:true}).fill('2027-01-05');
  const jump=page.getByLabel('편집할 회차',{exact:true});
  await expect(jump).toHaveValue('-1');
  await jump.selectOption('0');
  await expect(page.getByLabel('세션 날짜',{exact:true})).toHaveValue('2026-12-14');
});

for (const width of [390,820,1440]) test(width+'px 기간 설정이 닫혀 있어도 검토에서 해당 입력으로 돌아간다',async({page})=>{
  await page.setViewportSize({width,height:900});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.goto('/?studio=1');
  await click('새 운동계획 만들기');
  await page.getByLabel('실제 나이',{exact:true}).fill('40');
  await click('3회');
  await click('45분');
  if(width<=1100)await click('계획 준비');
  await click('운동계획 초안 만들기');
  const summary=page.locator('.period-settings > summary');
  const criteria=page.getByRole('textbox',{name:'진도 변경 조건',exact:true});
  const date=page.getByLabel('다음 확인 시점',{exact:true});
  await expect(summary).toBeVisible();
  await expect(page.locator('.period-settings textarea')).toBeHidden();
  await summary.click();
  const text='2주차 반응 확인\n담당자와 다음 운동량 논의';
  await criteria.fill(text);
  await date.fill('');
  await summary.click();
  await expect(summary).toContainText('다음 확인 시점 미정');
  if(width<=1100)await click('검토·확정');
  await click('전체 계획 검토');
  await page.locator('.review-findings li').filter({hasText:'재확인 시점·진행 조건 필요'})
    .getByRole('button',{name:'계획 항목 확인하기'}).click();
  await expect(page.locator('.period-notes')).toBeFocused();
  await expect(date).toBeInViewport();
  await expect(criteria).toHaveValue(text);
  await date.fill('2027-01-20');
  await summary.click();
  await expect(summary).toContainText('2027-01-20');
});

for (const width of [320,820,1440]) test(width+'px 회차 편집에서 전체 계획을 검토하고 변경한 결과만 확정한다',async({page})=>{
  await page.setViewportSize({width,height:820});
  await page.goto('/?studio=1');
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const click=(name:string)=>button(name).click();
  await click('새 운동계획 만들기');
  await page.getByLabel('실제 나이',{exact:true}).fill('40');
  for(const name of ['3회','45분','산책','운동 처음','헬스장','맨몸','기본 정보와 운동 여건 확인','현재 불편한 증상 없음 확인','운동 제한 없음 확인'])await click(name);
  if(width<=1100)await click('다음 · 계획 기간 설정');
  await click('운동계획 초안 만들기');
  await expect(page.locator('.sheet-line').first()).toBeInViewport();
  await expect(button('운동 일정')).toHaveAttribute('aria-expanded','false');
  await expect(button('세션 대안')).toBeHidden();
  await expect(page.locator('.dose-row button')).toHaveCount(0);
  await expect(button('회원용 계획 확정')).toBeHidden();
  await expect(button('전체 계획 검토')).toHaveCount(1);
  await click('전체 계획 검토');
  const name=page.getByLabel('계획 확인자',{exact:true});
  const ack=page.getByRole('checkbox',{name:/실행량·제한·부하/});
  await name.fill('합성 검토자');
  await ack.check();
  if(width<=1100){
    await click('계획·대안');
    await click('전체 계획 검토');
    await expect(ack).toBeChecked();
    await click('계획·대안');
  }
  await page.getByLabel('5번 걷기 시간 (분)',{exact:true}).fill('18');
  await click('전체 계획 검토');
  await expect(ack).not.toBeChecked();
  await expect(button('회원용 계획 확정')).toBeDisabled();
  await ack.check();
  await click('회원용 계획 확정');
  await expect(page.locator('.member-output')).toContainText('18분');
});

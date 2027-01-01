import {expect,test,type Page} from '@playwright/test';
import {openDraftOptions,openMemberSections} from './memberSections';

const info='기본 정보·환경',health='현재 증상·건강 확인',limit='운동 제한';
const date='2026-12-10';
function record(page:Page,label:string){
  const field=(name:string)=>page.getByLabel(name+' · '+label,{exact:true});
  const group=page.getByRole('group',{name:label,exact:true});
  return {status:field('확인 상태'),value:field('내용'),source:field('출처'),date:field('확인일'),
    choices:group.locator('.record-source button'),
    singles:group.locator('.source-fields button'),
    only:(name:string)=>group.getByRole('button',{name}),
    copy:(from:string)=>group.getByRole('button',{name:new RegExp('^'+from+'에서 가져오기')})};
}
test.beforeEach(async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-19T03:00:00Z'));
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'새 운동계획 만들기',exact:true}).click();
  await openMemberSections(page,'check');
});

for(const width of [390,820,1366])test(width+'px 같은 확인 기록만 골라 복사하고 이후 편집은 분리한다',async({page})=>{
  await page.setViewportSize({width,height:880});
  const a=record(page,info),b=record(page,health),c=record(page,limit);
  for(const [r,v] of [[a,'실내 운동 공간 확인'],[b,'현재 불편 없음']] as const){
    await r.status.selectOption('confirmed');
    await r.value.fill(v);
    await r.source.fill('합성 면담 기록');
  }
  await a.date.fill(date);
  await b.date.fill('2026-12-11');
  await expect(c.choices).toHaveCount(0);
  await c.status.selectOption('not_applicable');
  await expect(c.choices).toHaveCount(2);
  await expect(c.copy(health)).toContainText('합성 면담 기록 · 2026-12-11');
  await expect(c.copy(info)).toContainText('합성 면담 기록 · '+date);
  await c.copy(health).click();
  await expect(c.status).toHaveValue('not_applicable');
  await expect(c.source).toHaveValue('합성 면담 기록');
  await expect(c.date).toHaveValue('2026-12-11');
  await expect(c.choices).toHaveCount(0);
  await expect(page.locator('#intake-check')).toContainText('입력 완료 3 / 3');
  await b.date.fill('2026-12-12');
  await c.source.fill('다시 확인한 제한 기록');
  await expect(c.date).toHaveValue('2026-12-11');
  await expect(b.source).toHaveValue('합성 면담 기록');
  await expect(a.date).toHaveValue(date);
  await expect(b.value).toHaveValue('현재 불편 없음');
  await expect(page.locator('.member-editor')).toHaveAttribute('data-shared-source','false');
});

test('미완성 원본·상충·미확인은 제외하고 부분 입력에는 두 칸 복사를 제안하지 않는다',async({page})=>{
  const a=record(page,info),b=record(page,health);
  await b.status.selectOption('confirmed');
  await b.value.fill('현재 상태 직접 확인');
  await a.status.selectOption('confirmed');
  await a.source.fill('합성 기록');
  await a.date.fill(date);
  await expect(b.singles).toHaveCount(0);
  await expect(b.choices).toHaveCount(0);
  await a.value.fill('실외 걷기 가능');
  await expect(b.choices).toHaveCount(1);
  await a.date.fill('2026-12-20');
  await expect(b.singles).toHaveCount(0);
  await expect(b.choices).toHaveCount(0);
  await a.date.fill(date);
  await a.source.fill('미확인');
  await expect(b.choices).toHaveCount(0);
  await a.source.fill('합성 기록');
  for(const r of [a,b]){
    for(const status of ['conflict','unknown']){
      await r.status.selectOption(status);
      await expect(b.singles).toHaveCount(0);
      await expect(b.choices).toHaveCount(0);
    }
    await r.status.selectOption('confirmed');
    await expect(b.choices).toHaveCount(1);
  }
  await b.date.fill('2026-12-13');
  await expect(b.choices).toHaveCount(0);
  await b.date.fill('');
  await b.source.fill('다른 자료');
  await expect(b.choices).toHaveCount(0);
  await expect(b.value).toHaveValue('현재 상태 직접 확인');
});

test('일치한 두 기록은 한 번만 표시하고 제한 정정 시 기존 확인을 재사용하지 않는다',async({page})=>{
  const a=record(page,info),b=record(page,health),c=record(page,limit);
  await c.status.selectOption('confirmed');
  await c.value.fill('달리기 금지');
  await c.source.fill('합성 확인서');
  await c.date.fill(date);
  await a.status.selectOption('confirmed');
  await a.value.fill('실내 활동');
  await a.copy(limit).click();
  await b.status.selectOption('confirmed');
  await b.value.fill('건강 상태 확인');
  await expect(b.choices).toHaveCount(1);
  await b.choices.click();
  await expect(b.value).toHaveValue('건강 상태 확인');
  page.once('dialog',dialog=>dialog.dismiss());
  await c.status.selectOption('not_applicable');
  await expect(c.status).toHaveValue('confirmed');
  page.once('dialog',dialog=>dialog.accept());
  await c.status.selectOption('not_applicable');
  await expect(c.singles).toHaveCount(0);
  await expect(c.value).toHaveValue('달리기 금지');
  await expect(c.date).toHaveValue('');
  await expect(c.source).toHaveValue('');
  await expect(c.choices).toHaveCount(0);
  await expect(page.locator('#intake-check')).toContainText('입력 완료 2 / 3');
});

test('일부만 입력한 날짜는 빈칸이 아니며 일괄·개별 복사를 모두 멈춘다',async({page,browserName})=>{
  test.skip(browserName!=='chromium','Chrome의 날짜 구간 키 입력을 재현한다.');
  const a=record(page,info),b=record(page,health),c=record(page,limit);
  async function partialDate(){
    await c.date.focus();
    await page.keyboard.type('11');
    await page.keyboard.press('Tab');
    expect(await c.date.evaluate((e:HTMLInputElement)=>e.validity.badInput)).toBe(true);
  }
  await partialDate();
  await page.getByRole('button',{name:/오늘 회원 면담/}).click();
  for(const r of [a,b,c]) await expect(r.source).toHaveValue('');
  await c.date.fill(date);
  await c.date.fill('');
  await a.status.selectOption('confirmed');
  await a.value.fill('실내 활동');
  await a.source.fill('합성 기록');
  await a.date.fill(date);
  await c.status.selectOption('not_applicable');
  await partialDate();
  for(const name of ['확인일만','출처만']){
    await c.only(name).click();
    await expect(c.source).toHaveValue('');
    expect(await c.date.evaluate((e:HTMLInputElement)=>e.validity.badInput)).toBe(true);
  }
  await c.copy(info).click();
  await expect(c.source).toHaveValue('');
  await expect(c.date).toHaveValue('');
  await c.date.fill(date);
  await c.date.fill('');
  await c.copy(info).click();
  await expect(c.source).toHaveValue('합성 기록');
});

for(const width of [390,820,1366])test(width+'px 출처와 날짜를 따로 가져와도 입력한 값과 판단은 독립적이다',async({page})=>{
  await page.setViewportSize({width,height:880});
  const a=record(page,info),b=record(page,health),c=record(page,limit);
  await a.status.selectOption('confirmed');
  await a.value.fill('실내 운동 공간');
  await a.source.fill('합성 면담지');
  await a.date.fill(date);
  await b.status.selectOption('confirmed');
  await b.value.fill('직접 확인한 건강 상태');
  await b.only('출처만 합성 면담지').click();
  await expect(b.date).toBeFocused();
  await expect(b.date).toHaveValue('');
  await expect(b.source).toHaveValue('합성 면담지');
  await expect(b.only('출처만')).toHaveCount(0);
  await expect(page.locator('#intake-check')).toContainText('입력 완료 1 / 3');
  await b.date.fill('2026-12-15');
  await c.status.selectOption('not_applicable');
  await expect(c.only('출처만')).toHaveCount(1);
  await expect(c.only('확인일만')).toHaveCount(2);
  await c.source.fill('별도 확인서');
  await expect(c.only('확인일만 '+date)).toContainText(info);
  await c.only('확인일만 2026-12-15').click();
  await expect(c.source).toHaveValue('별도 확인서');
  await expect(c.date).toHaveValue('2026-12-15');
  await expect(c.status).toHaveValue('not_applicable');
  await expect(c.singles).toHaveCount(0);
  await expect(page.locator('#intake-check')).toContainText('입력 완료 3 / 3');
  await b.date.fill('2026-12-16');
  await expect(c.date).toHaveValue('2026-12-15');
  await b.source.fill('');
  await b.only('출처만 별도 확인서').click();
  await expect(b.date).toHaveValue('2026-12-16');
  await expect(b.status).toHaveValue('confirmed');
  await expect(b.value).toHaveValue('직접 확인한 건강 상태');
  await expect(a.date).toHaveValue(date);
  await expect(a.source).toHaveValue('합성 면담지');
});

test('날짜만 가져온 뒤 직접 출처를 쓰면 이전 평가는 갱신해야 한다',async({page})=>{
  await page.setViewportSize({width:1366,height:900});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const a=record(page,info),b=record(page,health);
  await a.status.selectOption('confirmed');
  await a.value.fill('실내 운동 공간');
  await a.source.fill('합성 기록');
  await a.date.fill(date);
  await b.status.selectOption('confirmed');
  await b.value.fill('건강 직접 확인');
  await openDraftOptions(page);
  await click('회차별 기록 입력');
  await click('전체 계획 검토');
  await page.getByText('회원 정보 확인·수정',{exact:true}).click();
  await b.only('확인일만 '+date).click();
  await expect(b.date).toHaveValue(date);
  await expect(b.source).toBeFocused();
  await expect(b.source).toHaveValue('');
  await expect(page.locator('.review-status')).toContainText('평가 갱신 필요');
  await expect(page.getByRole('button',{name:'회원용 계획 확정'})).toBeHidden();
  await b.source.fill('다른 기록');
  await click('전체 계획 검토');
  await expect(page.locator('.review-status')).not.toContainText('평가 갱신 필요');
  await expect(b.date).toHaveValue(date);
  await expect(b.source).toHaveValue('다른 기록');
});

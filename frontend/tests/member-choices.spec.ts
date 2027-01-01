import {openRecord} from './planTools';
import { openMemberSections } from './memberSections';
import { storageAction } from './vaultTask';
import {checkPrintSource} from './printComparison';
import { test, expect, type Page } from '@playwright/test';

async function panel(page: Page, area: 'setup' | 'work', name: string) {
  await page.getByRole('navigation', { name: area === 'setup' ? '정보 입력 이동' : '작업 패널 이동', exact: true }).getByRole('button', { name, exact: true }).click();
}
async function member(page: Page) {
  await page.goto('/?view=tools');
  await page.getByRole('button', { name: /새 운동계획 만들기/ }).click();
  await page.getByLabel('실제 나이', { exact: true }).fill('41');
  await page.getByLabel('주당 가능 횟수', { exact: true }).fill('3');
  await page.getByLabel('회당 가능 시간 (분)', { exact: true }).fill('40');
  await openMemberSections(page,'training');
  await page.getByLabel('운동 경험·수행 가능한 동작', { exact: true }).fill('합성 동작 직접 확인');
  await page.getByLabel('현재 활동·확인한 기능', { exact: true }).fill('합성 주 2회 걷기');
  await page.getByRole('checkbox', { name: '의자', exact: true }).check();
  await openMemberSections(page,'check');
  for (const name of ['기본 정보·환경', '현재 증상·건강 확인', '운동 제한']) {
    await page.getByLabel(`확인 상태 · ${name}`, { exact: true }).selectOption(name === '기본 정보·환경' ? 'confirmed' : 'not_applicable');
    await page.getByLabel(`출처 · ${name}`, { exact: true }).fill('합성 확인 기록');
    await page.getByLabel(`확인일 · ${name}`, { exact: true }).fill('2026-12-12');
  }
  await page.getByLabel('내용 · 기본 정보·환경', { exact: true }).fill('합성 직접 확인');
  if (await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible()) await panel(page, 'setup', '계획 준비');
  await page.getByLabel('계획 시작일', { exact: true }).fill('2026-12-14');
  await page.getByLabel('계획 기간 (주)', { exact: true }).fill('4');
}

for(const [width,request] of [[390,' 제외'],[768,'는 빼주세요'],[1440,'는 이번 주 안 함']] as const)
test(width+'px 원문에서 제외 기간 확인 후 교체·수정·확정',async({page},info)=>{
  await page.setViewportSize({width,height:940});
  await member(page);
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const b=(name:string)=>page.getByRole('button',{name,exact:true});
  async function move(area:'setup'|'work',name:string){
    if(await page.getByRole('navigation',{name:area==='setup'?'정보 입력 이동':'작업 패널 이동'}).isVisible())await panel(page,area,name);
  }
  const timed=request.includes('이번 주');
  await move('setup','회원 정보');
  await f('우선 목표 / 케이스').selectOption('strength');
  await page.getByRole('checkbox',{name:'체스트 프레스 머신',exact:true}).check();
  await page.locator('.resistance-settings summary').click();
  for(const name of ['벽 밀기','머신 체스트 프레스'])await page.getByRole('checkbox',{name,exact:true}).check();
  await b('머신 체스트 프레스 기록 추가').click();
  for(const [label,value] of Object.entries({'수행일':'2026-12-11','기록 출처':'합성 관찰','실제 세트':'1','실제 반복 (회)':'4','실제 휴식 (초)':'119'}))await f(label).fill(value);
  await f('내용 · 기본 정보·환경').fill('머신 체스트 프레스'+request);
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await move('setup','계획 준비');
  await b('운동계획 초안 만들기').click();
  const question=page.getByRole('group',{name:'메모의 운동 조건 대조'});
  await expect(question).toBeVisible();
  const accept=b('머신 체스트 프레스 제외 · '+(timed?'지정 기간':'기간 전체')+' 적용');
  if(timed){
    await expect(accept).toBeDisabled();
    await b('계획 첫 7일').click();
    await expect(f('적용 종료일')).toHaveValue('2026-12-20');
  }
  await question.screenshot({path:info.outputPath('question.png')});
  await accept.click();
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await move('setup','계획 준비');
  await b('운동계획 초안 만들기').click();
  const basis=page.locator('.plan-basis');
  await basis.locator('summary').click();
  await expect(basis).toContainText('같은 목적 · 벽 밀기');
  await basis.screenshot({path:info.outputPath('basis.png')});
  await basis.locator('summary').click();
  const squat=page.locator('.exercise-card').filter({has:page.getByText('의자 앉았다 일어나기',{exact:true})});
  if(await squat.getAttribute('open')===null)await squat.locator('summary').click();
  await squat.getByRole('button',{name:'운동 대안 비교'}).click();
  await f('바꾸려는 이유').fill('의자 없이 하체 훈련');
  await b('대안 찾기').click();
  await page.locator('.alternative-card').filter({hasText:'맨몸 스쿼트'}).first().getByRole('button',{name:'적용하고 상담 계속'}).click();
  const replacement=page.locator('.exercise-card').filter({has:page.getByText('맨몸 스쿼트',{exact:true})});
  if(await replacement.getAttribute('open')===null)await replacement.locator('summary').click();
  await openRecord(replacement);
  for(const [k,v] of Object.entries({'세트':'1','세트당 반복':'5','세트 사이 휴식 (초)':'83'}))await replacement.getByLabel(k,{exact:true}).fill(v);
  await move('work','검토·확정');
  await b('전체 계획 검토').click();
  await f('계획 확인자').fill('합성 검토자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  if(timed){
    await expect(b('회원용 계획 확정')).toBeDisabled();
    await expect(page.locator('.repeat-review')).toContainText('전체 운동 9번 · 총 36회 반복');
    await page.getByRole('checkbox',{name:/여러 주의 분량/}).check();
  }
  await b('회원용 계획 확정').click();
  const out=page.locator('.member-output');
  await expect(out).toBeVisible();
  await b('전체 계획 보기').click();
  const result=await out.innerText();
  expect((result.match(/머신 체스트 프레스/g)||[])).toHaveLength(timed?9:0);
  expect((result.match(/벽 밀기/g)||[])).toHaveLength(timed?3:12);
  expect(result).toContain('83초');
  expect(result).not.toContain('합성 관찰');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
  const download=page.waitForEvent('download');
  await b('PDF 파일 받기').click();
  const path=info.outputPath('plan.pdf');
  await (await download).saveAs(path);
  await checkPrintSource(page,path);
});

for(const width of [390,768,1440])test(width+'px 단발 수행 범위를 읽고 재검토 및 기록 보관으로 전환',async({page},info)=>{
  await page.setViewportSize({width,height:940});
  await member(page);
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const b=(name:string)=>page.getByRole('button',{name,exact:true});
  async function move(area:'setup'|'work',name:string){
    if(await page.getByRole('navigation',{name:area==='setup'?'정보 입력 이동':'작업 패널 이동'}).isVisible())await panel(page,area,name);
  }
  await move('setup','회원 정보');
  await f('우선 목표 / 케이스').selectOption('strength');
  await page.getByRole('checkbox',{name:'체스트 프레스 머신',exact:true}).check();
  await page.locator('.resistance-settings summary').click();
  for(const name of ['벽 밀기','머신 체스트 프레스'])await page.getByRole('checkbox',{name,exact:true}).check();
  await b('머신 체스트 프레스 기록 추가').click();
  for(const [label,value] of Object.entries({'수행일':'2026-12-11','기록 출처':'합성 관찰','실제 세트':'1','실제 반복 (회)':'4','실제 휴식 (초)':'119'}))await f(label).fill(value);
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await move('setup','계획 준비');
  await b('운동계획 초안 만들기').click();
  const card=page.locator('.exercise-card').filter({has:page.getByText('머신 체스트 프레스',{exact:true})});
  await card.locator('summary').click();
  await card.getByRole('button',{name:/선정과 분량 근거/}).click();
  const basis=card.locator('.dose-compare');
  await expect(basis).toContainText('세트 감소 · 반복 감소 · 휴식 연장');
  await expect(basis).toContainText('세트 간 휴식 없음');
  await basis.screenshot({path:info.outputPath('dose.png')});
  await move('work','검토·확정');
  await b('전체 계획 검토').click();
  await f('계획 확인자').fill('합성 전문가');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  const confirm=b('회원용 계획 확정'), consent=page.getByRole('checkbox',{name:/여러 주의 분량/});
  await expect(confirm).toBeDisabled();
  const repeated=page.locator('.repeat-review');
  await expect(repeated).toContainText('1주차 운동 3번 · 총 12회 반복');
  await expect(repeated).toContainText('전체 운동 12번 · 총 48회 반복');
  await repeated.evaluate(e=>e.scrollIntoView({block:'center'}));
  await repeated.screenshot({path:info.outputPath('repeat.png')});
  await consent.check();await expect(confirm).toBeEnabled();
  await f('계획 확인자').fill('합성 인계자');
  const approval=page.getByRole('checkbox',{name:/실행량·제한·부하/});
  await expect(consent).not.toBeChecked();await expect(approval).not.toBeChecked();
  await expect(confirm).toBeDisabled();
  await approval.check();await expect(confirm).toBeDisabled();
  await consent.check();await expect(confirm).toBeEnabled();
  await b('전체 계획 검토').click();await expect(consent).not.toBeChecked();
  await b('기록 사용과 시작량 수정').click();
  await b('기록만 보관').click();
  await f('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  await move('work','검토·확정');await b('전체 계획 검토').click();
  await expect(repeated).toContainText('처음 참고한 기록');
  await expect(confirm).toBeDisabled();
  await b('계획 조건').click();
  await move('setup','계획 준비');
  await b('운동계획 초안 만들기').click();
  await expect(card).toHaveCount(0);
  await expect(page.locator('.exercise-card').filter({has:page.getByText('벽 밀기',{exact:true})})).toHaveCount(1);
  await storageAction(page,'작업 저장');await page.reload();await storageAction(page,'저장한 운동계획');
  await expect(page.locator('.studio-workspace')).toBeVisible();
  await move('work','검토·확정');await b('전체 계획 검토').click();
  await expect(repeated).toHaveCount(0);
  await f('계획 확인자').fill('합성 전문가');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await confirm.click();
  await expect(page.locator('.member-output')).toContainText('벽 밀기');
  await expect(page.locator('.member-output')).not.toContainText('119초');
});

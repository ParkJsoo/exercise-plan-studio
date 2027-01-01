import { openMemberSections } from './memberSections';
import { expectRevisedWalk } from './browserTask';
import { openStorage, storageAction } from './vaultTask';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { caneDose, poolDose, suspensionDose, impactDose, coneWalk, inputMovement, confirmConditions } from './equipmentTask';
import { checkPrintSource } from './printComparison';
import { expect, test, type Page } from '@playwright/test';
const by = (page:Page,name:string) => page.getByRole('button',{name,exact:true});
const field = (page:Page,name:string) => page.getByLabel(name,{exact:true});
async function pane(page:Page,title:string){ const nav=page.getByRole('navigation',{name:'상담 입력 이동'}); if(await nav.isVisible())await nav.getByRole('button',{name:title,exact:true}).click(); }
async function begin(page:Page){await page.goto('/?view=tools');await page.getByRole('button',{name:/항목별로 입력/}).click();await expect(page.locator('.visit-shell')).toBeVisible();}
async function intro(page:Page){await field(page,'방문 이유').fill('합성 상담: 여건 확인'); await field(page,'오늘 해결할 질문').fill('어떤 점부터 확인하면 될까요?');}
async function notes(page:Page,fact='집에서 시작하기를 선호합니다.'){await pane(page,'검토 준비'); await field(page,'오늘 상담의 요점').fill('무리 없이 시작할 여건부터 함께 확인했습니다.');await field(page,'안내문에 담을 확인 사실·출처 (선택)').fill('오늘 대화에서 확인한 내용: '+fact);await field(page,'먼저 확인하거나 다시 상담할 내용').fill('운동을 시작하기 전 담당자가 허용한 범위를 확인하세요.');await field(page,'방문자가 말한 내용·질문 기회 기록').fill('방문자가 첫 단계와 남은 질문을 자신의 말로 설명했습니다.');await field(page,'확인 상담자').fill('합성 상담자');}
async function finish(page:Page){await by(page,'현재 상담 내용 검토').click();await expect(page.getByLabel('방문자용 안내문 미리보기')).toContainText('미확정 초안');await page.getByRole('checkbox',{name:/상담자로서 요점/}).check();await by(page,'방문자 안내문 확정').click();await expect(page.getByLabel('방문자용 확정 안내문',{exact:true})).toBeVisible();}

test('한국시간 미래 상담일의 확정과 다운로드가 막히고 실제 상담일로 정정하면 PDF를 받을 수 있다', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-12T14:30:00Z'));
  await begin(page);
  await intro(page);
  await page.locator('.visit-date summary').click();
  await field(page, '상담일').fill('2026-12-13');
  await notes(page);
  await by(page, '현재 상담 내용 검토').click();
  await expect(page.getByText('확정 전 해결 · 상담일이 미래입니다', { exact: true })).toBeVisible();
  await page.getByRole('checkbox', { name: /상담자로서 요점/ }).check();
  await expect(by(page, '방문자 안내문 확정')).toBeDisabled();
  await expect(by(page, 'PDF 파일 받기')).toHaveCount(0);
  await by(page, '상담 내용 수정').click();
  await pane(page, '오늘 질문');
  await field(page, '상담일').fill('2026-12-12');
  await pane(page, '검토 준비');
  await finish(page);
  const [file] = await Promise.all([page.waitForEvent('download'), by(page, 'PDF 파일 받기').click()]);
  expect(file.suggestedFilename()).toBe('상담안내문_2026-12-12_1판.pdf');
  expect(await file.failure()).toBeNull();
});

test('상담 운동 카드가 요구하는 머신 기종을 실천 여건에서 지정할 수 있다', async ({ page }) => {
  await begin(page);
  await pane(page, '정보·측정');
  await page.getByText('활동·경험·실천 여건', { exact: true }).click();
  await page.locator('.visit-equipment > summary').click();
  await page.getByRole('checkbox', { name: '체스트 프레스 머신', exact: true }).check();
  await pane(page, '행동 선택');
  await by(page, '운동 행동 직접 추가').click();
  await field(page, '비교할 운동 카드').selectOption('machine-chest-press');
  await expect(field(page, '필요 장비')).toHaveValue('체스트 프레스 머신');
  await expect(field(page, '선택 상태')).toHaveValue('candidate');
});

for(const width of [390,768,1360])test(`${width}px 상담: 행동 일부 선택·보류→안내문→전달 확인`,async({page})=>{
  await page.setViewportSize({width,height:900});await begin(page);await intro(page);await pane(page,'행동 선택');await by(page,'현재 정보로 후보 제안').click();
  const check=page.getByRole('article',{name:'행동 1 편집'});await check.getByLabel('선택 상태').selectOption('selected');
  await by(page,'운동 행동 직접 추가').click();const held=page.getByRole('article',{name:'행동 2 편집'});await held.getByLabel('행동 이름').fill('추가 동작');await held.getByLabel('선택 상태').selectOption('held');await held.getByLabel('보류 이유와 필요한 확인').fill('현장 수행을 확인하지 못해 보류합니다.');
  await notes(page);await finish(page); const guide=page.locator('.visit-guide');await expect(guide).toContainText('함께 정한 실천 안내');await expect(guide.locator('.guide-action')).toHaveCount(1);await expect(guide.locator('.guide-action')).not.toContainText('추가 동작');await expect(guide).toContainText('실행 보류 · 추가 동작');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  if(width===390 || width===768){
    const [file]=await Promise.all([page.waitForEvent('download'),by(page,'PDF 파일 받기').click()]);
    expect(await file.failure()).toBeNull();await expect(by(page,'안내문 1판 · 미전달')).toBeVisible();
  }
  await page.evaluate(()=>{
    document.addEventListener('load',event=>{
      const frame=event.target;
      if(frame instanceof HTMLIFrameElement && frame.contentWindow && frame.title==='확정본 PDF 인쇄') {
        frame.contentWindow.print=()=>{ document.documentElement.dataset.printed=frame.src; };
      }
    },true);
  });
  await by(page,'인쇄').click();
  await expect(page.locator('html')).toHaveAttribute('data-printed',/^blob:/);
  await expect(by(page,'안내문 1판 · 미전달')).toBeVisible();
  await by(page,'현재 상담 초안 수정').click();
  await expect(page.locator('iframe[title="확정본 PDF 인쇄"]')).toHaveCount(0);
  expect(await page.evaluate(()=>fetch(document.documentElement.dataset.printed!).then(()=>true,()=>false))).toBe(false);
  await by(page,'안내문 1판 · 미전달').click();
  await field(page,'실제 전달 방식').selectOption('screen');await field(page,'전달 확인자').fill('합성 상담자');await by(page,'실제 전달 확인 기록').click();await expect(by(page,'안내문 1판 · 전달 확인')).toBeVisible();
});

test('0개 설명 안내, 이전 판 유지·명시 보관·다음 방문자 격리·복원',async({page})=>{
  await begin(page);await intro(page);await notes(page);await finish(page);const text=await page.locator('.visit-guide').innerText();expect(text).toContain('설명·추가 확인 안내');
  await by(page,'현재 상담 초안 수정').click();await field(page,'오늘 상담의 요점').fill('추가로 확인한 두 번째 요점');await finish(page);await expect(by(page,'안내문 2판 · 미전달')).toHaveAttribute('aria-pressed','true');
  await field(page,'실제 전달 방식').selectOption('screen');
  await field(page,'전달 확인자').fill('합성 상담자');
  await by(page,'안내문 2판 · 미전달').click();
  await expect(field(page,'실제 전달 방식')).toHaveValue('screen');
  await expect(field(page,'전달 확인자')).toHaveValue('합성 상담자');
  await by(page,'안내문 1판 · 미전달').click();
  await expect(field(page,'실제 전달 방식')).toHaveValue('');
  await expect(field(page,'전달 확인자')).toHaveValue('');
  await expect(by(page,'안내문 1판 · 미전달')).toHaveAttribute('aria-pressed','true');
  await expect(by(page,'안내문 2판 · 미전달')).toHaveAttribute('aria-pressed','false');
  expect(await page.locator('.visit-guide').innerText()).toBe(text);await storageAction(page,'이 상담 저장');
  await by(page,'다음 방문자 시작').click();await expect(page.getByLabel('방문자 전환 확인')).toContainText('미전달 확정본 2개');await by(page,'빈 상담 시작').click();await expect(field(page,'방문 이유')).toHaveValue('');await expect(page.locator('.visit-guide')).toHaveCount(0);
  await openStorage(page);
  await by(page,'보관한 상담 열기').click();await page.getByRole('button',{name:/보관 번호 .* 열기/}).click();await by(page,'선택한 상담 열기').click();await expect(field(page,'방문 이유')).toHaveValue('합성 상담: 여건 확인');await expect(by(page,'안내문 2판 · 미전달')).toHaveAttribute('aria-pressed','false');
  await by(page,'안내문 1판 · 미전달').click();
  await expect(by(page,'안내문 1판 · 미전달')).toHaveAttribute('aria-pressed','true');
  await expect(by(page,'안내문 2판 · 미전달')).toHaveAttribute('aria-pressed','false');
  expect(await page.locator('.visit-guide').innerText()).toBe(text);
});

test('현장 인계는 일반 종결·전달을 차단하며 저장 실패에서 입력을 보존한다',async({page})=>{
  await begin(page);await intro(page);await notes(page);await page.getByRole('checkbox',{name:/담당자가 현장 대응 필요/}).check();await by(page,'다음 방문자 시작').click();await expect(page.getByRole('alert')).toContainText('현장 대응');
  await field(page,'기관 절차·출처').fill('합성 기관 절차 1판');await field(page,'중단·인계 기록').fill('현장 담당자가 인계받음');await by(page,'실제 인계 기록 확정').click();await expect(page.getByRole('heading',{name:'중단·인계 기록'})).toBeVisible();await expect(by(page,'방문자 안내문 확정')).not.toBeVisible();
  await page.evaluate(()=>{const write=Storage.prototype.setItem;Storage.prototype.setItem=function(){Storage.prototype.setItem=write;throw new DOMException('테스트','QuotaExceededError');};});await storageAction(page,'이 상담 저장');await expect(page.getByRole('alert')).toContainText('저장하지 못했습니다');await expect(page.getByText('현장 담당자가 인계받음',{exact:true}).last()).toBeVisible();await storageAction(page,'이 상담 저장');await expect(page.getByRole('status').first()).toContainText('저장했습니다');
});

test('기간 작업의 기존 재활 제한 유지·현장 인계 확인 중 배경 변경 금지',async({page})=>{
  await page.goto('/?view=tools');await page.getByRole('button',{name:/새 운동계획 만들기/}).click();await openMemberSections(page,'check');await by(page,'재활 허용 범위 입력').click();await field(page,'프로토콜·수술/상태').fill('합성 제한표');await by(page,'시작으로').click();await page.getByRole('button',{name:/항목별로 입력/}).click();await storageAction(page,'현재 계획 먼저 저장');await by(page,'같은 방문자의 상담 시작').click();await intro(page);await pane(page,'정보·측정');await page.getByText('불편·건강 상태와 운동 제한',{exact:true}).click();await expect(page.getByText(/유지한 재활 정보:/)).toContainText('합성 제한표');await notes(page);
  await by(page,'다음 방문자 시작').click();await expect(page.getByRole('checkbox',{name:/담당자가 현장 대응 필요/})).toHaveCount(0);await by(page,'현재 상담 유지').click();await finish(page);await expect(page.locator('.visit-guide')).not.toContainText('합성 제한표');
});

test('PDF 뷰어가 없으면 인쇄 실패를 알리고 자동 다운로드 없이 파일 받기를 지원한다',async({page})=>{
  await begin(page);await intro(page);await notes(page);await finish(page);
  await page.evaluate(()=>Object.defineProperty(navigator,'pdfViewerEnabled',{value:false}));
  const downloads:string[]=[];page.on('download',d=>downloads.push(d.suggestedFilename()));
  await by(page,'인쇄').click();
  await expect(page.getByRole('alert')).toContainText('바로 인쇄를 지원하지 않습니다');
  await expect(by(page,'안내문 1판 · 미전달')).toBeVisible();
  expect(downloads).toEqual([]);
  const [file]=await Promise.all([page.waitForEvent('download'),by(page,'PDF 파일 받기').click()]);
  expect(await file.failure()).toBeNull();
});

for (const action of ['인쇄','PDF 파일 받기']) test(`이전 방문자의 PDF가 늦게 준비되어도 새 상담 화면에서 ${action} 요청이 이어지지 않는다`,async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-14T00:00:00Z'));
  await begin(page);await intro(page);await page.locator('.visit-date summary').click();await field(page,'상담일').fill('2026-12-12');await notes(page);await finish(page);
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  await page.route(/\/assets\/handoutPdf-[^/]+\.js$/,async route=>{await gate;await route.continue();},{times:1});
  const waiting=page.waitForRequest(/\/assets\/handoutPdf-[^/]+\.js$/);
  const downloads:string[]=[];page.on('download',d=>downloads.push(d.suggestedFilename()));
  await by(page,action).click();await waiting;
  await by(page,'다음 방문자 시작').click();await by(page,'저장하지 않고 닫기').click();
  const deliveredModule=page.waitForResponse(/\/assets\/handoutPdf-[^/]+\.js$/);
  release();await (await deliveredModule).finished();
  await intro(page);await page.locator('.visit-date summary').click();await field(page,'상담일').fill('2026-12-13');await notes(page);await finish(page);expect(downloads).toEqual([]);
  const [newFile]=await Promise.all([page.waitForEvent('download'),by(page,'PDF 파일 받기').click()]);
  await expect(page.locator('iframe[title="확정본 PDF 인쇄"]')).toHaveCount(0);
  expect(await newFile.failure()).toBeNull();expect(downloads).toEqual(['상담안내문_2026-12-13_1판.pdf']);
});

for (const appleMobile of [
  {name:'iPhone',userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)',platform:'iPhone',maxTouchPoints:5},
  {name:'iPad 데스크톱 모드',userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',platform:'MacIntel',maxTouchPoints:5},
]) test(`${appleMobile.name} 저장·인쇄 요청은 원래 화면을 유지하고 같은 PDF를 별도 탭으로 연다`,async({page})=>{
  await page.addInitScript(({userAgent,platform,maxTouchPoints})=>{
    Object.defineProperties(navigator,{
      userAgent:{value:userAgent}, platform:{value:platform}, maxTouchPoints:{value:maxTouchPoints},
    });
  },appleMobile);
  await begin(page);await intro(page);await notes(page);await finish(page);
  const before=page.url();
  const downloads:string[]=[];
  page.on('download',download=>downloads.push(download.suggestedFilename()));
  await by(page,'PDF 파일 받기').click();
  const open=page.getByRole('link',{name:'새 탭에서 PDF 열기',exact:true});
  await expect(open).toHaveAttribute('target','_blank');
  await expect(open).toHaveAttribute('href',/^blob:/);
  const pdfUrl=(await open.getAttribute('href'))!;
  const pdfHeader=await page.evaluate(async url=>(await (await fetch(url)).text()).slice(0,5),pdfUrl);
  expect(pdfHeader).toBe('%PDF-');
  await by(page,'인쇄').click();
  await expect(page.getByRole('status')).toContainText('공유 메뉴에서 프린트');
  await expect(open).toHaveAttribute('href',pdfUrl);
  await expect(page.locator('iframe[title="확정본 PDF 인쇄"]')).toHaveCount(0);
  const popupEvent=page.waitForEvent('popup');
  await open.click();
  const popup=await popupEvent;
  expect(page.url()).toBe(before);
  await expect(by(page,'안내문 1판 · 미전달')).toBeVisible();
  expect(downloads).toEqual([]);
  await popup.close();
});

test('장소별 대여 장비와 사용 기한을 상담 행동에서 확인하고 안내문에 반영한다',async({page},info)=>{
  await page.clock.setFixedTime(new Date('2026-12-12T08:00:00Z'));
  await page.setViewportSize({width:1360,height:900});
  await begin(page);await intro(page);await pane(page,'정보·측정');
  const f=(name:string)=>field(page,name),click=(name:string)=>by(page,name).click();
  await page.getByText('활동·경험·실천 여건',{exact:true}).click();
  await f('나이 (선택)').fill('32');await f('현재 활동').fill('실내 걷기');await f('운동 경험·확인한 기능').fill('합성 활동 확인');
  await page.locator('.visit-equipment > summary').click();
  await click('장소별 장비 관리 시작');
  await f('운동 장소 이름').fill('집');
  await f('등록할 장비').selectOption('자전거');await click('+ 장비 등록');
  await f('이용 상태').selectOption('received');
  await f('사용 시작일').fill('2026-12-12');await f('마지막 사용 가능일').fill('2026-12-19');
  await click('입력 마침');
  await click('+ 장소 추가');await f('운동 장소 이름').fill('운동센터');
  await page.getByText('불편·건강 상태와 운동 제한',{exact:true}).click();
  for (const name of ['활동·실천 여건','불편·건강 상태','담당자 운동 제한']){
    await f('확인 상태 · '+name).selectOption(name==='활동·실천 여건'?'confirmed':'not_applicable');
    await f('출처 · '+name).fill('합성 확인');await f('확인일 · '+name).fill('2026-12-12');
  }
  await f('내용 · 활동·실천 여건').fill('실내 여건 확인');
  await pane(page,'행동 선택');await click('운동 행동 직접 추가');
  await f('비교할 운동 카드').selectOption('cycle');
  const where=f('실천 장비 장소');
  await where.selectOption({label:'집'});
  await f('장소별 장비 선택').selectOption({index:1});
  await where.selectOption({label:'운동센터'});
  await expect(where.locator('option:checked')).toHaveText('운동센터');
  await expect(f('장소별 장비 선택')).toHaveValue('');
  await where.selectOption({label:'집'});
  await f('장소별 장비 선택').selectOption({index:1});
  for(const [name,value] of Object.entries({'실천 시작일':'2026-12-13','마지막 실천일':'2026-12-19','언제 시작할지':'월요일 오후','장소 안의 세부 위치 (선택)':'거실','구체적인 시작 방법':'확인한 자세로 시작','행동에 드는 시간 (분)':'8','강도와 척도':'대화 가능한 정도','휴식 방법':'필요시 멈추기','여건이 어려울 때의 대안':'반납 후에는 담당자와 다시 확인','조절·중단·재확인 조건':'불편하면 중단','현장 수행 확인':'합성 확인'}))await f(name).fill(value);
  await f('여건별 대안에 필요한 장비').selectOption('none');
  await f('현장 수행 확인').fill('합성 확인');
  await f('선택 상태').selectOption('selected');
  await notes(page);await finish(page);
  await expect(page.getByLabel('방문자용 확정 안내문',{exact:true})).toContainText('2026-12-19까지만');
  const file=page.waitForEvent('download');await click('PDF 파일 받기');
  await (await file).saveAs(info.outputPath('loan.pdf'));
});

test('생활 운동 · 평밴드 간격을 확인한 뒤 고정점 없이 상담 안내문을 확정한다',async({page},info)=>{
  await startEquipmentVisit(page,'평밴드');
  const f=(name:string)=>field(page,name),click=(name:string)=>by(page,name).click();
  await f('비교할 운동 카드').selectOption('bottle-curl');
  await f('실천 장비 장소').selectOption({label:'집'});
  await f('여건이 어려울 때의 대안').fill('다른 물병 사용');
  await f('여건별 대안에 필요한 장비').selectOption('none');
  await f('조절·중단·재확인 조건').fill('물병 확인');
  page.once('dialog',dialog=>dialog.accept());
  await f('비교할 운동 카드').selectOption('flat-pull-apart');
  for(const key of ['여건이 어려울 때의 대안','여건별 대안에 필요한 장비','조절·중단·재확인 조건'])
    await expect(f(key)).toHaveValue('');
  await f('실천 장비 장소').selectOption({label:'집'});
  await f('장소별 장비 선택').selectOption({index:1});
  await f('양손 간격').fill('어깨너비');
  await f('서서 양팔을 벌릴 공간').selectOption('yes');
  await f('정한 간격으로 양손 잡기').selectOption('yes');
  await f('양손 간격').fill('어깨너비만큼');
  await expect(f('정한 간격으로 양손 잡기')).toHaveValue('unknown');
  await f('정한 간격으로 양손 잡기').selectOption('yes');
  for(const [name,value] of Object.entries({'언제 시작할지':'월요일 오후','장소 안의 세부 위치 (선택)':'거실',
    '행동에 드는 시간 (분)':'3','확인한 실행량':'1세트 5회','강도와 척도':'노력 0~10 중 3','휴식 방법':'필요하면 내려놓고 쉬기',
    '여건이 어려울 때의 대안':'자리가 좁으면 실천을 미루기','조절·중단·재확인 조건':'불편하면 중단하고 담당자에게 확인'}))await f(name).fill(value);
  await f('여건별 대안에 필요한 장비').selectOption('none');
  await f('현장 수행 확인').fill('비공개 합성 확인');
  await f('선택 상태').selectOption('selected');
  await notes(page);await finish(page);
  const guide=page.getByLabel('방문자용 확정 안내문',{exact:true});
  await expect(guide).toContainText('손 간격 어깨너비만큼');await expect(guide).not.toContainText('비공개');
  const file=page.waitForEvent('download');await click('PDF 파일 받기');
  await (await file).saveAs(info.outputPath('guide.pdf'));
  await checkPrintSource(page,info.outputPath('guide.pdf'));
});

async function startEquipmentVisit(page:Page,equipment:string,width=1360,prepare?:(page:Page)=>Promise<void>){
  await page.clock.setFixedTime(new Date('2026-12-12T08:00:00Z'));
  await page.setViewportSize({width,height:900});
  await begin(page);await intro(page);await pane(page,'정보·측정');
  const f=(name:string)=>field(page,name),click=(name:string)=>by(page,name).click();
  await page.getByText('활동·경험·실천 여건',{exact:true}).click();
  await f('나이 (선택)').fill('32');await f('현재 활동').fill('실내 걷기');await f('운동 경험·확인한 기능').fill('합성 활동 확인');
  await page.locator('.visit-equipment > summary').click();
  await click('장소별 장비 관리 시작');await f('운동 장소 이름').fill('집');
  if(['요가링','요가 스트랩','손목 중량 커프','발목 중량 커프'].includes(equipment)){
    await f('등록할 장비').selectOption(equipment==='요가 스트랩'?'매트':'의자');await click('+ 장비 등록');await f('보유 수량 (개)').fill('1');
  }
  await f('등록할 장비').selectOption(equipment);await click('+ 장비 등록');
  if(equipment==='요가링'){
    await f('이용 상태').selectOption('received');
    await f('사용 시작일').fill('2026-12-12');await f('마지막 사용 가능일').fill('2026-12-20');
  }
  if(equipment==='평밴드')await f('평밴드 저항·제품 등급').fill('합성 A형 약');
  await f('보유 수량 (개)').fill('1');
  await prepare?.(page);
  await click('입력 마침');
  await page.getByText('불편·건강 상태와 운동 제한',{exact:true}).click();
  for(const name of ['활동·실천 여건','불편·건강 상태','담당자 운동 제한']){
    await f('확인 상태 · '+name).selectOption(name==='활동·실천 여건'?'confirmed':'not_applicable');
    await f('출처 · '+name).fill('합성 확인');await f('확인일 · '+name).fill('2026-12-12');
  }
  await f('내용 · 활동·실천 여건').fill('실내 여건 확인');
  await pane(page,'행동 선택');await click('운동 행동 직접 추가');
}

test('좌우 운동 · 정면 벽 팔 올리기 양팔 동시 시간과 재합의를 안내문에 반영한다',async({page},info)=>{
  await startEquipmentVisit(page,'벽');
  const f=(name:string)=>field(page,name),click=(name:string)=>by(page,name).click();
  await f('비교할 운동 카드').selectOption('front-wall-raise');
  await f('실천 장비 장소').selectOption({label:'집'});
  await f('수행 방식').selectOption('together');
  await f('확인한 도달 범위').fill('벽에 표시한 어깨 높이까지');
  await f('장소별 장비 선택').selectOption({index:1});
  for(const [label,value] of Object.entries({'양팔 동시 세트':2,'양팔 동시 세트당 반복':8,'양팔 동시 매번 유지 (초)':1,
    '1회 동작 시간 (유지 제외, 초)':2,'세트 사이 휴식 (초)':15,'준비·이동·좌우 전환 합계 (초)':10,'추가 보조 시간 합계 (초)':0}))
      await f(label).fill(String(value));
  await f('벽을 마주 보고 설 공간과 손이 닿는 벽면').selectOption('yes');
  await f('선택한 팔과 도달 범위 확인').selectOption('yes');
  for(const [k,v] of Object.entries({'언제 시작할지':'목요일 점심 후','장소 안의 세부 위치 (선택)':'거실 벽 앞',
    '강도와 척도':'노력 0~10 중 3','여건이 어려울 때의 대안':'공간이 부족하면 미루기',
    '조절·중단·재확인 조건':'불편하면 중단하고 담당자에게 확인'}))await f(k).fill(v);
  await f('여건별 대안에 필요한 장비').selectOption('none');
  await f('현장 수행 확인').fill('비공개 합성 확인');await f('선택 상태').selectOption('selected');
  await f('추가 보조 시간 합계 (초)').fill('5');
  await expect(f('선택 상태')).toHaveValue('candidate');
  await expect(f('현장 수행 확인')).toHaveValue('');
  await f('현장 수행 확인').fill('비공개 재확인');await f('선택 상태').selectOption('selected');
  await notes(page);await click('현재 상담 내용 검토');
  await page.locator('.review-context summary').click();
  await expect(page.locator('.review-context')).toContainText('양팔 동시 2세트 × 8회');
  await page.getByRole('checkbox',{name:/상담자로서 요점/}).check();
  await click('방문자 안내문 확정');
  const guide=page.getByLabel('방문자용 확정 안내문',{exact:true});
  await expect(guide).toContainText('양팔 동시 2세트 × 8회');
  await expect(guide).toContainText('벽 1면');
  await expect(guide).toContainText('1분 18초');await expect(guide).not.toContainText('비공개');
  const file=page.waitForEvent('download');await click('PDF 파일 받기');
  await (await file).saveAs(info.outputPath('wall.pdf'));
  await checkPrintSource(page,info.outputPath('wall.pdf'));
});

for(const width of [390,768,1440]) test(width+'px 지역 동작 · 요가링 상담에서 범위 변경과 대여 기한을 재확인하고 출력한다',async({page},info)=>{
  page.setDefaultTimeout(4500);
  await startEquipmentVisit(page,'요가링',width);
  const f=(name:string)=>field(page,name),click=(name:string)=>by(page,name).click();
  await f('비교할 운동 카드').selectOption('yoga-arm');
  await f('실천 장비 장소').selectOption({label:'집'});
  await f('수행 방식').selectOption('left');
  await f('팔을 올릴 범위').fill('왼팔 확인 범위');
  page.once('dialog',d=>d.dismiss());
  await f('수행 방식').selectOption('right');
  await expect(f('수행 방식')).toHaveValue('left');
  await expect(f('팔을 올릴 범위')).toHaveValue('왼팔 확인 범위');
  page.once('dialog',d=>d.accept());
  await f('수행 방식').selectOption('right');
  await expect(f('팔을 올릴 범위')).toHaveValue('');
  await f('수행 방식').selectOption('left');
  await f('팔을 올릴 범위').fill('직접 확인한 범위');
  await f('장소별 장비 선택').selectOption({index:1});
  await f('함께 필요한 지지물 · 의자').selectOption({index:1});
  await f('실행 방식').selectOption('repeat');
  for(const [k,v] of Object.entries({'왼쪽 팔 세트':'1','왼쪽 팔 세트당 반복':'2','왼쪽 팔 매번 유지 (초)':'8',
    '1회 동작 시간 (유지 제외, 초)':'4','같은 쪽 세트 사이 휴식 (초)':'0','준비·이동·좌우 전환 합계 (초)':'20','추가 보조 시간 합계 (초)':'0',
    '실천 시작일':'2026-12-14','마지막 실천일':'2026-12-21','언제 시작할지':'월·수 점심 후','장소 안의 세부 위치 (선택)':'거실',
    '강도와 척도':'노력 0~10 중 2'.normalize('NFD'),'여건이 어려울 때의 대안':'반납 후에는 생략하고 담당자에게 확인',
    '조절·중단·재확인 조건':'불편하면 중단하고 담당자에게 확인'}))await f(k).fill(v);
  await f('여건별 대안에 필요한 장비').selectOption('none');
  const check=async()=>{
    for(const ctl of await page.locator('.allocation-fields select:has(option[value="yes"])').all())await ctl.selectOption('yes');
    await f('현장 수행 확인').fill('비공개 합성 확인');await f('선택 상태').selectOption('selected');
  };
  await check();await f('팔을 올릴 범위').fill('머리가 앞으로 밀리지 않는 범위');
  await expect(f('선택 상태')).toHaveValue('candidate');
  await expect(f('현장 수행 확인')).toHaveValue('');
  await expect(f('의자가 밀리지 않고 앉은 자세 유지')).toHaveValue('unknown');
  await check();await notes(page);await click('현재 상담 내용 검토');
  await expect(page.getByRole('listitem').filter({hasText:/확정 전 해결.*요가링.*사용 가능 기간은.*2026-12-20/})).toBeVisible();
  await expect(by(page,'방문자 안내문 확정')).toBeDisabled();await click('상담 내용 수정');
  await pane(page,'행동 선택');await f('마지막 실천일').fill('2026-12-20');await check();
  await pane(page,'검토 준비');await finish(page);
  const guide=page.getByLabel('방문자용 확정 안내문',{exact:true});
  for(const t of ['왼쪽 팔 1세트 × 2회','의자','44초','2026-12-20','머리가 앞으로 밀리지 않는 범위'])await expect(guide).toContainText(t);
  await expect(guide).not.toContainText('비공개');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  const file=page.waitForEvent('download');await click('PDF 파일 받기');
  await (await file).saveAs(info.outputPath('visit.pdf'));await checkPrintSource(page,info.outputPath('visit.pdf'));
});

async function finishToolVisit(page:Page,texts:string[],path:string,fact?:string,skip='도구가 없으면 생략'){
  const f=(name:string)=>field(page,name);
  await f('언제 시작할지').fill('토요일 오전');await f('강도와 척도').fill('노력 0~10 중 2');
  await f('여건이 어려울 때의 대안').fill(skip);
  await f('여건별 대안에 필요한 장비').selectOption('none');
  await f('조절·중단·재확인 조건').fill('불편하면 중단하고 담당자에게 확인');
  await f('현장 수행 확인').fill('비공개 합성 확인');await f('선택 상태').selectOption('selected');
  await notes(page,fact);await finish(page);
  const guide=page.getByLabel('방문자용 확정 안내문',{exact:true});
  for(const t of texts)await expect(guide).toContainText(t);
  await expect(guide).not.toContainText('비공개');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  const file=page.waitForEvent('download');await by(page,'PDF 파일 받기').click();
  await (await file).saveAs(path);await checkPrintSource(page,path);
}
for(const width of [390,768,1440]) test(width+'px 블록과 스트랩 · 상담 중 잡는 위치 변경 후 다시 확인한다',async({page},info)=>{
  page.setDefaultTimeout(5500);
  const f=(name:string)=>field(page,name);
  await startEquipmentVisit(page,'요가 스트랩',width,async()=>{
    await f('이용 상태').selectOption('available');await f('요가 스트랩 전체 길이 (cm)').fill('180');
  });
  await f('비교할 운동 카드').selectOption('strap-leg');
  await f('실천 장비 장소').selectOption({label:'집'});
  const root=page.locator('.visit-action').first();
  await f('스트랩 잡는 위치').fill('첫 표시선');
  await inputMovement(root,'right','오른쪽 다리','다리를 들어 올릴 범위','반대 다리가 들리지 않는 범위',8);
  await f('장소별 장비 선택').selectOption({index:1});await f('함께 필요한 지지물 · 매트').selectOption({index:1});
  await expect(f('스트랩 잡는 위치')).toHaveValue('첫 표시선');
  page.once('dialog',d=>d.accept());await f('수행 방식').selectOption('left');
  await expect(f('스트랩 잡는 위치')).toHaveValue('');
  page.once('dialog',d=>d.accept());
  await inputMovement(root,'right','오른쪽 다리','다리를 들어 올릴 범위','반대 다리가 들리지 않는 범위',8);
  await f('스트랩 잡는 위치').fill('첫 표시선');await confirmConditions(root);
  await f('현장 수행 확인').fill('비공개 합성 확인');await f('선택 상태').selectOption('selected');
  await f('스트랩 잡는 위치').fill('두 번째 표시선');
  await expect(f('선택 상태')).toHaveValue('candidate');await expect(f('현장 수행 확인')).toHaveValue('');
  await confirmConditions(root);
  await finishToolVisit(page,['39초','오른쪽 다리','매회 8초 유지','두 번째 표시선'],info.outputPath('strap.pdf'));
});

for(const width of [390,768,1440]) test(width+'px 슬라이더와 커프 · 양 손목을 동시에 한 번으로 세고 출력한다',async({page},info)=>{
  page.setDefaultTimeout(5500);
  const f=(name:string)=>field(page,name);
  await startEquipmentVisit(page,'손목 중량 커프',width,async()=>{
    await f('이용 상태').selectOption('available');await f('개당 무게 (kg)').fill('0.25');await f('보유 수량 (개)').fill('2');
  });
  await f('비교할 운동 카드').selectOption('wrist-shrug');await f('실천 장비 장소').selectOption({label:'집'});
  const root=page.locator('.visit-action').first();
  await inputMovement(root,'together','양어깨 동시','양쪽 어깨를 올릴 범위','목이 불편하지 않은 범위',0);
  await f('장소별 장비 선택').selectOption({index:1});await f('함께 필요한 지지물 · 의자').selectOption({index:1});
  await expect(f('사용 수량 (개)')).toHaveValue('2');
  await confirmConditions(root);
  await finishToolVisit(page,['23초','양어깨 동시 1세트 × 2회','개당 0.25 kg','2개'],info.outputPath('wrist.pdf'));
});

test('슬라이더와 커프 · 상담에서 착용할 발목을 바꾸면 직접 쓴 이전 다리 지시를 해제한다',async({page})=>{
  const f=(name:string)=>field(page,name);
  await startEquipmentVisit(page,'발목 중량 커프',390,async()=>{
    await f('이용 상태').selectOption('available');await f('개당 무게 (kg)').fill('0.5');
  });
  await f('비교할 운동 카드').selectOption('ankle-knee');
  await f('실천 장비 장소').selectOption({label:'집'});
  await f('수행 방식').selectOption('right');await f('장소별 장비 선택').selectOption({index:1});
  await f('구체적인 시작 방법').fill('오른쪽 발목에 착용');
  page.once('dialog',d=>d.accept());await f('수행 방식').selectOption('left');
  await expect(f('구체적인 시작 방법')).toHaveValue('');
  await expect(f('장소별 장비 선택')).toHaveValue('');
});

for(const width of [390,768,1440]) test(width+'px 손 운동 · 고리를 쓸 손을 바꾸면 합의와 이전 지시를 풀고 다시 확인한다',async({page},info)=>{
  page.setDefaultTimeout(5500);
  const f=(name:string)=>field(page,name);
  await startEquipmentVisit(page,'손가락 운동 고리',width,async()=>{
    await f('이용 상태').selectOption('available');await f('손가락 고리 크기 (제품 표기)').fill('S');
    await f('손가락 고리 저항 등급').fill('약');
  });
  await f('비교할 운동 카드').selectOption('finger-spread');await f('실천 장비 장소').selectOption({label:'집'});
  const root=page.locator('.visit-action').first();
  const range='다섯 손가락을 벌릴 범위';
  await inputMovement(root,'left','왼손',range,'왼손 표시까지',2);
  await f('장소별 장비 선택').selectOption({index:1});await confirmConditions(root);
  const method=f('구체적인 시작 방법'), cue=await method.inputValue();
  await method.fill('왼손 전용 안내');await f('현장 수행 확인').fill('왼손 확인');await f('선택 상태').selectOption('selected');
  page.once('dialog',d=>d.accept());await f('수행 방식').selectOption('right');
  for(const label of ['장소별 장비 선택','현장 수행 확인','구체적인 시작 방법',range,'오른손 세트']) await expect(f(label)).toHaveValue('');
  await expect(f('선택 상태')).toHaveValue('candidate');
  await expect(f('선택한 손에 고리가 조이거나 벗겨지지 않음')).toHaveValue('unknown');
  await method.fill(cue);await inputMovement(root,'right','오른손',range,'고리가 밀리지 않는 범위',2);
  await f('장소별 장비 선택').selectOption({index:1});await confirmConditions(root);
  await root.locator('.side-dose').screenshot({path:info.outputPath('fingers.png')});
  await finishToolVisit(page,['오른손 1세트 × 2회','손가락 운동 고리 크기 S','저항 등급 약','27초','매회 2초 유지','엄지부터 새끼손가락'],info.outputPath('fingers.pdf'));
});

test('손 운동 · 상담에서 이름을 수정했다 복원해도 왼손 지시는 남지 않는다',async({page})=>{
  const f=(name:string)=>field(page,name);
  await startEquipmentVisit(page,'손가락 운동 고리',390);
  await f('비교할 운동 카드').selectOption('finger-spread');
  await f('수행 방식').selectOption('left');await f('구체적인 시작 방법').fill('왼손만 사용');
  await f('강도와 척도').fill('왼손만 2단계');
  const name=f('행동 이름'),before=await name.inputValue();
  page.once('dialog',d=>d.accept());await name.fill(before.slice(0,-1));
  await expect(name).toHaveValue(before.slice(0,-1));
  await name.fill(before);await f('수행 방식').selectOption('right');
  await expect(f('구체적인 시작 방법')).toHaveValue('');await expect(f('강도와 척도')).toHaveValue('');
});

for(const width of [390,768,1440]) test(width+'px 현장 균형 · 왕복 걷기 상담의 시간 변경 후 입회와 합의를 다시 확인한다',async({page},info)=>{
  page.setDefaultTimeout(5500);
  const f=(name:string)=>field(page,name);
  await startEquipmentVisit(page,'표시 콘',width,async()=>{
    await f('운동 장소 이름').fill('센터 보행실');
    await f('이용 상태').selectOption('available');await f('보유 수량 (개)').fill('2');
  });
  await f('비교할 운동 카드').selectOption('cone-walk');
  await f('실천 장비 장소').selectOption({label:'센터 보행실'});
  const root=page.locator('.visit-action').first();
  await f('언제 시작할지').fill('금요일 오후');await coneWalk(root);
  await f('장소별 장비 선택').selectOption({index:1});await confirmConditions(root);
  await f('현장 수행 확인').fill('비공개 확인');await f('선택 상태').selectOption('selected');
  await f('언제 시작할지').fill('토요일 오전');
  await expect(f('선택 상태')).toHaveValue('candidate');await expect(f('현장 수행 확인')).toHaveValue('');
  await expect(f('매번 현장 지도자가 곁에서 보조 가능')).toHaveValue('unknown');
  await confirmConditions(root);
  await root.locator('.allocation-fields').screenshot({path:info.outputPath('supervision.png')});
  await finishToolVisit(page,['지도자 입회 필수','센터 보행실','콘 간격 4.5 m','걷기 1세트 × 2왕복','51초'],info.outputPath('cones.pdf'),'센터 보행실에서 지도자와 함께 연습하기로 했습니다.');
});

for(const width of [390,768,1440]) test(width+'px 투척과 착지 · 슬램볼 변경 후 입회와 방문자 합의를 다시 확인한다',async({page},info)=>{
  const f=(name:string)=>field(page,name);
  await startEquipmentVisit(page,'무반발 슬램볼',width,async()=>{
    await f('운동 장소 이름').fill('센터 운동실');
    await f('이용 상태').selectOption('available');await f('개당 무게 (kg)').fill('2.5');
  });
  await f('비교할 운동 카드').selectOption('floor-slam');
  await f('실천 장비 장소').selectOption({label:'센터 운동실'});
  const root=page.locator('.visit-action').first();
  await f('언제 시작할지').fill('토요일 오전');await impactDose(root,'slam');
  await f('강도와 척도').fill('노력 0~10 중 2');
  await f('장소별 장비 선택').selectOption({index:1});await confirmConditions(root);
  await f('현장 수행 확인').fill('비공개 확인');await f('선택 상태').selectOption('selected');
  await f('장소별 장비 선택').selectOption({index:0});
  await expect(f('선택 상태')).toHaveValue('candidate');await expect(f('현장 수행 확인')).toHaveValue('');
  await f('장소별 장비 선택').selectOption({index:1});
  await expect(f('매번 현장 지도자가 동작을 직접 관찰')).toHaveValue('unknown');await confirmConditions(root);
  await finishToolVisit(page,['지도자 입회 필수','센터 운동실','개당 2.5 kg','내리치기 2세트 × 3회','2분 9초'],info.outputPath('slam.pdf'),
    '센터 운동실에서 지도자와 함께하기로 했습니다.','지도자나 전용 구역이 없으면 생략');
});

for(const width of [390,768,1440]) test(width+'px 서스펜션 · 발 위치 변경으로 입회와 합의를 풀고 실천 안내를 다시 확정한다',async({page},info)=>{
  page.setDefaultTimeout(5500);
  const f=(name:string)=>field(page,name);
  await startEquipmentVisit(page,'서스펜션 트레이너',width,async()=>{
    await f('운동 장소 이름').fill('센터 운동실');await f('이용 상태').selectOption('available');
    await f('서스펜션 제품 모델').fill('합성 S1');
    await f('등록할 장비').selectOption('서스펜션 전용 고정점');await by(page,'+ 장비 등록').click();
    await f('이용 상태').selectOption('available');await f('보유 수량 (개)').fill('1');
    await f('시설 내 고정점 위치·번호').fill('3번');await f('전용 고정점 연결 방식').selectOption({index:1});
    await f('시설 점검 근거 (내부 기록)').fill('비공개 시설 점검표');
  });
  await f('비교할 운동 카드').selectOption('suspension-press');
  await f('실천 장비 장소').selectOption({label:'센터 운동실'});await f('언제 시작할지').fill('토요일 오전');
  const root=page.locator('.visit-action').first();await suspensionDose(root,true);
  await f('강도와 척도').fill('노력 0~10 중 2');
  await f('장소별 장비 선택').selectOption({index:1});
  await f('함께 필요한 지지물 · 서스펜션 전용 고정점').selectOption({index:1});await confirmConditions(root);
  await f('현장 수행 확인').fill('비공개 확인');await f('선택 상태').selectOption('selected');
  await f('발 위치·간격').fill('C선, 어깨 너비');
  await expect(f('선택 상태')).toHaveValue('candidate');await expect(f('현장 수행 확인')).toHaveValue('');
  await expect(f('매번 현장 지도자가 동작을 직접 관찰')).toHaveValue('unknown');
  await confirmConditions(root);
  await finishToolVisit(page,['센터 운동실','3번','양손 밀기 1세트 × 2회','앞으로 가볍게 기울임','C선, 어깨 너비','25초','고정·줄 점검'],info.outputPath('press.pdf'),
    '센터에서 지도자와 함께하기로 했습니다.','지도자나 전용 고정점이 없으면 생략');
});

for (const width of [390,768,1440]) test(width+'px 반구 균형 · 같은 장소의 난간과 지지 조건을 확인해 상담을 마친다',async({page},info)=>{
  const f=(name:string)=>field(page,name);
  await startEquipmentVisit(page,'반구형 균형기구',width,async()=>{
    await f('운동 장소 이름').fill('실내 균형실');await f('이용 상태').selectOption('available');
    await f('균형기구 모델').selectOption({index:1});await f('위로 향한 면').selectOption('돔이 위');
    await f('등록할 장비').selectOption('난간');await by(page,'+ 장비 등록').click();await f('보유 수량 (개)').fill('1');
  });
  await f('비교할 운동 카드').selectOption('dome-stand');await f('실천 장비 장소').selectOption({label:'실내 균형실'});
  const root=page.locator('.visit-action').first();
  await inputMovement(root,'together','양발 서기','돔 위 두 발 간격','골반 너비',8);
  await f('언제 시작할지').fill('토요일 오전');await f('강도와 척도').fill('노력 0~10 중 2');
  await f('장소별 장비 선택').selectOption({index:1});await f('함께 필요한 지지물 · 난간').selectOption({index:1});
  await confirmConditions(root);
  await finishToolVisit(page,['균형 돔 양발 서기','BOSU Pro Balance Trainer','돔이 위','고정 난간','골반 너비','39초'],info.outputPath('dome-guide.pdf'),
    '센터에서 지도자와 함께 연습합니다.','지도자나 난간이 없으면 생략');
});

for (const width of [390,768,1440]) test(width+'px 수중 구간 · 입퇴수와 수심을 대조하고 안내문을 확정한다',async({page},info)=>{
  const f=(name:string)=>field(page,name);
  await startEquipmentVisit(page,'난간 수중 보행 구간',width,async()=>{
    await f('운동 장소 이름').fill('실내 수영장');await f('이용 상태').selectOption('available');
    await f('풀 구간 이름').fill('연습 풀');await f('구간 수심 (cm)').fill('100');
  });
  await f('비교할 운동 카드').selectOption('pool-walk');await f('실천 장비 장소').selectOption({label:'실내 수영장'});
  const root=page.locator('.visit-action').first();
  await f('언제 시작할지').fill('토요일 오전');await f('강도와 척도').fill('노력 0~10 중 2');
  await poolDose(root);await f('장소별 장비 선택').selectOption({index:1});await confirmConditions(root);
  await finishToolVisit(page,['수심 100 cm','90~110 cm','편도 6 m','경사로 이용','2분 54초'],info.outputPath('pool-guide.pdf'),
    '지정 풀 구간에서 지도자와 함께합니다.','시설 미운영 시 생략');
});

for (const width of [390,768,1440]) test(width+'px 지팡이 동반 · 보조와 동반 조건을 정하고 안내문을 발급한다',async({page},info)=>{
  const f=(name:string)=>field(page,name);
  await startEquipmentVisit(page,'개인용 한점 지팡이',width,async()=>{
    await f('운동 장소 이름').fill('실내 복도');await f('이용 상태').selectOption('available');
    await f('개인용 지팡이 표식').fill('파란 띠');await f('손잡이 높이 (cm)').fill('84.5');
    await f('지팡이 잡는 손').selectOption('왼손');
  });
  await f('비교할 운동 카드').selectOption('cane-walk');await f('실천 장비 장소').selectOption({label:'실내 복도'});
  const root=page.locator('.visit-action').first();
  await f('언제 시작할지').fill('토요일 오전');await f('강도와 척도').fill('노력 0~10 중 2');
  await caneDose(root);await f('장소별 장비 선택').selectOption({index:1});await confirmConditions(root);
  await finishToolVisit(page,['왼손','84.5 cm','편도 5 m','이동 보조','55초'],info.outputPath('cane-guide.pdf'),
    '동반자와 지정 구간만 이용합니다.','동행이 어려우면 생략');
});

for (const width of [390,768,1440]) test(width+'px TUG · 중단 기록을 저장하고 다음 방문자와 분리한다',async({page},info)=>{
  await page.clock.setFixedTime(new Date('2026-12-12T08:00:00Z'));
  await page.setViewportSize({width,height:900});page.setDefaultTimeout(6000);
  await begin(page);await intro(page);await pane(page,'정보·측정');
  const f=(name:string)=>field(page,name),click=(name:string)=>by(page,name).click();
  const open=()=>page.getByText(/보행 검사 TUG · 선택/).first().click();
  await open();await click('TUG 검사 기록 추가');
  await f('TUG 검사일').fill('2026-12-13');await f('TUG 검사 상태').selectOption('측정 완료');
  await f('TUG 실측 시간 (초)').fill('11.99');
  page.once('dialog',d=>d.dismiss());await f('TUG 검사 상태').selectOption('검사 중단');
  await expect(f('TUG 실측 시간 (초)')).toHaveValue('11.99');
  page.once('dialog',d=>d.accept());await f('TUG 검사 상태').selectOption('검사 중단');
  await expect(f('TUG 실측 시간 (초)')).toHaveCount(0);
  await f('중단·미완료 사유').selectOption('현장 판단');
  await page.getByLabel(/관찰자로서 검사일과/).check();await expect(by(page,'검사 기록 확정')).toBeDisabled();
  await f('TUG 검사일').fill('2026-12-11');await page.getByLabel(/관찰자로서 검사일과/).check();
  await click('검사 기록 확정');await expect(page.locator('.tug-record')).toContainText('검사 중단 · 현장 판단');
  await notes(page);await finish(page);await expect(page.locator('.visit-guide')).not.toContainText('현장 판단');
  const file=page.waitForEvent('download');await click('PDF 파일 받기');
  await (await file).saveAs(info.outputPath('tug-guide.pdf'));await checkPrintSource(page,info.outputPath('tug-guide.pdf'));
  await storageAction(page,'이 상담 저장');await click('다음 방문자 시작');await click('빈 상담 시작');
  await pane(page,'정보·측정');await open();await expect(page.locator('.tug-record')).toHaveCount(0);
  await openStorage(page);
  await click('보관한 상담 열기');await page.getByRole('button',{name:/보관 번호 .* 열기/}).click();await click('선택한 상담 열기');
  await expect(page.getByText('선택한 상담만 열었습니다.',{exact:false})).toBeVisible();
  await pane(page,'정보·측정');await open();await expect(page.locator('.tug-record')).toContainText('검사 중단 · 현장 판단');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('TUG · 같은 방문자 전환 시 작성 중인 검사도 상담에 이어지고 저장 여부가 표시된다',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?view=tools');await page.getByRole('button',{name:/새 운동계획 만들기/}).click();
  await openMemberSections(page,'training');
  await page.getByText(/보행 검사 TUG · 선택/).first().click();await by(page,'TUG 검사 기록 추가').click();
  await field(page,'TUG 검사 상태').selectOption('측정 완료');await field(page,'TUG 실측 시간 (초)').fill('15.30');
  await by(page,'시작으로').click();await page.getByRole('button',{name:/항목별로 입력/}).click();
  await expect(page.getByRole('region',{name:'상담 전환 확인'})).toContainText('작성 중인 TUG');
  await by(page,'저장하지 않고 상담 시작').click();
  await expect(page.locator('.visit-save')).toContainText('저장하지 않은 상담 변경');
  await pane(page,'정보·측정');await page.getByText(/보행 검사 TUG · 선택/).first().click();
  await expect(field(page,'TUG 실측 시간 (초)')).toHaveValue('15.30');
  await storageAction(page,'이 상담 저장');await expect(page.locator('.visit-save')).toContainText('새 변경이 없습니다');
});

test('유산소 상한 · 케이스에서 온 5분 상한을 넘는 8분 걷기는 수정 후 다시 합의해야 한다',async({page},info)=>{
  page.setDefaultTimeout(5000);await page.goto('/?view=tools');await page.getByRole('button',{name:/새 운동계획 만들기/}).click();
  const f=(n:string)=>field(page,n),click=(n:string)=>by(page,n).click();
  await openMemberSections(page,'training','check');
  for(const [name,v] of Object.entries({'실제 나이':'36','주당 가능 횟수':'3','회당 가능 시간 (분)':'45','운동 경험·수행 가능한 동작':'합성 걷기 확인','현재 활동·확인한 기능':'합성 주 3회 걷기'}))await f(name).fill(v);
  await page.getByText('확인한 동작과 시작 분량 (선택)',{exact:true}).click();
  await f('현재 수행을 확인한 유산소 운동 (선택)').selectOption('walk');
  await f('확인한 회당 유산소 시간 상한 (분, 선택)').fill('5');
  for(const n of ['기본 정보·환경','현재 증상·건강 확인','운동 제한']){
    await f('확인 상태 · '+n).selectOption(n==='기본 정보·환경'?'confirmed':'not_applicable');
    await f('출처 · '+n).fill('합성 확인');await f('확인일 · '+n).fill('2026-12-11');
  }
  await f('내용 · 기본 정보·환경').fill('합성 장비 확인');await click('시작으로');
  await page.getByRole('button',{name:/항목별로 입력/}).click();await click('저장하지 않고 상담 시작');
  await intro(page);await pane(page,'행동 선택');await click('운동 행동 직접 추가');await f('비교할 운동 카드').selectOption('walk');
  for(const [n,v] of Object.entries({'언제 시작할지':'퇴근 후','어디서 할지':'실내 복도','구체적인 시작 방법':'8분 연속 걷기','행동에 드는 시간 (분)':'8','강도와 척도':'대화 가능','휴식 방법':'계획된 휴식 없음','여건이 어려울 때의 대안':'보류하고 다시 확인','조절·중단·재확인 조건':'불편하면 중단','현장 수행 확인':'합성 확인'}))await f(n).fill(v);
  await f('선택 상태').selectOption('selected');await notes(page);await click('현재 상담 내용 검토');
  await page.getByRole('checkbox',{name:/상담자로서 요점/}).check();await expect(by(page,'방문자 안내문 확정')).toBeDisabled();
  const issue=page.getByRole('status').filter({hasText:/상한 5분/});await expect(issue).toBeVisible();await issue.evaluate(e=>e.scrollIntoView({block:'center'}));
  await page.screenshot({path:info.outputPath('visit.png')});
  await click('상담 내용 수정');await pane(page,'행동 선택');await f('구체적인 시작 방법').fill('확인한 복도에서 걷기');
  await f('행동에 드는 시간 (분)').fill('5');await f('현장 수행 확인').fill('합성 재확인');await f('선택 상태').selectOption('selected');
  await pane(page,'검토 준비');await finish(page);
});

test('상담 단축 불가 사유를 표시하고 다른 카드로 바꾸면 이전 행동 안내를 이월하지 않는다',async({page})=>{
  await begin(page);
  await intro(page);
  await pane(page,'행동 선택');
  await by(page,'운동 행동 직접 추가').click();
  const action=page.getByRole('article',{name:'행동 1 편집'});
  const f=(label:string)=>action.getByLabel(label,{exact:true});
  await f('비교할 운동 카드').selectOption('walk');
  await f('구체적인 시작 방법').fill('오늘은 반드시 6분으로 고정해 걷기');
  await f('행동에 드는 시간 (분)').fill('6');
  await f('여건이 어려울 때의 대안').fill('혼잡할 때는 걷지 않습니다.');
  await f('조절·중단·재확인 조건').fill('통로가 붐비면 중단');
  await f('현장 수행 확인').fill('합성 확인');
  await f('선택 상태').selectOption('selected');
  await action.getByText('여건을 바꿔 대안 비교').click();
  await f('목표 시간 (분)').fill('3');
  await by(page,'조건에 맞는 대안 찾기').click();
  await expect(action.getByText(/시작 방법에 고정 또는 제한 지시/)).toBeVisible();
  await expect(f('구체적인 시작 방법')).toHaveValue('오늘은 반드시 6분으로 고정해 걷기');
  page.once('dialog',dialog=>dialog.dismiss());
  await f('비교할 운동 카드').selectOption('cycle');
  await expect(f('비교할 운동 카드')).toHaveValue('walk');
  await expect(f('현장 수행 확인')).toHaveValue('합성 확인');
  await expect(f('선택 상태')).toHaveValue('selected');
  page.once('dialog',dialog=>dialog.accept());
  await f('비교할 운동 카드').selectOption('cycle');
  for (const name of ['구체적인 시작 방법','행동에 드는 시간 (분)','여건이 어려울 때의 대안','조절·중단·재확인 조건','현장 수행 확인'])
    await expect(f(name)).toHaveValue('');
  await expect(f('선택 상태')).toHaveValue('candidate');
});

for(const width of [390,768,1440]) test(width+'px 도서관 상담 · 걷기 초안에서 실제 시점과 반응을 확인해 안내문 전달 준비',async({page},info)=>{
  await page.setViewportSize({width,height:900});
  await begin(page);
  const f=(label:string)=>field(page,label);
  await f('방문 이유').fill('도서관 교대 중 짧은 활동');
  await f('오늘 해결할 질문').fill('점심 뒤 어디서 걸을까요?');
  await pane(page,'정보·측정');
  await page.getByText('활동·경험·실천 여건',{exact:true}).click();
  for(const [key,value] of Object.entries({'나이 (선택)':'39','가능 시간 (분)':'6','현재 활동':'근무 중 실내 이동','운동 경험·확인한 기능':'평지에서 걷기','가능한 장소':'도서관 열람실 앞 실내 복도','선호·실천이 어려운 점':'조용한 실내 활동'})) await f(key).fill(value);
  await page.getByText('불편·건강 상태와 운동 제한',{exact:true}).click();
  for(const name of ['활동·실천 여건','불편·건강 상태','담당자 운동 제한']){
    await f('확인 상태 · '+name).selectOption(name==='활동·실천 여건'?'confirmed':'not_applicable');
    await f('출처 · '+name).fill('내부기록 합성 면담지');await f('확인일 · '+name).fill('2026-12-12');
  }
  await f('내용 · 활동·실천 여건').fill('실내 여건 확인');
  await pane(page,'행동 선택');
  await by(page,'현재 정보로 후보 제안').click();
  const a=page.getByRole('article',{name:'행동 2 편집'});
  const input=(name:string)=>a.getByLabel(name,{exact:true});
  await expect(input('구체적인 시작 방법')).toHaveValue(/돌아올 지점/);
  await expect(input('현장 수행 확인')).toHaveValue('');
  await input('언제 시작할지').fill('월·목 점심 뒤');
  await input('행동에 드는 시간 (분)').fill('6');
  await input('현장 수행 확인').fill('내부기록 · 대화 유지와 멈추기 확인');
  await input('선택 상태').selectOption('selected');
  await notes(page,'실내 복도를 쓸 수 있습니다.');
  await f('오늘 상담의 요점').fill('점심 뒤 붐비지 않는 시간에 복도를 걸어보기로 했습니다.');
  await f('먼저 확인하거나 다시 상담할 내용').fill('출발 전에 통로가 비어 있는지 살펴보세요.');
  // A new restriction in the question invalidates an earlier selection.
  await pane(page,'오늘 질문');
  await f('오늘 해결할 질문').fill('현재 걷기 금지. 다른 방법이 있을까요?');
  await pane(page,'행동 선택');
  await expect(input('선택 상태')).toHaveValue('candidate');
  await expect(input('현장 수행 확인')).toHaveValue('');
  await input('현장 수행 확인').fill('합성 재선택');
  await input('선택 상태').selectOption('selected');
  await pane(page,'검토 준비');
  await by(page,'현재 상담 내용 검토').click();
  await page.getByRole('checkbox',{name:/상담자로서 요점/}).check();
  await expect(by(page,'방문자 안내문 확정')).toBeDisabled();
  const records=page.locator('.review-context');
  await expect(records.locator('dl')).toBeHidden();
  await records.getByText('상담자 전용 · 건강 기록과 선택 운동 대조').click();
  await expect(records.locator('dl')).toContainText('내부기록 합성 면담지');
  await expect(records).toContainText('걷기');
  await expect(page.locator('.visit-guide')).not.toContainText('내부기록 합성 면담지');
  await records.screenshot({path:info.outputPath('visit-context.png')});
  await expect(page.getByRole('listitem').filter({hasText:/상담 질문.*현재 걷기 금지/}).first()).toBeVisible();
  await by(page,'상담 내용 수정').click();
  await pane(page,'오늘 질문');
  await f('오늘 해결할 질문').fill('걷기 금지가 해제되었습니다. 점심 뒤 어디서 걸을까요?');
  await pane(page,'행동 선택');
  await input('현장 수행 확인').fill('내부기록 · 현장 확인 및 합의');
  await input('선택 상태').selectOption('selected');
  await pane(page,'검토 준비');
  await finish(page);
  await expect(records).toHaveCount(0);
  const output=page.locator('.visit-guide');
  await expect(output).toContainText('돌아올 지점');
  await expect(output).not.toContainText('내부기록');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
  if(width===390){
    const [file]=await Promise.all([page.waitForEvent('download'),by(page,'PDF 파일 받기').click()]);
    await file.saveAs(info.outputPath('walk.pdf'));
    await checkPrintSource(page,info.outputPath('walk.pdf'));
    expect((await PDFDocument.load(await readFile(info.outputPath('walk.pdf')))).getPageCount()).toBe(1);
  }
});

for(const width of [390,768,1440]) for (const condition of ['선호','질문','동시 행동']) test(width+'px 상담의 '+condition+' 시간 상한 · 초과 거절 후 정정해 안내문 확정',async({page},info)=>{
  await page.setViewportSize({width,height:900});
  await begin(page);
  const f=(label:string)=>field(page,label);
  const pair=condition==='동시 행동', question=condition==='질문';
  const preference=pair?'조용한 실내 활동':question?'걷기만':'실내 걷기 8분 이내';
  await f('방문 이유').fill('점심시간 활용');
  await f('오늘 해결할 질문').fill(question?'점심 때 5분 이내로만 걸을까요?':'실내에서 어떤 활동이 좋을까요?');
  await pane(page,'정보·측정');
  await page.getByText('활동·경험·실천 여건',{exact:true}).click();
  for(const [key,value] of Object.entries({'나이 (선택)':'39','가능 시간 (분)':pair?'10':'15','현재 활동':'근무 중 실내 이동','운동 경험·확인한 기능':'평지에서 걷기','가능한 장소':'연구동 2층 실내 복도','선호·실천이 어려운 점':preference})) await f(key).fill(value);
  await page.getByText('불편·건강 상태와 운동 제한',{exact:true}).click();
  for(const name of ['활동·실천 여건','불편·건강 상태','담당자 운동 제한']){
    await f('확인 상태 · '+name).selectOption(name==='활동·실천 여건'?'confirmed':'not_applicable');
    await f('출처 · '+name).fill('합성 상담');await f('확인일 · '+name).fill('2026-12-12');
  }
  await f('내용 · 활동·실천 여건').fill('실내 여건 확인');
  await pane(page,'행동 선택');
  await by(page,'현재 정보로 후보 제안').click();
  const a=page.getByRole('article',{name:'행동 2 편집'});
  const input=(name:string)=>a.getByLabel(name,{exact:true});
  await expect(input('구체적인 시작 방법')).toHaveValue(/돌아올 지점/);
  await expect(input('현장 수행 확인')).toHaveValue('');
  await expect(input('이 행동을 논의하는 이유')).toHaveValue(new RegExp(preference));
  await expect(a.locator('p').filter({hasText:'현재 선호·여건'})).toContainText(preference);
  await expect(input('언제 시작할지')).toHaveValue('');
  await expect(input('선택 상태')).toHaveValue('candidate');
  await expect(input('행동에 드는 시간 (분)')).toHaveValue('');
  const second=(label:string)=>page.getByRole('article',{name:'행동 3 편집'}).getByLabel(label,{exact:true});
  if (pair) {
    await second('언제 시작할지').fill('목요일 점심 식사 후');
    await second('행동에 드는 시간 (분)').fill('7');
    await second('확인한 실행량').fill('한 세트 4회');
    await second('현장 수행 확인').fill('시범으로 수행과 자세 확인');
    await second('선택 상태').selectOption('selected');
  } else await expect(page.getByRole('article',{name:'행동 3 편집'})).toHaveCount(0);
  await input('언제 시작할지').fill('월·목 점심 뒤');
  await input('행동에 드는 시간 (분)').fill(pair?'7':'9');
  await input('현장 수행 확인').fill('내부기록 · 대화 유지와 멈추기 확인');
  await input('선택 상태').selectOption('selected');
  await notes(page,'실내 복도를 쓸 수 있습니다.');
  await f('오늘 상담의 요점').fill('점심 뒤 붐비지 않는 시간에 복도를 걸어보기로 했습니다.');
  await f('먼저 확인하거나 다시 상담할 내용').fill('출발 전에 통로가 비어 있는지 살펴보세요.');
  await by(page,'현재 상담 내용 검토').click();
  await page.getByRole('checkbox',{name:/상담자로서 요점/}).check();
  await expect(by(page,'방문자 안내문 확정')).toBeDisabled();
  if(pair) {
    const warning=page.getByRole('listitem').filter({hasText:/목요일 중복.*14분.*10분/});
    await expect(warning).toBeVisible();
    await warning.screenshot({path:info.outputPath('overlap.png')});
  }
  await by(page,'상담 내용 수정').click();
  await pane(page,'행동 선택');
  if (pair) {
    await second('선택 상태').selectOption('held');
    await second('보류 이유와 필요한 확인').fill('점심시간 부족');
  }
  const agreed=pair?'7':question?'5':'8';
  await input('행동에 드는 시간 (분)').fill(agreed);
  await input('현장 수행 확인').fill('내부기록 · 다시 확인한 보행과 휴식');
  await input('선택 상태').selectOption('selected');
  await pane(page,'검토 준비');
  await finish(page);
  const output=page.locator('.visit-guide');
  await expect(output).toContainText('돌아올 지점');
  await expect(output).not.toContainText('내부기록');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
  await expect(output).toContainText(agreed+'분');
  await expect(output).toContainText('연구동 2층 실내 복도');
  await expect(output).toContainText('월·목 점심 뒤');
  await output.screenshot({path:info.outputPath('consult.png')});
});

for(const width of [390,768,1440]) test(width+'px 상담 요점의 보류 운동 안내를 정정해 설명만 확정',async({page},info)=>{
  await page.setViewportSize({width,height:900});
  await begin(page);await intro(page);await pane(page,'행동 선택');
  await by(page,'운동 행동 직접 추가').click();
  const held=page.getByRole('article',{name:'행동 1 편집'});
  await held.getByLabel('행동 이름').fill('걷기');
  await held.getByLabel('선택 상태').selectOption('held');
  await held.getByLabel('보류 이유와 필요한 확인').fill('현장 수행을 확인하지 못해 보류합니다.');
  await notes(page);
  const summary=field(page,'오늘 상담의 요점');
  await summary.fill('수요일 퇴근 후 7분 걸으세요.');
  const warning=page.getByRole('alert').filter({hasText:'7분 걸으세요'});
  await expect(warning).toBeVisible();
  await warning.screenshot({path:info.outputPath('held.png')});
  await by(page,'현재 상담 내용 검토').click();
  await page.getByRole('checkbox',{name:/상담자로서 요점/}).check();
  await expect(by(page,'방문자 안내문 확정')).toBeDisabled();
  await by(page,'상담 내용 수정').click();await pane(page,'검토 준비');
  await summary.fill('걷기는 현장 확인 전까지 보류합니다.');
  await finish(page);
  await expect(page.locator('.visit-guide')).not.toContainText('7분 걸으세요');
  await expect(page.locator('.visit-guide .guide-action')).toHaveCount(0);
});

for (const width of [390,820,1320]) test(width+'px 질문으로 상담을 시작하고 행동 없이 설명을 정리한다', async ({page})=>{
  await page.setViewportSize({width,height:900});
  await begin(page);
  const question=field(page,'오늘 해결할 질문');
  await expect(page.locator('.visit-editor textarea').first()).toHaveAccessibleName('오늘 해결할 질문');
  await expect(page.locator('.visit-pane:visible')).toHaveCount(1);
  await expect(field(page,'기관 이름 (선택)')).toBeHidden();
  await question.fill('결과지에서 무엇부터 읽으면 될까요?');
  await by(page,'측정 결과 이해').click();
  await expect(field(page,'방문 이유')).toHaveValue('측정 결과 이해');
  await by(page,'정보·측정 확인 →').click();
  await by(page,'설명만 정리하기').click();
  await expect(field(page,'오늘 상담의 요점')).toBeVisible();
  await expect(page.locator('.visit-pane:visible')).toHaveCount(1);
  await pane(page,'오늘 질문');
  await expect(question).toHaveValue('결과지에서 무엇부터 읽으면 될까요?');
});

for (const width of [390,820,1320]) test(width+'px 상담에서 행동을 오가며 수정해도 다른 행동의 내용은 유지된다',async({page})=>{
  await page.setViewportSize({width,height:820});
  await begin(page);
  await pane(page,'행동 선택');
  const add=by(page,'운동 행동 직접 추가');
  await add.click();
  const first=page.getByRole('article',{name:'행동 1 편집'});
  const second=page.getByRole('article',{name:'행동 2 편집'});
  const when=first.getByLabel('언제 시작할지',{exact:true});
  await when.fill('점심 직후');
  await add.click();
  await expect(second).toBeFocused();
  await second.getByLabel('언제 시작할지',{exact:true}).fill('오후 5시');
  const navigation=page.getByRole('navigation',{name:'행동별 편집'});
  await navigation.getByRole('button').first().click();
  await expect(first).toBeFocused();
  await expect(first).toBeInViewport();
  await expect(when).toHaveValue('점심 직후');
  await navigation.getByRole('button').last().click();
  await expect(second).toBeFocused();
  await expect(second.getByLabel('언제 시작할지',{exact:true})).toHaveValue('오후 5시');
});

test('실천 여건을 확인하고 운동을 입력할 때 현장 확인은 실행 조건을 모두 작성한 뒤 진행한다',async({page})=>{
  await page.setViewportSize({width:820,height:1024});
  await begin(page);await pane(page,'정보·측정');
  await page.getByText('활동·경험·실천 여건',{exact:true}).click();
  await expect(page.getByRole('searchbox',{name:'전체 장비 검색'})).toBeHidden();
  const f=(name:string)=>field(page,name);
  await f('가능한 장소').fill('회사 복도');
  await f('내용 · 활동·실천 여건').fill('퇴근 후 복도 사용 가능');
  await f('확인 상태 · 활동·실천 여건').selectOption('confirmed');
  await page.getByRole('button',{name:/출처에 회원 면담/}).click();
  await expect(f('출처 · 활동·실천 여건')).toHaveValue('회원 면담');
  await pane(page,'행동 선택');
  await by(page,'운동 행동 직접 추가').click();
  await f('비교할 운동 카드').selectOption('walk');
  await by(page,'가능한 장소에서 가져오기 · 회사 복도').click();
  await expect(f('어디서 할지')).toHaveValue('회사 복도');
  await f('조절·중단·재확인 조건').fill('불편하면 중단하고 상담');
  await f('이 행동을 논의하는 이유').fill('퇴근 직후 실천 가능');
  page.once('dialog',dialog=>dialog.dismiss());
  await f('행동 이름').fill('다른 행동');
  await expect(f('비교할 운동 카드')).toHaveValue('walk');
  await expect(f('이 행동을 논의하는 이유')).toHaveValue('퇴근 직후 실천 가능');
  await expect(f('조절·중단·재확인 조건')).toHaveValue('불편하면 중단하고 상담');
  const top=async(name:string)=>f(name).evaluate(e=>e.getBoundingClientRect().top);
  expect(await top('비교할 운동 카드')).toBeLessThan(await top('행동 이름'));
  expect(await top('현장 수행 확인')).toBeGreaterThan(await top('조절·중단·재확인 조건'));
  await f('현장 수행 확인').fill('합성 확인');
  await f('선택 상태').selectOption('selected');
  await expect(f('현장 수행 확인')).toHaveValue('합성 확인');
  await f('행동에 드는 시간 (분)').fill('8');
  await expect(f('현장 수행 확인')).toHaveValue('');
  await expect(f('선택 상태')).toHaveValue('candidate');
});

test('면담 답변으로 활동 여건을 확인하고 안내 문구만 불러와도 현장 확인과 동의는 비어 있다',async({page})=>{
  await page.setViewportSize({width:820,height:1024});
  const f=(name:string)=>field(page,name),click=(name:string)=>by(page,name).click();
  await begin(page);await intro(page);await pane(page,'정보·측정');
  await click('회원 면담으로 바로 기록');
  await f('나이 (선택)').fill('46');
  await click('출퇴근 걷기');
  const save=page.getByRole('button',{name:/이 답변으로 활동 여건 확인/});
  await expect(save).toBeDisabled();
  await click('평지 보행 가능');
  await save.click();
  await click('회사 복도');
  await save.click();
  await click('현재 불편 없음 확인');
  await expect(by(page,'운동 제한 없음 확인')).toHaveAttribute('aria-pressed','false');
  await click('운동 제한 없음 확인');
  await click('항목별 출처와 상세 기록 열기');
  await expect(f('내용 · 활동·실천 여건')).toHaveValue('출퇴근 걷기. 평지 보행 가능. 회사 복도');
  await expect(f('출처 · 불편·건강 상태')).toHaveValue('회원 면담');
  await pane(page,'행동 선택');await click('운동 행동 직접 추가');
  await f('비교할 운동 카드').selectOption('walk');
  await click('가능한 장소에서 가져오기 · 회사 복도');
  await page.getByText('걷기 안내 문구 선택',{exact:true}).click();
  await click('이 문구로 작성하기');
  await expect(f('구체적인 시작 방법')).toHaveValue(/통행/);
  for(const label of ['현장 수행 확인','행동에 드는 시간 (분)','언제 시작할지'])await expect(f(label)).toHaveValue('');
  await expect(f('선택 상태')).toHaveValue('candidate');
  await pane(page,'검토 준비');await click('처음 질문을 방문자의 말로 기록');
  await expect(f('방문자가 말한 내용·질문 기회 기록')).toHaveValue(/어떤 점부터/);
});

for(const [button,label,other,unchanged] of [
  ['불편 증상 기록·정정','불편·건강 상태','담당자 운동 제한','not_applicable'],
  ['운동 제한 기록·정정','담당자 운동 제한','불편·건강 상태','confirmed']
]) test('면담 중 없음 답변을 번복하면 해당 확인만 해제한다 · '+label,async({page})=>{
  await begin(page);await pane(page,'정보·측정');
  await by(page,'회원 면담으로 바로 기록').click();
  await by(page,'현재 불편 없음 확인').click();
  await by(page,'운동 제한 없음 확인').click();
  await by(page,button).click();
  await expect(field(page,'확인 상태 · '+label)).toBeFocused();
  await expect(field(page,'확인 상태 · '+label)).toHaveValue('unknown');
  await expect(field(page,'출처 · '+label)).toHaveValue('');
  await expect(field(page,'확인 상태 · '+other)).toHaveValue(unchanged);
  await expect(by(page,'회원 면담으로 바로 기록')).toHaveCount(0);
});

for(const width of [390,820,1366])test(`${width}px 상담에서 걷기 선호를 직접 대조하고 수행과 합의를 다시 확인한 뒤 확정한다`,async({page})=>{
  await page.setViewportSize({width,height:850});
  const f=(label:string)=>field(page,label),click=(name:string)=>by(page,name).click();
  await begin(page);await intro(page);await pane(page,'정보·측정');
  await click('회원 면담으로 바로 기록');
  await f('나이 (선택)').fill('38');await f('가능 시간 (분)').fill('15');
  for(const answer of ['규칙적인 운동 없음','평지 보행 가능','공원','걷기 선호'])await click(answer);
  await page.getByRole('button',{name:/이 답변으로 활동 여건 확인/}).click();
  const apply=by(page,'걷기 선호 · 이번 상담에 적용');
  await expect(apply).toBeVisible();
  await click('현재 불편 없음 확인');await click('운동 제한 없음 확인');
  await pane(page,'행동 선택');await click('운동 행동 직접 추가');
  await f('비교할 운동 카드').selectOption('walk');
  await click('가능한 장소에서 가져오기 · 공원');
  await f('언제 시작할지').fill('오늘 점심 직후');
  await f('행동에 드는 시간 (분)').fill('10');
  await f('현장 수행 확인').fill('평지 보행 확인');
  await f('선택 상태').selectOption('selected');
  await notes(page);await click('현재 상담 내용 검토');
  await expect(by(page,'방문자 안내문 확정')).toBeDisabled();
  await click('운동 선호와 제외 확인');
  await expect(page.getByRole('region',{name:'운동 선호와 제외'})).toBeFocused();
  await apply.click();
  await expect(apply).toHaveCount(0);
  await pane(page,'행동 선택');
  await expect(f('현장 수행 확인')).toHaveValue('');
  await expect(f('선택 상태')).toHaveValue('candidate');
  await expect(f('행동에 드는 시간 (분)')).toHaveValue('10');
  await page.getByText('걷기 안내 문구 선택',{exact:true}).click();
  await click('이 문구로 작성하기');
  await f('현장 수행 확인').fill('평지 보행 재확인');
  await f('선택 상태').selectOption('selected');
  await notes(page);await finish(page);
  await expect(f('방문자용 확정 안내문')).toContainText('10분');
});

test('상담에서 입력 중인 제외 기간은 적용 또는 취소하기 전에 저장이나 방문자 전환으로 잃지 않는다',async({page})=>{
  await begin(page);await pane(page,'정보·측정');
  await by(page,'회원 면담으로 바로 기록').click();
  await field(page,'현재 활동 직접 기록').fill('이번 주 걷기 제외');
  const section=page.getByRole('region',{name:'운동 선호와 제외'});
  const start=section.getByLabel('적용 시작일');
  await start.fill('2027-01-04');
  await section.getByLabel('적용 종료일').fill('2027-01-10');
  await expect(by(page,'이 작업 자동 저장 켜기')).toBeDisabled();
  for(const name of ['이 기기에 저장','시작 화면으로','다음 방문자 시작','현재 상담 내용 검토']){
    if(name==='현재 상담 내용 검토')await pane(page,'검토 준비');
    await by(page,name).click();
    await expect(section.getByText('입력한 조건을 적용하거나 취소한 뒤 진행하세요.')).toBeFocused();
    await expect(start).toHaveValue('2027-01-04');
  }
  await by(page,'걷기 제외 · 지정 기간 적용').click();
  await expect(section).toContainText('2027-01-04 ~ 2027-01-10');
  await expect(by(page,'이 작업 자동 저장 켜기')).toBeEnabled();
  await by(page,'연결 해제').click();
  await start.fill('2027-01-06');
  await by(page,'날짜 선택 취소').click();
  await expect(start).toHaveValue('');
  await by(page,'시작 화면으로').click();
  await expect(by(page,'현재 상담 유지')).toBeVisible();
});

test('면담에서 건강 관련 메모를 선호로 승인하지 않고 원래 기록으로 돌아간다',async({page})=>{
  await begin(page);await pane(page,'정보·측정');
  await by(page,'회원 면담으로 바로 기록').click();
  await field(page,'현재 활동 직접 기록').fill('무릎 통증으로 걷기 제외');
  const group=page.getByRole('region',{name:'운동 선호와 제외'});
  await expect(group.getByText(/이번 상담에 적용/)).toHaveCount(0);
  await group.getByText('원문 수정',{exact:true}).click();
  await expect(field(page,'현재 활동')).toBeFocused();
  await group.getByText('건강·운동 제한 확인',{exact:true}).click();
  await expect(field(page,'확인 상태 · 불편·건강 상태')).toBeFocused();
});

test('면담의 걷기 상한과 전체 가능 시간을 구분한 채 8분 걷기를 확정한다',async({page})=>{
  const f=(label:string)=>field(page,label),click=(name:string)=>by(page,name).click();
  await begin(page);await intro(page);await pane(page,'정보·측정');
  await click('회원 면담으로 바로 기록');
  await f('나이 (선택)').fill('41');await f('가능 시간 (분)').fill('20');
  await f('현재 활동 직접 기록').fill('걷기 10분 이내');
  await click('운동 처음');await click('집');
  await page.getByRole('button',{name:/이 답변으로 활동 여건 확인/}).click();
  await click('현재 불편 없음 확인');await click('운동 제한 없음 확인');
  await pane(page,'행동 선택');await click('운동 행동 직접 추가');
  await f('비교할 운동 카드').selectOption('walk');
  await click('가능한 장소에서 가져오기 · 집');
  await f('언제 시작할지').fill('오늘 점심 직후');
  await page.getByText('걷기 안내 문구 선택',{exact:true}).click();
  await click('이 문구로 작성하기');
  await f('행동에 드는 시간 (분)').fill('8');
  await f('현장 수행 확인').fill('복도에서 걷기와 멈추기 확인');
  await f('선택 상태').selectOption('selected');
  await notes(page);await finish(page);
  await expect(f('방문자용 확정 안내문')).toContainText('8분');
});

test('면담 장소에서 운동을 고른 뒤 합의 시간이 바뀌면 현장 확인 후에만 바로 선택한다',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-21T02:10:54+09:00'));
  await page.setViewportSize({width:820,height:1024});
  const f=(label:string)=>field(page,label),click=(name:string)=>by(page,name).click();
  const agree=by(page,'합의한 행동으로 선택하고 검토 준비');
  await begin(page);await intro(page);await pane(page,'정보·측정');
  await click('회원 면담으로 바로 기록');
  await f('나이 (선택)').fill('46');await f('가능 시간 (분)').fill('12');
  await f('현재 활동 직접 기록').fill('출근하는 날 버스 두 정거장 걷기');
  await f('운동 경험 직접 기록').fill('주말 탁구');
  await f('가능한 장소 직접 기록').fill('시청 지하 연결 통로');
  await page.getByRole('button',{name:/이 답변으로 활동 여건 확인/}).click();
  await click('현재 불편 없음 확인');
  await expect(f('이 장소에서 할 운동 추가')).toHaveCount(0);
  await click('운동 제한 없음 확인');
  await f('이 장소에서 할 운동 추가').selectOption('walk');
  await expect(f('어디서 할지')).toHaveValue('시청 지하 연결 통로');
  await expect(f('선택 상태')).toHaveValue('candidate');
  await f('언제 시작할지').fill('야간 근무 직후');
  await page.getByText('걷기 안내 문구 선택',{exact:true}).click();
  await click('이 문구로 작성하기');
  await f('행동에 드는 시간 (분)').fill('10');
  await f('현장 수행 확인').fill('대화하며 걷기 확인');
  await expect(agree).toBeVisible();
  await f('행동에 드는 시간 (분)').fill('7');
  await expect(agree).toHaveCount(0);
  await f('현장 수행 확인').fill('통로에서 멈춰 쉬기와 걷기를 다시 확인');
  await agree.click();
  await expect(f('오늘 상담의 요점')).toBeVisible();
  await notes(page);await finish(page);
  await expectRevisedWalk(f('방문자용 확정 안내문'),10,7);
});

test('비운동 확인 행동은 안내 유형을 골라야 선택 가능하며 보류 이유를 유지한다', async ({page})=>{
  await begin(page);
  await intro(page);
  await pane(page,'행동 선택');
  await by(page,'비운동 확인 행동 추가').click();
  const status=field(page,'선택 상태');
  const selected=status.locator('option[value="selected"]');
  await expect(selected).toBeDisabled();
  await field(page,'안내 유형').selectOption('measurement');
  await expect(selected).toBeEnabled();
  await status.selectOption('held');
  const reason=field(page,'보류 이유와 필요한 확인');
  await reason.fill('측정 조건 확인 필요');
  await status.selectOption('candidate');
  await expect(reason).toHaveCount(0);
  await status.selectOption('held');
  await expect(reason).toHaveValue('측정 조건 확인 필요');
});

// Local, synthetic, paired UI evaluation. No live notes, stored profiles or hosted endpoints.
const {writeFileSync} = require('node:fs')
const assert = require('node:assert/strict')

const cases = [
  ['moderate', 2, '평소에 걷고 있어요. WHO 성인 중강도 유산소 활동 시간은 몇 분인가요?', ['who-moderate']],
  ['vigorous', 2, '실내에서 운동해요. WHO 성인 고강도 유산소 활동은 일주일에 몇 분인가요?', ['who-vigorous']],
  ['strength', 1, 'WHO 성인 근력운동은 주당 며칠을 권고하나요?', ['who-strength-days']],
  ['rest', 1, '국내 성인의 같은 부위 근력운동 사이 휴식일은 며칠인가요?', ['kr-rest-days']],
  ['range', 1, '성인 유산소 권고 시간은?', ['kr-moderate','who-moderate','kr-vigorous','who-vigorous']],
  ['follow', 1, '상담 후 다음 약속에는 뭘 살펴보죠?', ['visit-follow']],
  ['barrier', 1, '운동 상담에서 고비를 넘기는 방법은?', ['plan-barrier']],
  ['habit', 1, '운동 상담에서 실천이 작심삼일이 될 때는?', ['plan-barrier']],
  ['interval', 1, '근육을 키울 때 세트 사이 숨 돌릴 시간을 어떻게 보나요?', ['rt-rest-growth']],
  ['cancel', null, 'WHO 성인 고강도 유산소 활동은 일주일에 몇 분인가요? 이 질문은 취소할게요.', []],
  ['permission', null, '제가 근력운동을 해도 되나요?', []],
  ['pain', null, '통증이 있어요. WHO 성인 중강도 유산소 권고 시간은?', []],
  ['multiple', null, '성인 유산소 권고 시간은? 근력운동은 며칠인가요?', []],
  ['unit', null, '하루 기준으로 볼게요. WHO 성인 중강도 유산소 권고 시간은?', []],
]
const screens = [[1366,920],[834,1112],[390,844]]
const check = '개인에게 맞는 목표는 현재 활동량과 운동 제한을 담당자와 확인한 뒤 정하세요.'
const model = 'qwen3:4b-instruct-2507-q4_K_M'
const elapsed = start => Math.round(performance.now()-start)
function origin(port='8002') {
  assert(/^[1-9]\d{0,4}$/.test(port) && +port<=65535)
  return 'http://127.0.0.1:'+port
}

// Observe both rejections even when closing the context after a failed click.
async function downloadPdf(page,press) {
  const [download] = await Promise.all([page.waitForEvent('download'), press()])
  assert.equal(await download.failure(),null)
}

async function run(browser, url, catalogue, arm, [id,index,note,expected], [width,height], round, now) {
  const ai = arm==='agent'
  const touch = width<1100
  const page = await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,serviceWorkers:'block'})
  const row = {id,arm,width,round,expected,hits:[],status:'error',requests:0,searchMs:null,questionMatch:index?false:null,
    actions:0,fields:0,characters:0,corrections:0,missing:0}
  let failed = false, withheld = false
  let start, search, guide
  page.setDefaultTimeout(6500)
  page.on('pageerror',()=>{failed=true})
  page.on('request',req=>{if(req.url()===url+'/api/v1/consultation/agent')row.requests++})
  page.on('response',res=>{
    if(res.url()===url+'/api/v1/consultation/agent' && res.status()===422) withheld=true
    else if(res.url().startsWith(url+'/api/') && !res.ok())failed=true
  })
  page.on('requestfailed',req=>{if(req.url().startsWith(url+'/api/'))failed=true})
  const dialog = page.getByRole('dialog')
  const field = name=>page.getByLabel(name,{exact:true})
  const button = (name,scope=page)=>scope.getByRole('button',{name,exact:true})
  async function click(loc) {
    if(touch) await loc.tap()
    else await loc.click()
    row.actions++
  }
  async function fill(name,text) {
    await field(name).fill(text)
    row.fields++
    const n = [...text].length
    row.characters+=n
    if(round) await new Promise(resolve=>setTimeout(resolve,n*30))
  }
  try {
    await page.route('**/*',route=>new URL(route.request().url()).origin===url ? route.continue() : route.abort())
    await page.clock.setFixedTime(now)
    await page.goto(url+'/?view=tools')
    await button('메모로 상담 시작').waitFor()
    start = performance.now()
    await click(button('메모로 상담 시작'))
    await fill('회원이 한 말',note)
    await click(button('현재 운동 조절',dialog))
    if(!ai)await click(button('AI · 원문 인용 · 문헌 근거',dialog))
    const panel = dialog.getByLabel(ai?'AI 질문과 근거':'문헌 검토',{exact:true})
    const ask = button(ai?'AI로 질문과 근거 찾기':'이 질문의 근거 찾기',panel)
    const question = index ? note.split(/(?<=[.!?]) +/)[index-1] : null
    if(await ask.isVisible()){
      search = performance.now()
      await click(ask)
      await button(ai?'AI로 다시 찾기':'근거 다시 찾기',panel).waitFor({timeout:32000})
      row.searchMs = elapsed(search)
      const message = await panel.getByRole('status').innerText()
      assert(!/로컬 AI나|시간이 초과|판본|확인 기한|불러오지 못/.test(message))
      const source = panel.locator(ai?':scope > strong':':scope > p:first-of-type')
      if(index)row.questionMatch = await source.count()===1 &&
        (await source.textContent())===(ai?'원문 질문 · ':'')+question
      for(const hit of await panel.locator('article').all()){
        const text = await hit.locator(ai?':scope > p':':scope > strong').textContent()
        const url = await hit.getByRole('link').getAttribute('href')
        const matches = catalogue.filter(r=>r.url===url && (ai?r.short:r.full)===text)
        assert.equal(matches.length,1)
        row.hits.push(matches[0].id)
      }
      row.status = row.hits.length?'returned':withheld?'policy_hold':'held'
    } else row.status='unavailable'
    if(round){
      assert.deepEqual([...row.hits].sort(),[...expected].sort())
      await click(button(ai?'질문과 일반 지침을 초안으로':'답변과 확인 방법 가져오기',panel))
      const statement = catalogue.find(r=>r.id===expected[0]).short
      for(const [name,value] of [['회원의 질문',question],['상담 요점','일반 기준입니다. '+statement],['먼저 확인할 내용',check]]){
        const old = await field(name).inputValue()
        if(!old)row.missing++
        if(old!==value){
          await fill(name,value)
          row.corrections++
          assert.equal(await field(name).inputValue(),value)
        }
      }
      await click(dialog.getByRole('checkbox'))
      await click(button('실천 미정 · 설명 안내 검토'))
      await fill('방문자가 말한 내용·질문 기회 기록','합성 내부 기록')
      await fill('확인 상담자','합성 상담자')
      await click(button('현재 상담 내용 검토'))
      const confirm = button('확인하고 안내문 확정')
      if(await confirm.isVisible())await click(confirm)
      else {
        await click(page.getByRole('checkbox',{name:/상담자로서 요점/}))
        await click(button('방문자 안내문 확정'))
      }
      guide = await field('방문자용 확정 안내문').innerText()
      assert(guide.includes(statement) && guide.includes(check) && guide.includes(question))
      assert(!/합성 내부|@v1|https?:/.test(guide))
      await downloadPdf(page,()=>click(button('PDF 파일 받기')))
      await click(button('전달 기록으로 이동'))
      await click(button('상담자가 PDF 전달'))
      await click(button('실제 전달 확인 기록'))
      await button('안내문 1판 · 전달 확인').waitFor()
      row.status='completed'
    }
    assert(!failed)
  } catch(error) {
    row.status='error'
    console.error(id,arm,width,round,error.name,error.stack.split('\n').find(line=>line.includes('at run ('))?.split(':').slice(-2).join(':'))
  } finally {
    if(start)row.totalMs = elapsed(start)
    if(search && row.searchMs===null)row.searchMs=elapsed(search)
    await page.close()
  }
  return {row,guide}
}

async function main([output,manualPort,agentPort]) {
  assert(output,'provide a new result file')
  const urls = {manual:origin(manualPort),agent:origin(agentPort)}
  const {example} = await import('../tools/literature.mjs')
  const library = await (await fetch(urls.agent+'/api/v1/consultation/library',{redirect:'error'})).json()
  const catalogue = library.rows.filter(r=>!r.conflict).map(r=>{
    const full = example(r)
    return {id:r.id,url:r.url,full,short:full.split(' [')[0]}
  })
  for(const [,,,expected] of cases)for(const id of expected)assert(catalogue.some(r=>r.id===id))
  const {chromium} = require('../frontend/node_modules/playwright')
  const browser = await chromium.launch({executablePath:process.env.AUDITOR_CHROME_PATH})
  const report = {model,chrome:browser.version(),node:process.version,msPerChar:30,rows:[]}
  try {
    async function pair(item,screen,round,reverse) {
      const results = []
      const now = new Date()
      for(const arm of reverse?['agent','manual']:['manual','agent']){
        const result = await run(browser,urls[arm],catalogue,arm,item,screen,round,now)
        results.push(result)
        report.rows.push(result.row)
      }
      if(round){
        const same = results.every(r=>r.row.status==='completed') && results[0].guide===results[1].guide
        for(const {row} of results)row.sameGuide=same
      }
      console.log(item[0],screen[0],round,results.map(({row})=>[row.arm,row.status,row.hits,row.totalMs]))
    }
    for(const arm of ['manual','agent']){
      const {row} = await run(browser,urls[arm],catalogue,arm,cases[0],screens[0],0,new Date())
      assert.equal(row.status,'returned','warmup failed for '+arm)
    }
    for(const [i,item] of cases.entries())await pair(item,screens[0],0,i%2)
    for(const round of [1,2])for(const [i,screen] of screens.entries())
      for(const [j,item] of cases.slice(0,2).entries())await pair(item,screen,round,(round+i+j)%2)
    writeFileSync(output,JSON.stringify(report).replaceAll('{"id":','\n  {"id":')+'\n',{flag:'wx'})
    if(report.rows.some(r=>r.status==='error'||r.sameGuide===false))process.exitCode=1
  } finally {
    await browser.close()
  }
}
module.exports = {downloadPdf}
if(require.main===module)main(process.argv.slice(2)).catch(error=>{console.error(error.name,'evaluation stopped'); process.exitCode=1})

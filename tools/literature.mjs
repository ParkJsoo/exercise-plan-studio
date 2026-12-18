// Literal, whole-line claim grammars for knowledge v1. Never infer a claim
// from its citation alone. A new paraphrase requires review of its conditions.
const wording = {
  'kr-moderate': '국내 만 19~64세 성인의 중강도 유산소 활동 권고 범위는 주 {v}~{u}분이다',
  'kr-vigorous': '국내 만 19~64세 성인의 고강도 유산소 활동 권고 범위는 주 {v}~{u}분이다',
  'kr-combination': '국내 만 19~64세 성인의 주간 중·고강도 유산소 활동을 합산할 때 고강도 1분을 중강도 {v}분으로 환산한다',
  'kr-strength-days': '국내 만 19~64세 성인의 근력운동 권고 빈도는 주 {v}일 이상이다',
  'kr-strength-reps': '국내 만 19~64세 성인의 근력운동 예시에서 한 세트의 반복 수는 {v}~{u}회다',
  'kr-rest-days': '국내 만 19~64세 성인은 같은 부위의 근력운동 사이에 {v}일 이상 쉰다',
  'kr-sitting': '국내 만 19~64세 성인은 앉아 있는 시간을 신체활동으로 대체하도록 권고한다',
  'who-moderate': 'WHO의 만 18~64세 성인 중강도 유산소 활동 권고 범위는 주 {v}~{u}분이다',
  'who-vigorous': 'WHO의 만 18~64세 성인 고강도 유산소 활동 권고 범위는 주 {v}~{u}분이다',
  'who-strength-days': 'WHO는 만 18~64세 성인에게 주요 근육군의 중강도 이상 근력운동을 주 {v}일 이상 권고한다',
  'who-extra': 'WHO는 만 18~64세 성인의 추가 이득을 위해 중강도 유산소 활동을 주 {v}분 초과로 늘리는 것을 조건부로 권고한다',
  'who-start': 'WHO는 만 18~64세 성인이 적은 활동량으로 시작해 점차 늘리도록 안내한다',
  'rt-strength': '건강한 성인에서 저항운동은 하지 않은 경우보다 근력을 개선했다',
  'rt-strength-load': '건강한 성인의 근력 향상에 1RM의 {v}% 이상인 고부하 저항운동이 유리했다',
  'rt-strength-order': '건강한 성인에서 같은 운동을 세션 끝보다 앞에 배치하는 것이 해당 동작의 근력 향상에 유리했다',
  'rt-strength-equipment': '건강한 성인에서 자유 중량과 머신 간 근력 향상 차이는 명확하지 않았다',
  'rt-growth': '건강한 성인에서 저항운동은 하지 않은 경우보다 근육 크기를 늘렸다',
  'rt-growth-volume': '건강한 성인의 근비대에 근육군별 주 {v}세트 이상의 저항운동이 더 적은 세트보다 유리했다',
  'rt-growth-failure': '건강한 성인에서 실패 지점까지 훈련했을 때의 추가 근비대 이득은 명확하지 않았다',
  'rt-growth-frequency': '건강한 성인에서 총량이 같을 때 빈도를 높여 얻는 추가 근비대 이득은 명확하지 않았다',
  'rt-power-load': '건강한 성인의 순발력 향상에 1RM의 {v}~{u}%인 저항운동이 유리했다',
  'rt-balance': '건강한 성인에서 저항운동은 하지 않은 경우보다 균형을 개선했다',
  'rt-balance-method': '건강한 성인의 균형 향상에 가장 좋은 저항운동 방식을 고르기에는 근거가 부족하다',
  'network-strength': '지역사회 성인을 선별한 네트워크 메타분석에서 고부하 저항운동 조건들이 근력 향상 상위에 있었다',
  'network-growth': '지역사회 성인을 선별한 네트워크 메타분석에서 다중 세트 저항운동 조건들이 근비대 상위에 있었다',
  'rt-rest-growth': '건강한 성인에서 세트 사이의 긴 휴식이 짧은 휴식보다 근비대에 조금 유리할 가능성이 있지만 90초 초과의 추가 이득은 불확실하다',
  'visit-context': '영국 일차의료에서 활동 지침에 미달하는 만 19세 이상 성인에게 조언할 때 현재 활동과 수행 능력, 건강 상태를 고려한다',
  'visit-priorities': '영국 일차의료에서 활동 지침에 미달하는 만 19세 이상 성인의 목표와 실천 장벽에 맞춰 조언한다',
  'visit-local': '영국 일차의료에서 활동 지침에 미달하는 만 19세 이상 성인에게 필요에 맞는 지역 활동 정보를 제공한다',
  'visit-writing': '영국 일차의료에서 활동 지침에 미달하는 만 19세 이상 성인과 논의한 목표와 조언을 글로 전달하는 것을 고려한다',
  'visit-record': '영국 일차의료에서 활동 지침에 미달하는 만 19세 이상 성인과 상담한 결과를 기록한다',
  'visit-follow': '영국 일차의료에서 활동 지침에 미달하는 만 19세 이상 성인과 이후 접점이 있을 때 진행 상황을 확인한다',
  'plan-agreement': '만 16세 이상을 위한 건강 행동 변화 중재에서 목표를 당사자와 함께 정한다',
  'plan-steps': '만 16세 이상을 위한 건강 행동 변화 중재에서 먼저 실천할 행동을 당사자와 함께 정한다',
  'plan-barrier': '만 16세 이상을 위한 건강 행동 변화 중재에서 실천이 중단될 상황에 대한 대처 방법을 논의한다',
}

for (const [id, contact, method, conclusion] of [
  ['care-overall', '전체 중재', '측정 방법을 합친', '연구 간 이질성이 컸다'],
  ['care-device', '전체 중재', '기기로 측정한', '차이가 명확하지 않았다'],
  ['brief-device', '30분 이내 1회 상담', '기기로 측정한', '연구 한 건에서 차이가 명확하지 않았다'],
  ['brief-report', '30분 이내 1회 상담', '자기보고로 측정한', '차이가 명확하지 않았다'],
]) {
  wording[id] = '성인 일차의료 연구에서 보건의료인이 제공하거나 촉진한 유산소 중심 신체활동 중재 중 ' + contact + '에서 ' + method +
    ' 중고강도 활동 시간의 통상진료 또는 신체활동 중재가 없는 대조군 대비 평균 차이는 주 {v}분(95% 신뢰구간 {lo}~{hi}분)이었고 ' + conclusion
}

const slots = {v: 'value', u: 'upper_value', lo: 'ci_low', hi: 'ci_high'}
const numeric = /\{(v|u|lo|hi)\}/g
// Normalize only variants that preserve the entire statement.
function normalize(text) {
  return text.trim().replace(/[ \t]+/g, ' ').replace(/([다요])\.$/, '$1')
    .replace(/입니다$/, '이다').replace(/합니다$/, '한다').replace(/했습니다$/, '했다')
    .replace(/았습니다$/, '았다').replace(/었습니다$/, '었다')
    .replace(/([0-9]) *[~–∼] *(?=-?[0-9])/g, '$1~')
    .replace(/([0-9]) (세|일|분|회|세트|%)/g, '$1$2')
    .replace(/주당 ?(?=[0-9])/g, '주 ').replace(/주(?=[0-9])/g, '주 ')
    .replace(/만(?=[0-9])/g, '만 ')
    .replace('유산소 신체활동', '유산소 활동')
    .replace(/^(만 16세 이상)(?:에서|을 대상으로) 건강 행동을 바꿀 때는 /, '$1 대상의 건강 행동 변화 중재에서는 ')
    .replace('목표를 같이 정한다', '목표를 함께 정한다')
    .replace(/^저항운동을 (?:안 한|하지 않은) 건강한 성인보다 저항운동을 한 건강한 성인(?:에서|의) 근력이 더 (?:늘었다|향상됐다)$/,
      '건강한 성인에서 저항운동을 한 집단이 하지 않은 집단보다 근력이 더 향상됐다')
}
const literal = text => text.replace(/[.*+?^$()|[\]\\]/g, '\\$&')

// Each alternative retains the population, comparison and degree of certainty.
const variants = {
  'kr-moderate': '국내 만 19~64세 성인에게 권장되는 중강도 유산소 활동은 주 {v}~{u}분이다',
  'kr-vigorous': '국내 만 19~64세 성인에게 권장되는 고강도 유산소 활동은 주 {v}~{u}분이다',
  'kr-strength-days': '국내 지침은 만 19~64세 성인에게 주 {v}일 이상 근력운동을 권고한다',
  'who-moderate': 'WHO는 만 18~64세 성인에게 주 {v}~{u}분의 중강도 유산소 활동을 권고한다',
  'who-vigorous': 'WHO는 만 18~64세 성인에게 주 {v}~{u}분의 고강도 유산소 활동을 권고한다',
  'rt-strength': '건강한 성인에서 저항운동을 한 집단이 하지 않은 집단보다 근력이 더 향상됐다',
  'rt-growth-frequency': '건강한 성인의 저항운동 총량이 같을 때 빈도를 높인 집단의 추가 근비대 효과는 명확하지 않았다',
  'plan-agreement': '만 16세 이상 대상의 건강 행동 변화 중재에서는 당사자와 목표를 함께 정한다',
}

export function reference(row) {
  return '[' + row.source_id + '/' + row.id + '@v1]'
}

export function example(row) {
  if (row.conflict) return null
  return wording[row.id].replace(numeric, (_, key) => row[slots[key]]) + '. ' + reference(row)
}

// Only classify a known change of meaning when the entire surrounding
// sentence is accounted for. An unrecognised extension always needs review.
const changes = [
  ['주 ', '하루 ', 'period'],
  ['분이다', '시간이다', 'unit'],
  ['일 이상', '회 이상', 'unit'],
  ['일 이상', '일 이하', 'operator'],
  ['세트 이상', '세트 미만', 'operator'],
  ['% 이상', '% 미만', 'operator'],
  ['분 초과', '분 이상', 'operator'],
  ['조건부로 권고한다', '필수로 권고한다', 'certainty'],
  ['유리했다', '불리했다', 'direction'],
  ['개선했다', '개선하지 않았다', 'direction'],
  ['향상됐다', '감소했다', 'direction'],
  ['권고한다', '권고하지 않는다', 'direction'],
  ['늘렸다', '줄였다', 'direction'],
  ['함께 정한다', '함께 정하지 않는다', 'direction'],
  ['고려한다', '고려하지 않는다', 'direction'],
  ['기록한다', '기록하지 않는다', 'direction'],
  ['명확하지 않았다', '명확했다', 'certainty'],
  ['불확실하다', '확실하다', 'certainty'],
  ['총량이 같을 때', '총량이 다를 때', 'comparison'],
  ['기기로 측정한', '자기보고로 측정한', 'measurement'],
  ['자기보고로 측정한', '기기로 측정한', 'measurement'],
  ['전체 중재', '30분 이내 1회 상담', 'contact'],
  ['30분 이내 1회 상담', '전체 중재', 'contact'],
  ['30분 이내 1회 상담', '60분 이내 1회 상담', 'contact'],
  ['중강도 유산소', '고강도 유산소', 'intervention'],
  ['고강도 유산소', '중강도 유산소', 'intervention'],
  ['건강한 성인', '재활 환자', 'population'],
  ['건강한 성인', '청소년', 'population'],
  ['지역사회 성인을 선별한', '운동선수를 선별한', 'population'],
  ['영국 일차의료', '국내 체육시설', 'setting'],
  ['성인 일차의료', '소아 일차의료', 'population'],
]

// Recognize common Korean guideline constructions. Capture the stated
// source, population, activity, period and amount independently of the citation.
// Keep full-line anchors so a second assertion cannot ride on a valid range.
function guideline(text, row) {
  if (row.domain !== 'activity') return null
  const normalized = text
    .replace(/([0-9]+)세부터 (?:만 )?([0-9]+)세까지/g, '$1~$2세')
    .replace(/([0-9]+)분(?:부터|에서) ([0-9]+)분(?:까지)?/g, '$1~$2분')
    .replace(/([0-9]) *- *(?=[0-9]+(?:분|세))/g, '$1~')
    .replace(/유산소 (?:운동|신체활동)/, '유산소 활동')
    .replace(/(?:일주일에|매주|한 주에|주당) /, '주 ')
    .replace(/(?:하루에|매일) /, '하루 ')
    .replace(/이틀/, '2일')
    .replace(/권장/, '권고')
    .replace(/(?:해요|합니다)$/, '한다')
  const head = normalized.match(/^(국내|한국|WHO|세계보건기구)(?:의| 지침상| 지침은|는|의 지침은)? 만 ([0-9]+)~([0-9]+)세(?: 성인)?(?:의|에게는|에게|은|는|이라면|라면)? (.+)$/)
  if (!head) return null
  const [, name, start, end, body] = head
  const source = ['국내', '한국'].includes(name) ? 'kr' : 'who'
  if (source !== row.source_id) return ['insufficient', 'citation']
  if (Number(start) > Number(end)) return ['insufficient', 'age']
  if (Number(start) < row.age_min || Number(end) > row.age_max) return ['out_of_scope', 'age']
  if (Number(start) !== row.age_min || Number(end) !== row.age_max) return ['insufficient', 'age']

  const range = body.match(/^(중강도|고강도) 유산소 활동(?:의)? (?:권고 (?:범위는|시간은|활동량은)|권고량은) (주|하루) ([0-9]+)~([0-9]+)(분|시간)이다$/)
    || body.match(/^(중강도|고강도) 유산소 활동(?:은|을) (주|하루) ([0-9]+)~([0-9]+)(분|시간)(?:으로|씩|을)? 권고한다$/)
  if (range && row.outcome === 'weekly-activity') {
    const [, intensity, period, low, high, unit] = range
    if (row.intervention !== (intensity === '중강도' ? 'aerobic-moderate' : 'aerobic-vigorous'))
      return ['insufficient', 'intervention']
    if (period !== '주') return ['contradicted', 'period']
    if (unit !== '분') return ['contradicted', 'unit']
    if (Number(low) !== row.value || Number(high) !== row.upper_value) return ['contradicted', 'value']
    return ['supported', 'match']
  }
  const days = body.match(/^근력운동 권고 빈도는 (주|하루) ([0-9]+)(일|회) (이상|이하|초과|미만)이다$/)
    || body.match(/^근력운동(?:은|을) (주|하루) ([0-9]+)(일|회) (이상|이하|초과|미만)을? 권고한다$/)
  if (days && row.id === 'kr-strength-days') {
    const [, period, value, unit, operator] = days
    if (period !== '주') return ['contradicted', 'period']
    if (unit !== '일') return ['contradicted', 'unit']
    // Distinct days are integers. More than one day means at least two days.
    if (operator === '초과' && Number(value) + 1 === row.value) return ['supported', 'match']
    if (operator !== '이상') return ['contradicted', 'operator']
    if (Number(value) !== row.value) return ['contradicted', 'value']
    return ['supported', 'match']
  }
  return null
}

function compare(text, row) {
  for (const template of [wording[row.id], variants[row.id]]) {
    if (!template) continue
    const result = compareForm(text, row, template)
    if (result) return result
  }
  return guideline(text, row) || ['insufficient', 'wording']
}

function compareForm(text, row, template) {
  const expected = template.replace(numeric, (_, key) => row[slots[key]])
  if (text === expected) return ['supported', 'match']
  for (const [from, to, reason] of changes) {
    if (!expected.includes(from) || text !== expected.replace(from, to)) continue
    if (['population', 'setting'].includes(reason)) return ['out_of_scope', reason]
    if (['intervention', 'contact', 'measurement', 'comparison'].includes(reason))
      return ['insufficient', reason]
    return ['contradicted', reason]
  }
  const range = /만 ([0-9]+)~([0-9]+)세/
  if (range.test(expected) && range.test(text) && text.replace(range, '#') === expected.replace(range, '#')) {
    const [, start, end] = text.match(range).map(Number)
    if (start <= end && (start < row.age_min || end > row.age_max)) return ['out_of_scope', 'age']
    return ['insufficient', 'age']
  }
  const parts = template.split(numeric)
  const pattern = parts.map((part, i) => i % 2 ? '(-?[0-9]+(?:\\.[0-9]+)?)' : literal(part)).join('')
  const match = text.match(new RegExp('^' + pattern + '$'))
  if (match) {
    let rounded = false
    for (let i = 1; i < match.length; i++) {
      const key = parts[2 * i - 1]
      const actual = match[i].replace(/^(-?)0+(?=[0-9])/, '$1').replace(/(\.[0-9]*?)0+$/, '$1').replace(/\.$/, '')
      if (actual === String(row[slots[key]])) continue
      // This study also reports a rounded estimate in its abstract.
      if (row.id === 'care-overall' && key === 'v' && actual === '14') {
        rounded = true
        continue
      }
      return ['contradicted', key === 'hi' || key === 'lo' ? 'interval' : 'value']
    }
    return rounded ? ['insufficient', 'precision'] : ['supported', 'match']
  }
  return null
}

export const labels = {
  supported: '지지', contradicted: '반박', insufficient: '정보 부족',
  out_of_scope: '적용 범위 밖', held: '보류', separate: '별도 확인',
}
export const reasons = {
  match: '인용한 자료의 대상과 등록된 주장에 부합합니다.',
  wording: '문장 전체를 대조할 수 없습니다. 조건과 부정 표현을 포함해 원문과 대조하세요.',
  missing: '유효한 인용이 없습니다. 한 줄에 주장 하나와 인용 하나를 적으세요.',
  edition: '등록된 판본과 다릅니다. 출처 대장과 판본을 다시 확인하세요.',
  source: '등록되지 않은 출처입니다.', claim: '이 출처에 연결된 주장을 찾지 못했습니다.',
  citation: '주장과 출처가 서로 다릅니다.', conflict: '같은 문헌 안의 두 표기가 일치하지 않습니다.',
  hold: '정정 내용을 대조할 때까지 보류합니다.', withdrawn: '철회된 자료입니다.',
  abstract: '초록만 확보한 자료입니다.', age: '연령 범위를 확인하세요.',
  age_unknown: '자료에 공통 연령 경계가 명시되지 않았습니다.',
  population: '인용한 자료가 다룬 대상과 다릅니다.', setting: '연구 환경과 다릅니다.',
  comparison: '비교 조건이 달라 이 결과를 적용할 수 없습니다.',
  measurement: '측정 방법이 다릅니다.', intervention: '활동 강도 또는 중재가 다릅니다.',
  contact: '상담 횟수 또는 시간 조건이 다릅니다.', period: '집계 기간이 다릅니다.',
  precision: '초록의 반올림 표기와 결과 절의 정밀도를 구분하세요.',
  value: '인용한 수치가 다릅니다.', interval: '신뢰구간이 다릅니다.', operator: '경계 포함 여부나 방향이 다릅니다.',
  unit: '단위가 다릅니다.', direction: '결론의 방향이 다릅니다.', certainty: '근거의 확실성 또는 권고 강도가 다릅니다.',
  note: '회원 발언과 선호는 상담 원문에서 확인하세요.', local: '운영처나 해당 규정에서 확인하세요.',
  decision: '운동 허가·개인 처방·진단·합의는 담당자와 당사자가 확인해야 합니다.',
}

function checkLine(line, rows, sources, age, scope) {
  const suffix = line.match(/\[([a-z][a-z0-9-]*)\/([a-z][a-z0-9-]*)@(v[0-9]+)\]$/)
  const text = normalize(suffix ? line.slice(0, suffix.index) : line)
  if (/^(회원 발언|회원 사실|선호|과거 발언)[:：]/.test(text)) return ['separate', 'note']
  if (/^(시설 운영|경기 규정)[:：]/.test(text)) return ['separate', 'local']
  if (/^(운동 허가|진단|합의|개인 처방)[:：]|운동을? ?허가|운동해도 (된다|됩니다)|합의했다|승인했다/.test(text))
    return ['separate', 'decision']
  if (!suffix || !text || /[\[\]]/.test(text)) return ['insufficient', 'missing']
  const [, sourceId, id, edition] = suffix
  const source = sources.get(sourceId)
  if (!source) return ['insufficient', 'source']
  if (source.status !== 'catalogued') return ['held', source.status, [], source]
  if (edition !== 'v1') return ['held', 'edition', [], source]
  if (source.material === 'abstract') return ['insufficient', 'abstract', [], source]
  const row = rows.get(id)
  if (!row) return ['insufficient', 'claim', [], source]
  if (row.source_id !== sourceId) return ['insufficient', 'citation', [], source]
  if (row.conflict) {
    const others = [...rows.values()].filter(r => r !== row && r.conflict === row.conflict)
    return ['held', 'conflict', [row, ...others], source]
  }
  if (scope && row.scope !== scope) return ['out_of_scope', 'population', [row], source]
  if (age !== null) {
    if (row.age_min === null) return ['insufficient', 'age_unknown', [row], source]
    if (age < row.age_min || (row.age_max !== null && age > row.age_max))
      return ['out_of_scope', 'age', [row], source]
  }
  return [...compare(text, row), [row], source]
}

export function check(lib, {answer, age = null, scope = null}) {
  const rows = new Map(lib.rows.map(r => [r.id, r]))
  const sources = new Map(lib.sources.map(s => [s.id, s]))
  if (age !== null && (!Number.isSafeInteger(age) || age < 0)) throw Error('만 나이를 정수로 입력하세요.')
  if (scope !== null && scope !== 'rehabilitation' && !lib.rows.some(r => r.scope === scope))
    throw Error('대상 코드를 확인하세요.')
  if (typeof answer !== 'string' || !answer.trim() || new TextEncoder().encode(answer).length > 100000)
    throw Error('검사할 문장을 입력하세요. 최대 100,000바이트입니다.')
  const lines = answer.split(/\r\n?|\n/)
  if (lines.at(-1) === '') lines.pop()
  if (lines.length > 200 || lines.some(line => line.length > 1500)) throw Error('최대 200줄, 한 줄 1,500자입니다.')
  const results = []
  const counts = Object.fromEntries(Object.keys(labels).map(key => [key, 0]))
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue
    const [verdict, reason, evidence = [], source = null] = checkLine(line.trim(), rows, sources, age, scope)
    counts[verdict]++
    results.push({line: i + 1, verdict, reason, message: reasons[reason], source, evidence})
  }
  return {snapshot: lib.snapshot, age, scope, counts, results}
}

if (typeof process !== 'undefined' && typeof window === 'undefined' && process.argv[1] &&
    import.meta.url === process.getBuiltinModule('url').pathToFileURL(process.argv[1]).href) {
  const {readFileSync} = process.getBuiltinModule('fs')
  const [lib, request] = JSON.parse(readFileSync(0, 'utf8'))
  process.stdout.write(JSON.stringify(check(lib, request)))
}

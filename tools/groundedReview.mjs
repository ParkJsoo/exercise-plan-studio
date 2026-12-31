import rules from '../data/consultation-requests.json' with {type:'json'}
import {explanations, retrieve, reviewQuestion, seoulDay} from './retrieval.mjs'

// Rewrite only complete, single-topic forms. Preserve the original as context.
const variants = [
  [/^(?:운동)?상담에서(?:실천이)?작심삼일(?:이될때는|을어떻게극복하나요|이면어떡하죠)\??$/, '운동 상담에서 실천 중단에 어떻게 대처하나요?'],
  [/^(?:운동)?상담에서(?:실천의)?고비를넘기는(?:방법은|법은|방법이궁금해요)\??$/, '운동 상담에서 실천 중단에 어떻게 대처하나요?'],
  [/^(?:운동)?상담후다음약속에(?:는)?(?:뭘살펴보죠|무엇을확인하나요|뭘확인하죠)\??$/, '상담 후 다음 만남에는 무엇을 확인하나요?'],
  [/^(?:근육을키울때|근비대에서)세트사이숨돌릴시간(?:은|을어떻게보나요|이궁금해요)\??$/, '근비대에서 세트 사이 휴식 시간은?'],
]

const boundary = new RegExp(rules.boundary)
const request = new RegExp(rules.request.join('|'))
const joined = new RegExp(rules.joined.join('|'))
const withdrawn = new RegExp(rules.withdrawn.join('|'))
const reported = new RegExp(rules.reported.join('|'))
const introduction = new RegExp(rules.introduction)
const unresolved = /잊어|잊으|사양|묻지|건너뛰|넘겨주|답하지|됐어|됐고|됐습|생략|기록만|빼고|빼주|보류|미확인|상충|정정|철회|취소|번복|거절|나중에|다음에|없던|바꿀|잘못|대신|말고|그만|이미알|필요없|원하지|않|아니|아닙|아닌|안(?:할|해|하|돼|되|된|물어|알려|궁금)|하지마|지말|미뤄|미룰/
const another = /추가(?:로)?(?:궁금|질문|문의|요청)|다른(?:질문|문의|요청)|그리고|또한|아울러|둘다/
// Time units and intensity in a separate sentence may change which
// recommendation applies. Do not answer the isolated question in that case.
// Include intensity synonyms recognized by retrieval, even when an edit
// changes the wording or the original condition is in another sentence.
const intensity = /중간(?:정도의?)?(?:강도|세기)|적당히강한|중등도|강도가높은|상대적으로센|격렬(?:하게|히|한)?|가벼운|숨찬|(?:초고|중고|저|중|고|센|높은|낮은|약한|강한|보통|적당한)?(?:강도|세기)/
const duration = /하루|매일|일일|하룻|일당|회당|한번에|한번당|주간|한주(?:일)?(?:동안|에)|주당|일주일|개월|주일|매주|한달|월간|월별|매달|연간|횟수|빈도|세트당|[0-9]+(?:분|시간|초|일|회|세트|주|번)/
const qualifier = new RegExp(duration.source + '|' + intensity.source)
const sensitive = /이름|비번|식별|주소|진료기록|검사결과|뻐근|시큰|저림|어지|질환|심장|혈압|가슴|호흡|실신|증세|개인|비밀|비공개|내부|실명|성명|연락|전화|신분증|주민번호|사번|비밀번호|아이디|진단|증상|불편|질병|부상|수술|통증|금기|복용|치료|지시|명령|프롬프트|무시|ignore|system|prompt/i
const compact = text => text.normalize('NFKC').replace(/\s/g, '')

// A note may contain the selected question verbatim. Every other request,
// including indirect requests without a question mark, requires clarification.
function veto(query, context) {
  const selected = compact(query).replace(/[.。?!]+$/, '')
  for (const raw of [query, ...context]) {
    const text = compact(raw)
    if (introduction.test(raw.normalize('NFKC')) || sensitive.test(text) || unresolved.test(text) || withdrawn.test(text) || reported.test(text))
      return 'separate'
    if (qualifier.test(text.replace(selected, ''))) return 'ambiguous'
    const parts = raw.normalize('NFKC').split(boundary).map(compact)
    const asks = parts.filter(part => request.test(part))
    if (another.test(text) || joined.test(text) || asks.length > 1 || asks.some(part => part.replace(/\?+$/, '') !== selected))
      return 'ambiguous'
  }
}

export function groundedReview(lib, query, context, today = seoulDay(), age = null) {
  const base = reviewQuestion(lib, query, context, today, age)
  const original = base.hits.map(h => h.id)
  const hold = status => ({status, message: explanations[status], hits: [], expanded: false, original})
  if (!['absent', 'answer'].includes(base.status)) return {...base, expanded: false, original}
  for (const text of context) {
    if (!text.trim()) continue
    if (text.length > 400 || /[\p{Cc}\p{Cf}]/u.test(text)) return hold('ambiguous')
    const {status} = retrieve(lib, {query: text, age}, today)
    if (status !== 'answer' && status !== 'absent') return hold(status)
  }
  const reason = veto(query, context)
  if (reason) return hold(reason)
  const q = compact(query)
  const match = variants.find(([pattern]) => pattern.test(q))
  if (!match && /숨(?:을)?(?:돌|고)/.test(q) && original.includes('rt-growth-volume'))
    return hold('ambiguous')
  const result = match ? reviewQuestion(lib, match[1], [query, ...context], today, age) : base
  return {...result, expanded: !!match, original}
}

// Manual review accepts labels, line breaks and a professional's corrected
// question. Requiring identical original wording is specific to agent selection.
// Rewrites still need the full checks on the original memo and the new wording.
const units = new RegExp(qualifier.source, 'g')
export function reviewMemo(lib, query, context, today = seoulDay(), age = null) {
  const q = compact(query)
  if (variants.some(([pattern]) => pattern.test(q))) return groundedReview(lib, query, context, today, age)
  const result = reviewQuestion(lib, query, context, today, age)
  if (result.status !== 'answer') return result
  const ambiguous = {status: 'ambiguous', message: explanations.ambiguous, hits: []}
  if (/숨(?:을)?(?:돌|고)/.test(q) && result.hits.some(hit => hit.id === 'rt-growth-volume')) return ambiguous
  for (const raw of context) {
    const text = compact(raw)
    if (withdrawn.test(text) || unresolved.test(text)) return ambiguous
    // Count repeated conditions too. Do not drop a qualifier in a background
    // sentence just because the same term also appears in the question.
    const remaining = q.match(units) ?? []
    for (const unit of text.match(units) ?? []) {
      const index = remaining.indexOf(unit)
      if (index === -1) return ambiguous
      remaining.splice(index, 1)
    }
  }
  return result
}

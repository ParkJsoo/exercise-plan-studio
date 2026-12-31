import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {explanations, retrieve, reviewQuestion, seoulDay} from './retrieval.mjs'

// Rewrite only complete, single-topic forms. Preserve the original as context.
const variants = [
  [/^(?:운동)?상담에서(?:실천이)?작심삼일(?:이될때는|을어떻게극복하나요|이면어떡하죠)\??$/, '운동 상담에서 실천 중단에 어떻게 대처하나요?'],
  [/^(?:운동)?상담에서(?:실천의)?고비를넘기는(?:방법은|법은|방법이궁금해요)\??$/, '운동 상담에서 실천 중단에 어떻게 대처하나요?'],
  [/^(?:운동)?상담후다음약속에(?:는)?(?:뭘살펴보죠|무엇을확인하나요|뭘확인하죠)\??$/, '상담 후 다음 만남에는 무엇을 확인하나요?'],
  [/^(?:근육을키울때|근비대에서)세트사이숨돌릴시간(?:은|을어떻게보나요|이궁금해요)\??$/, '근비대에서 세트 사이 휴식 시간은?'],
]

export function lookup(lib, {query, context = [], age = null}, today = seoulDay()) {
  const base = reviewQuestion(lib, query, context, today, age)
  const hold = status => ({status, message: explanations[status], passages: [], expanded: false,
    original: base.hits.map(h => h.id), checked: today, registry: lib.snapshot.registry})
  let match
  if (['absent', 'answer'].includes(base.status)) {
    for (const text of context) {
      const {status} = retrieve(lib, {query: text, age}, today)
      if (status !== 'answer' && status !== 'absent') return hold(status)
    }
    const compact = query.normalize('NFKC').replaceAll(/\s/g, '')
    match = variants.find(([pattern]) => pattern.test(compact))
    if (!match && /숨(?:을)?(?:돌|고)/.test(compact) &&
        base.hits.some(h => h.id === 'rt-growth-volume')) return hold('ambiguous')
  }
  const result = match ? reviewQuestion(lib, match[1], [query, ...context], today, age) : base
  const passages = result.hits.map(({id, sentence, source_id, version, location, url, exclusion}) =>
    ({id, sentence, source_id, version, location, url, exclusion}))
  return {status: result.status, message: result.message, passages, expanded: !!match,
    original: base.hits.map(h => h.id), checked: today, registry: lib.snapshot.registry}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [lib, request] = JSON.parse(readFileSync(0, 'utf8'))
  process.stdout.write(JSON.stringify(lookup(lib, request)))
}

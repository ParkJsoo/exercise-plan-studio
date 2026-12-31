import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {seoulDay} from './retrieval.mjs'
import {groundedReview} from './groundedReview.mjs'

export function lookup(lib, {query, context = [], age = null}, today = seoulDay()) {
  const result = groundedReview(lib, query, context, today, age)
  const passages = result.hits.map(({id, sentence, source_id, version, location, url, exclusion}) =>
    ({id, sentence, source_id, version, location, url, exclusion}))
  return {status: result.status, message: result.message, passages, expanded: result.expanded,
    original: result.original, checked: today, registry: lib.snapshot.registry}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [lib, request] = JSON.parse(readFileSync(0, 'utf8'))
  process.stdout.write(JSON.stringify(lookup(lib, request)))
}

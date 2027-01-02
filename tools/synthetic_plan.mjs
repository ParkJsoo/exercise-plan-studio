// One isolated Node process. Resolve the app's extensionless TypeScript imports.
import {registerHooks} from 'node:module'
registerHooks({resolve(specifier, context, next) {
  if (context.parentURL?.endsWith('.ts') && specifier.startsWith('.') && !specifier.endsWith('.ts'))
    return next(specifier + '.ts', context)
  return next(specifier, context)
}})
const {generatePlan} = await import('../frontend/src/studio/plan/generate.ts')
const {reviewPlan} = await import('../frontend/src/studio/plan/review.ts')
const {blankMember} = await import('../frontend/src/studio/plan/member.ts')
const {sessionMinutes} = await import('../frontend/src/studio/plan/timing.ts')

// Fixed synthetic profile. Never infer facts or clearance from a model response.
const fact = {status:'confirmed', source:'합성 면담', confirmedAt:'2026-12-14'}
const member = {...blankMember(), age:37, goal:'strength', experience:'맨몸 운동 경험', activity:'일상 산책',
  daysPerWeek:2, minutes:45, equipment:['맨몸','자전거'],
  health:{...fact, value:'합성 사례에서 현재 불편 없음 확인'}, information:{...fact, value:'면담 내용 확인'},
  restrictions:{...fact, status:'not_applicable', value:''},
  trainingProfile:{aerobicCardId:null, maxAerobicMinutes:null, maxResistanceSets:null, familiarResistanceIds:[]}}
const plan = generatePlan(member, '2026-12-16', 1)
const {findings, policyVersion} = reviewPlan(member, plan)
const blocked = findings.some(f => f.blocking)
const sessions = blocked ? [] : plan.sessions.map(s => ({
  date:s.date, minutes:sessionMinutes(s), exercises:s.exercises.map(ex => ex.name),
}))
process.stdout.write(JSON.stringify({blocked, policyVersion, sessions,
  checks:findings.map(({blocking,title}) => ({blocking,title}))}))

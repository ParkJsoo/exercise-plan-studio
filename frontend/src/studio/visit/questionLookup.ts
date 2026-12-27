import { signals } from './interview/extract';
import { needsIndividualReview } from './restrictions';
import type { VisitDraft } from './types';

// Routing only. The catalogue, not this hint, decides what can be shown.
export function generalQuestion(text:string){
  const q=text.trim().replace(/\s/g,'');
  return q.length<=400 && /[?？]$|인가요|일까요|알려주세요|궁금/.test(q) &&
    /who|acsm|nice|지침|가이드라인|논문|연구|문헌|권장|권고|근거|일반성인/i.test(q) &&
    !/요금|회비|운영시간|대여|수강|신청|등록|제가|저는|제게|나에게|싶|해도|가능한가/.test(q);
}

export function lookupContext(d:VisitDraft,ageBand:string,notes:string[]){
  const m=d.member;
  // An age band can only narrow the search. Never infer an exact age.
  const context=[m.age!=null?m.age+'세':ageBand,d.reason,d.question,d.preference,d.place,
    m.information.value,m.activity,m.experience,d.summary,d.publicFacts??'',d.nextCheck,d.teachBack,...notes]
    .filter(Boolean);
  if(d.handoff.active || m.information.status==='conflict' || needsIndividualReview(d) ||
    d.actions.some(a=>a.kind==='exercise' && (a.status==='held' || a.status==='declined')) ||
    context.some(text=>{const flag=signals(text);return flag.safety || flag.privateNote || flag.hold;}))return;
  return context;
}

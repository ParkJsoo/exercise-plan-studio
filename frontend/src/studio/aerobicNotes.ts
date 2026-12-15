import { rehabNoteFields, normalizeDenial, restrictionText, restrictionClauses, walkingCue } from './restrictionNotes';
import type { Exercise, Member } from './model';

type Scope='walk'|'cycle'|'all';
type Boundary={kind:'ban'} | {kind:'unclear'} | {kind:'cap';minutes:number;strict:boolean};
type Note={scope:Scope;source:string;field:string;boundary:Boundary};
const labels={walk:'걷기',cycle:'고정식 자전거',all:'유산소'};

// A limit may veto a conflicting dose. It never inserts an exercise or grants permission.
function boundaryOf(text:string):Boundary|undefined {
  if (/^(?:은|는|을|를|운동|사용|실시|타기|:)*(?:절대|당분간|일단)?(?:금지|불가|불허|제외|중단|중지|(?:타|하|걷|실시하|사용하)지(?:말|마|않))/.test(text))
    return {kind:'ban'};
  if (/고정(?!식)|단축금지|시간변경금지|(?:분|초)(?:은|는|을|를)?유지/.test(text)) return {kind:'unclear'};
  // Keep historical durations and a prohibition on *increasing* time distinct from an exercise ban.
  if (/금지|불가|불허|제외/.test(text) && !/연장|추가|증량|시간변경|늘리|초과|이상/.test(text)) return {kind:'unclear'};
  if (!/최대|상한|이내|이하|미만|까지만|넘기지|넘지|피하|피할|피해|하지마|타지마|하지말|타지말|(?:초과|이상).*(?:금지|불가|불허)|제한|분까지|초까지|분만|초만|시간까지|[≤<]/.test(text)) return;
  if (/^(?:은|는|시간|운동|:)*(?:제한(?:사항)?(?:이)?없|연장제한)/.test(text) && !/\d/.test(text)) return;
  const match=text.match(/^(?:은|는|을|를|운동|시간|타기|회차당|회당|한회차에|한번에|:|총|합계|1회당)*(최대|상한:?|≤|<)?(\d+(?:\.\d+)?)분(?:(\d+(?:\.\d+)?)초)?(이내|이하|까지(?:만)?|만|(?:초과|이상)(?:은|는)?(?:금지|불가|불허)|미만|제한)?(?:입니다|입니다만|으로|로|제한합니다|합니다)?$/);
  if (!match || (!match[1] && !match[4])) return {kind:'unclear'};
  const minutes=Number(match[2])+Number(match[3]??0)/60;
  if (!Number.isFinite(minutes) || Number(match[3]??0)>=60) return {kind:'unclear'};
  return {kind:'cap',minutes,strict:match[1]==='<' || match[4]==='미만' || !!match[4]?.startsWith('이상')};
}

export function aerobicNotes(member:Member):Note[] {
  const notes:Note[]=[];
  const fields=[['기본 정보·환경',member.information.value],['현재 활동',member.activity],['운동 경험',member.experience],
    ['건강 확인',member.health.value],['운동 제한',member.restrictions.value],...rehabNoteFields(member)];
  for (const [field,value] of fields) {
    for (const {source,nonBan,past} of restrictionClauses(value)) {
      if (nonBan) continue;
      const text=normalizeDenial(restrictionText(source.replace(/[０-９]/g,d=>String(d.charCodeAt(0)-0xff10)).replace(/(\d)\s+(?=\d)/g,'$1?').replaceAll('：',':')));
      const names=[...text.matchAll(/걷기|보행|걷는|걸을때|산책|(?:고정식|실내)?자전거|사이클|유산소/g)];
      // A shared predicate can refer to several activities or their combined duration.
      // Do not grant each activity a separate allowance.
      const prefix=text.slice(0,names[0]?.index).match(/(?:최대|상한|금지|불가|제외|≤|<|\d+(?:\.\d+)?분(?:까지|이내|이하|미만|초과|이상|만|제한)).*$/)?.[0];
      const clauses=names.map((name,i)=>text.slice(name.index!+name[0].length,names[i+1]?.index));
      const boundaries=clauses.map((clause,i)=>i===0 && prefix
        ? boundaryOf(prefix.replace(/:$/,'')+clause) ?? {kind:'unclear' as const} : boundaryOf(clause));
      const shared=names.length>1 && boundaries.some(Boolean) &&
        (clauses.slice(0,-1).some(c=>/^(?:운동)?(?:은|는|와|과|및|또는|하고|이나|나|[,·/])?$/.test(c)) || /합해|합산|합계/.test(text));
      const observed=field==='재활 기능·동반 처치' &&
        /^(?:보행|걷기|산책)(?:은|는)?\d+(?:\.\d+)?(?:분|초|시간)이상가능(?:함|합니다)?$/.test(text);
      if (!observed && field.startsWith('재활 ') && walkingCue(text) && /\d+(?:분|초|시간)/.test(text) &&
          /최대|상한|제한|미만|이하|초과|이상|이내|까지|넘|[≤<]/.test(text) &&
          !names.some((name,i)=>walkingCue(name[0]) && boundaries[i])) {
        notes.push({source,field,boundary:{kind:'unclear'},scope:'walk'});
      }
      for (const [i,name] of names.entries()) {
        const boundary=shared || (past && boundaries[i]?.kind==='ban') ? {kind:'unclear' as const} : boundaries[i];
        const scope=/자전거|사이클/.test(name[0])?'cycle':name[0]==='유산소'?'all':'walk';
        if (boundary) notes.push({source,field,boundary,scope});
      }
    }
  }
  return notes;
}

type Activity=Pick<Exercise,'name'|'cardId'|'equipment'|'kind'>;
type TimedActivity=Activity & Pick<Exercise,'id'|'minutes'|'sideDose'>;

export function matchesAerobicScope(scope:Scope,ex:Activity) {
  const name=ex.name.replace(/(\d)\s+(?=\d)/g,'$1?').replace(/\s/g,'');
  const walk=ex.cardId==='walk' || /걷기|보행|산책/.test(name);
  const cycle=ex.cardId==='cycle' || /자전거|사이클/.test(name) || ex.equipment==='자전거';
  return scope==='walk'?walk:scope==='cycle'?cycle:ex.kind==='aerobic' || walk || cycle;
}

export function visitNoteIssue(member:Member,date:string,activity:TimedActivity) {
  const notes=aerobicNotes(member).filter(note=>matchesAerobicScope(note.scope,activity));
  // A positive ceiling can be discussed before the visitor chooses a duration.
  const blocking=notes.filter(note=>activity.minutes!=null || note.boundary.kind!=='cap' || note.boundary.minutes<=0);
  const issue=aerobicNoteIssue(blocking,{date,exercises:[activity]});
  return {issue,hint:notes.map(note=>note.field+' “'+note.source+'”').join(' · ')};
}

export function aerobicNoteIssue(notes:Note[],session:{date:string;exercises:TimedActivity[]}) {
  for (const {source,boundary,scope,field} of notes) {
    const exercises=session.exercises.filter(ex=>matchesAerobicScope(scope,ex));
    if (!exercises.length) continue;
    const prefix=session.date+' · '+field+' “'+source+'” · ';
    const title=labels[scope];
    const exerciseId=exercises[0].id;
    if (boundary.kind==='ban')
      return {status:'conflict' as const,exerciseId,detail:prefix+title+' 금지 기록과 충돌합니다. 해당 운동을 제외하고 조건을 다시 확인하세요.'};
    if (boundary.kind==='unclear' || exercises.some(ex=>ex.kind!=='aerobic' || !ex.minutes || ex.minutes<0 || ex.sideDose))
      return {status:'unknown' as const,exerciseId,detail:prefix+title+' 제한의 적용 범위와 시간을 확인하세요. 회차당 상한은 운동명과 최대 시간을 분 단위로 구분해 적으세요.'};
    const total=exercises.reduce((sum,ex)=>sum+ex.minutes!,0);
    if (boundary.strict ? total>=boundary.minutes-1e-9 : total>boundary.minutes+1e-9)
      return {status:'conflict' as const,exerciseId,detail:prefix+title+' 회차 합계 '+Number(total.toFixed(6))+'분이 메모의 시간 제한과 충돌합니다. 실행량과 원문을 대조하세요.'};
  }
}

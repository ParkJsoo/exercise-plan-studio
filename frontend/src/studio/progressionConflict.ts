import { domeMentions } from './facility';
import { daysBetween } from './dates';
import { CARDS } from './plan/catalog';
import type { Exercise, Member, Plan, Session } from './plan/types';
import { matchesRecord, selectedRecords } from './resistanceDose';

const compact=(text:string)=>domeMentions(text.normalize('NFKC').replace(/\s/g,''));
// Require a direction attached to the quantity. A past observation, question
// or instruction to review a change does not prescribe it.
const amount=/(?<![\d.])(?:(\d+)세트(?:씩)?(?:[×xX*·,]|세트당)?(\d+)회|(\d+)세트|세트당(\d+)회)(?:씩)?(?:로|까지|만|을|를)?/g;
const increase=/^(?:(?:올리|늘리|높이)(?:세요|십시오)|올립니다|늘립니다|높입니다|(?:증량|증가|추가)(?:하세요|하십시오|합니다|해주세요)|올려주세요|늘려주세요)/;
const prescribe=/^(?:(?:진행|수행|실시|시행|반복|시작|변경|조정)?(?:하세요|하십시오|하시오|합니다|해주세요|해보세요)|바꾸세요)/;
function raiseLoad(text:string) {
  for(const m of text.matchAll(/(?:중량|무게|부하)(?:은|는|을|를)?((?:두|세|\d+(?:\.\d+)?)(?:배|kg|킬로그램|%|단계)(?:씩|로|만큼|까지|만)?)?(?:더)?/gi)) {
    const after=text.slice(m.index!+m[0].length);
    const context=text.slice(0,m.index).split(/[,，]/).at(-1)!;
    if (/(?:금지|제외|보류)(?:사항|항목|할동작)?:/.test(context)) continue;
    if(increase.test(after) || (m[1]?.includes('배') && prescribe.test(after)))return true;
    // Short load labels can be followed by a separate stop or monitoring
    // instruction. A comparison with a past value is not itself a past event.
    if (!m[1] || !/^(?:추가|증량|늘리기|높이기|올리기|증가)(?:$|(?:한?후|[,，(])(?:이후|통증|불편|이상|회복|반응|증상|상태))/.test(after)) continue;
    const subject=context.replace(/(?:지난(?:주|달|번|회차|수행|운동)|이전|직전|어제|기록)(?:수행)?(?:기록)?(?:보다|대비|에비해|와비교|과비교)/g,'');
    const period=subject.split(/확인후|다음주|이번주|다음회차|오늘/).at(-1)!;
    if (!/(?:지난|이전|예전|어제|과거|기록)/.test(period))return true;
  }
  return false;
}

// The response agreement includes the method and equipment. Only direct
// changes count here; a form cue or a numeric tempo alone has no baseline.
function changeMethod(text:string) {
  if (/(?:금지|제외|보류)(?:사항|항목|할동작)?:/.test(text))return false;
  const change=/(?:다른|새로운)(?:수행|운동|장비)?(?:방법|방식|자세|장비|설정|속도|템포)(?:로|으로)|(?:방법|방식|자세|장비(?:설정)?|속도|템포)(?:을|를|는|은)?(?:다르게|바꿔서?|(?:변경|교체)해서?)|(?:속도|템포)(?:을|를|는|은)?(두|세|\d+(?:\.\d+)?)배(?:로|만큼)?/g;
  for(const m of text.matchAll(change)) {
    if(Number(m[1])===1)continue;
    const tail=text.slice(m.index!+m[0].length)
      .replace(/(?<=진행|수행|실시|변경|교체)(?:한?후|한뒤|하고|,)[,]?(?:몸|운동중)?(?:상태|반응|통증|증상|이상|불편).*(?:확인|중단|점검|기록)(?:하세요|하십시오|합니다)?$/,'')
      .replace(/^(진행|실시|수행)하고$/,'$1');
    if(prescribe.test(tail) || increase.test(tail) || /^(?:바꾸세요|바꾸십시오|바꿉니다|주세요|줄이세요|낮추세요)$/.test(tail))return true;
    if(/^(?:진행|수행|실시|시행|반복|변경|늘리기|높이기|줄이기|낮추기)$/.test(tail) &&
      !/(?:지난|이전|저번|어제|예전|과거|기록)/.test(text.slice(0,m.index).split(/[,，]|다음회차|오늘|이번주/).at(-1)!
        .replace(/(?:지난(?:수행|번|주)|이전|직전)(?:수행)?(?:과|와|보다|대비)/g,'')))return true;
  }
  return /(?:방법|방식|자세|장비(?:설정)?|속도|템포)(?:을|를|는|은)?(?:바꾸세요|바꾸십시오|바꿉니다|(?:변경|교체)(?:하세요|하십시오|합니다))$/.test(text);
}

// Keep "2세트, 8회" together, but do not attribute another named
// movement's amount to the first subject of a coordinated sentence.
function separateSubjects(quote:string) {
  const parts:string[]=[];
  for (const part of quote.split(/(?=[,，])/)) {
    const after=compact(part.replace(/^[,，]/,'')).replace(/^(?:그리고|또한|또는|반면|대신|이어(?:서)?)/,'');
    const named=parts.length && CARDS.some(c=>{
      const name=compact(c.name);
      return after.startsWith(name) || after.startsWith(name.replace(/^(?:맨몸|머신)/,''));
    });
    if (!parts.length || named) parts.push(part.replace(/^[,，]/,''));
    else parts[parts.length-1]+=part;
  }
  // The final verb can govern both amounts. Keep the original quote for
  // display, and never extend a shared imperative to a past observation.
  const shared=parts.length>1 && compact(quote).match(/(?:세트|회)(?:씩)?(?:로|까지)?((?:진행|수행|실시|시행|반복)?(?:하세요|하십시오|하시오|합니다|해주세요))$/)?.[1];
  return parts.map(part=>{
    const text=compact(part);
    const implied=shared && /\d+(?:세트|회)(?:씩)?(?:로|까지)?$/.test(text) &&
      !/지난|과거|이전|기존|어제|기록|관찰|확인(?!(?:한)?후)/.test(text);
    return {quote:part.trim(),text:implied ? text+shared : text};
  });
}

function instructions(text:string) {
  const cue=/\d+세트|세트당\d+회|중량|무게|부하|방법|방식|자세|장비|설정|속도|템포/;
  if (!cue.test(compact(text))) return [];
  const active=text.replace(/[“"'‘][^“”"'‘’\r\n]+[”"'’]\s*(?:라는|라고|는|의)?\s*(?:지시|문구|안내|말)?\s*(?:은|는|을|를)?\s*(?:취소|보류|따르지|무시)/g,'');
  return active.split(/[\r\n;。!]|\.(?!\d)|(?<=[?？]|말고|대신)|(?<=진행하고|실시하고|수행하고)(?!\s*싶)|(?<=세요|합니다|십시오)[,，]/)
    .flatMap(separateSubjects)
    .filter(c=>!/[?？]|(?:세요|십시오|합니다)[”"’']?(?:라는|라고|는)(?:문구|지시|말|안내|기록|했)/.test(c.text) &&
      cue.test(c.text));
}

type Occurrence={session:Session; exercise:Exercise};
// Limit the comparison to actual occurrences of the agreed movement and
// equipment. A previous effort target is not the target for a future set.
export function progressionConflict(member:Member,plan:Plan):string|undefined {
  for(const row of selectedRecords(member)) {
    const card=CARDS.find(c=>c.id===row.cardId);
    if(!card)continue;
    const uses:Occurrence[]=plan.sessions.flatMap(session=>session.exercises
      .filter(ex=>matchesRecord(row,session,ex)).map(exercise=>({session,exercise})))
      .sort((a,b)=>a.session.date.localeCompare(b.session.date));
    if(!uses.length)continue;
    const label=compact(card.name);
    const alias=label.replace(/^(?:맨몸|머신)/,'');
    const onlyMovement=plan.sessions.every(s=>s.exercises.every(e=>e.kind!=='resistance' || matchesRecord(row,s,e)));
    const check=(field:string,value:string,source?:Session,requireName=false)=>{
      for(const {quote,text} of instructions(value)) {
        const other=CARDS.some(c=>c.id!==card.id && text.includes(compact(c.name)));
        const named=text.includes(label) || (!other && text.includes(alias));
        if((other || requireName) && !named)continue;
        if(!source && !named && !onlyMovement && !/모든|전체|모두|무조건/.test(text))continue;
        const week=text.match(/(\d+)주차(부터)?/);
        const next=/다음(?:회차|세션|운동일|번)/.test(text);
        const targets=week ? uses.filter(({session})=>{
          const n=Math.floor(daysBetween(plan.startDate,session.date)/7)+1;
          return week[2]?n>=Number(week[1]):n===Number(week[1]);
        }) : !source ? uses : next ? uses.filter(u=>u.session.date>source.date).slice(0,1)
          : uses.filter(u=>u.session===source);
        if(!targets.length)continue;
        const prefix=card.name+' · '+field+' “'+quote+'”';
        if(row.response?.sameLoad && raiseLoad(text))
          return prefix+' · 지난 수행과 같은 부하로 비교한 시작량입니다. 중량 변경 지시와 부하 조건을 다시 확인하세요.';
        if(row.response?.sameLoad && changeMethod(text))
          return prefix+' · 지난 수행과 같은 방법과 장비로 비교한 시작량입니다. 수행 조건 변경 지시와 분량을 다시 확인하세요.';
        for(const match of text.matchAll(amount)) {
          const tail=text.slice(match.index!+match[0].length);
          const after=tail.replace(/^더/,'');
          const raised=increase.test(after);
          if(!raised && !prescribe.test(after))continue;
          // "2세트를 추가" adds two sets; "2세트로 변경" sets a total.
          const extra=tail.startsWith('더') || (raised && !/(?:로|까지)$/.test(match[0]));
          const sets=match[1]??match[3], reps=match[2]??match[4];
          // A conditional reduction does not replace the scheduled amount.
          const conditional=/면|경우|발생시|불편시|통증시/.test(text.slice(0,match.index));
          const mismatch=targets.find(({exercise:e})=>{
            if(e.sets==null || e.reps==null)return false;
            if(extra)return Number(sets??0)>0 || Number(reps??0)>0;
            const s=Number(sets??e.sets),r=Number(reps??e.reps);
            return conditional ? s>e.sets || r>e.reps : s!==e.sets || r!==e.reps;
          });
          if(mismatch) {
            const {session,exercise}=mismatch;
            return prefix+' · '+session.date+' 실행표의 '+exercise.sets+'세트 × '+exercise.reps+'회와 다릅니다. 안내와 실행량을 대조하세요.';
          }
        }
      }
    };
    const progression=check('진행 안내',plan.progression);
    if(progression)return progression;
    for(const session of plan.sessions) {
      const use=uses.some(u=>u.session===session);
      const title=check(session.date+' 회차명',session.title,session,!use);
      if(title)return title;
      for(const e of session.exercises) {
        const own=uses.some(u=>u.exercise===e);
        for(const [field,value] of [['수행 설명',e.instructions],['부하',e.load],
            ['강도',e.intensity],['조절 안내',e.adjustment],['운동 목적',e.purpose]]) {
          const problem=check(session.date+' '+field,value,session,!own);
          if(problem)return problem;
        }
      }
    }
  }
}

import { matchesAerobicScope } from './aerobicNotes';
import { daysBetween } from './dates';
import type { Exercise, Plan, Session } from './plan/types';
import { secondsLabel } from './sideDose';
import { isoWeekday, weekdayNames } from './weekdays';

type Direction={field:string; quote:string; rows:Exercise[]} &
  ({minutes:number} | {sets?:number; reps?:number; restSeconds?:number});
const ordinals=['첫','둘째','셋째','넷째','다섯째','여섯째','일곱째','여덟째'];
const numbered=['첫','두','세','네','다섯','여섯','일곱','여덟'];

// Plan weeks start on the first plan date, including midweek starts.
export function inScope(prefix:string,plan:Plan,session:Session) {
  if (/(?:금지|보류|제외)(?:사항|목록|지시)?[:：]/.test(prefix))return false;
  if (/지난|저번|과거|이전|예전|어제|기록|예시|예를들어|검토|최대|최소|상한|하한|주당|(?<!\d)주간|합산/.test(prefix))return false;
  if (/경우|면|때|(?:불편|통증|증상|악화|피로|발생|가능|필요|있을|없을)시/.test(prefix))return false;
  if (/다음(?:회차|세션|주)|이번주|내일|오늘/.test(prefix))return false;
  const date=prefix.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  if(date && date!==session.date)return false;
  const monthDay=prefix.match(/(\d+)월(\d+)일/);
  if(monthDay && (Number(monthDay[1])!==Number(session.date.slice(5,7)) || Number(monthDay[2])!==Number(session.date.slice(8))))return false;
  const days=prefix.match(/[월화수목금토일]요일/g);
  if(days && !days.includes(weekdayNames[isoWeekday(session.date)-1]+'요일'))return false;
  const text=prefix.replace(/(첫|두|세|네|다섯|여섯|일곱|여덟)번째주차?/,(_,n)=>(numbered.indexOf(n)+1)+'주차')
    .replace(/(첫|둘째|셋째|넷째|다섯째|여섯째|일곱째|여덟째)주차?/,(_,n)=>(ordinals.indexOf(n)+1)+'주차');
  const week=text.match(/(?:(\d+)(?:주차?)?[~–-])?(\d+)주(차|째)?(부터|이후|까지|동안|간)?/);
  const n=Math.floor(daysBetween(plan.startDate,session.date)/7)+1;
  const slot=text.match(/(\d+)회차(부터|까지)?/);
  if(slot) {
    const prior=plan.sessions.filter(s=>s.date<session.date &&
      (!week || Math.floor(daysBetween(plan.startDate,s.date)/7)+1===n));
    const index=prior.length+1,target=Number(slot[1]);
    if(slot[2]==='부터'?index<target:slot[2]==='까지'?index>target:index!==target)return false;
  }
  if(!week)return true;
  const w=Number(week[2]);
  if(week[1])return n>=Number(week[1]) && n<=w;
  if(week[4]==='부터' || week[4]==='이후')return n>=w;
  if(week[4]==='까지' || (!week[3] && (week[4]==='간' || week[4]==='동안')))return n<=w;
  return n===w;
}

// Match a named activity with its own fixed duration. A cap, a prior result
// or a request to discuss a duration does not fix the planned dose.
const duration=/(걷기|산책|보행|(?:고정식|실내)?자전거|사이클|유산소)(?:운동|시간|타기|회차당|회당|매회|반드시|총|합계|:|은|는|을|를)*(\d+(?:\.\d+)?)분(?:(\d+)초)?(?:씩)?(?:으로|로|을|를|간)?(?:반드시|그대로)?/;
const command=/^(?:유지|고정|진행|실시|수행|시행|시작|변경|조정)?(?:하세요|하십시오|합니다|입니다|해주세요|한다|하시오)?$|^(?:유지|고정|실시|수행|진행)(?:한?(?:후|뒤)|하고(?!싶))/;

const past=/(?:했|됐|였|었|았)습니다|했어요|있었다|했다$/;
const instruction=(tail:string)=>command.test(tail) && !past.test(tail);

// Use the name in the table. Never infer a fixed dose from a movement
// purpose, a bare number, or a range.
const fixedSets=/^(?:은|는|을|를|:)?(?:회당|매회|반드시|총)?(?:(\d+)세트(?:씩)?(?:(?:[×xX*·]|세트당)?(\d+)회)?|세트당(\d+)회)(?!차)(?:씩)?(?:로|을|를|만)?(?:그대로)?/;

const restLabel=/^(?:은|는|의|:)?(?:세트(?:와세트)?(?:사이|간)(?:에는|에|의)?(?:휴식|쉬는시간)?|휴식)(?:시간)?(?:은|는|을|를|:)?(?:반드시)?/;
// A check or a next set AFTER a break still requires that break.
function restInstruction(tail:string) {
  const end=tail.replace(/\((?:통증|불편|증상)(?:발생)?시(?:즉시)?(?:운동)?중단(?:하세요)?\)$/,'');
  if(instruction(end) || /^(?:쉬세요|쉬십시오|쉽니다|쉬어주세요|휴식(?:하세요|합니다|하십시오)?)$/.test(end))return true;
  const next=end.match(/^(?:쉬고|쉰(?:후|뒤)|휴식(?:하고|한?(?:후|뒤)))(?:에)?(.*)$/)?.[1];
  return !!next && /^(?:다음세트[를을]?(?:진행|실시|수행|시작)|(?:몸)?(?:상태|통증|반응)(?:여부)?[를을]?(?:확인|기록|점검))(?:하세요|하십시오|합니다|해주세요)?$/.test(next);
}

// Require an inter-set label. Do not treat time spent on the movement
// or a transition to another exercise as a break.
function fixedRest(text:string) {
  const label=text.match(restLabel);
  if(!label)return;
  const tail=text.slice(label[0].length);
  const time=tail.match(/^(?:없(?:이|음)|(?:(\d+(?:\.\d+)?)분(?:(\d+(?:\.\d+)?)초)?|(\d+(?:\.\d+)?)초)(?:씩)?(?:만|간)?(?:으로|로|을|를)?)/);
  if(!time)return;
  if(!restInstruction(tail.slice(time[0].length)))return;
  const seconds=Number(time[1]??0)*60+Number(time[2]??time[3]??0);
  if(Number.isFinite(seconds))return seconds;
}

function fixedLift(text:string) {
  const dose=text.match(fixedSets);
  const tail=text.slice(dose?.[0].length??0);
  const rest=dose ? tail.replace(/^(?:(?:진행|실시|수행|유지)(?:하고|하며|한후|한뒤)?)?[·,;/]?/,'').replace(/^\((.*)\)$/,'$1') : tail;
  const restSeconds=fixedRest(rest);
  // A qualitative break after a separate set count does not erase it.
  const separateRest=/^(?:진행|실시|수행|유지)?[·,;/]/.test(tail) && restLabel.test(rest) && !past.test(rest) && !/하지|금지|보류|[?？]/.test(rest);
  if(restSeconds==null && (!dose || !(instruction(tail) || separateRest)))return;
  return {sets:dose?.[1]?Number(dose[1]):undefined,
    reps:dose?.[2]||dose?.[3]?Number(dose[2]??dose[3]):undefined,restSeconds};
}

const liftName=(e:Exercise)=>e.name.normalize('NFKC').replace(/\s/g,'');
const isLift=(e:Exercise)=>e.kind==='resistance' && !e.sideDose;
function resistanceDirection(names:string[],session:Session,text:string,owner?:Exercise) {
  for(const name of names) {
    const index=text.indexOf(name);
    if(index<0)continue;
    const dose=fixedLift(text.slice(index+name.length));
    if(!dose)continue;
    const rows=session.exercises.filter(e=>isLift(e) && liftName(e)===name);
    return {index,rows,...dose};
  }
  // A bare rest label on an exercise belongs only to that row. Never
  // infer a subject from another movement or a general plan note.
  if(owner && isLift(owner)) {
    const prefix=text.match(/^(?:(?:\d+주차?|다음주)(?:부터|까지|이후)?|\d+회차|[월화수목금토일]요일)*(?:에?[는은]?|:)(?=세트|휴식|\d+세트)/)?.[0];
    if(prefix==null)return;
    const dose=fixedLift(text.slice(prefix.length));
    if(dose?.restSeconds!=null) {
      const rows=session.exercises.includes(owner) ? [owner] : session.exercises.filter(e=>isLift(e) && liftName(e)===liftName(owner));
      return {index:prefix.length,rows,...dose};
    }
  }
}

export function scheduledDoses(plan:Plan,session:Session) {
  const directions:Direction[]=[];
  // Parse the scope even if this session lacks the first lift in a list.
  let names:string[]|undefined;
  function liftDirection(part:string,owner?:Exercise) {
    // A shorter custom name may be a suffix of a different exercise.
    names??=[...new Set(plan.sessions.flatMap(s=>s.exercises.filter(isLift).map(liftName)).filter(Boolean))]
      .sort((a,b)=>b.length-a.length);
    return resistanceDirection(names,session,part,owner);
  }
  const check=(field:string,value:string,owner?:Exercise,source?:Session)=>{
    const earlier=source && source!==session;
    if(earlier && (!/다음\s*주|\d+\s*주차/.test(value) || !/휴식|세트\s*(?:사이|간)/.test(value)))return;
    if(!/분|세트|휴식/.test(value))return;
    for(const quote of value.normalize('NFKC').split(/[\r\n。!]|\.(?!\d)|(?<!세트|회|씩);|;(?!\s*(?:휴식|세트\s*(?:사이|간)))/)) {
      const text=quote.replace(/(\d)\s+(?=\d)/g,'$1?').replace(/\s/g,'')
        .replace(/세트\((?:세트당)?(\d+회(?:씩)?)\)/g,'세트×$1')
        .replace(/세트,(?=(?:세트당)?\d+회(?!차))/g,'세트')
        .replace(/(?<=세트|회|회씩|세트씩|실시|진행|수행|유지),(?=휴식|세트(?:사이|간))/g,'·');
      // A second named movement inherits the first date unless a new one is given.
      let prefix='';
      for(const part of text.split(/(?<=분|초|세트|회|씩|세요|합니다|십시오|유지|고정|실시|진행|수행|시행),/)) {
        const match=part.match(duration);
        const lift=/세트|휴식/.test(part) && liftDirection(part,owner);
        if(!match && !lift)continue;
        const before=part.slice(0,match?.index??(lift?lift.index:0))
          .replace(/(첫|두|세|네|다섯|여섯|일곱|여덟)번째회차/,(_,n)=>(numbered.indexOf(n)+1)+'회차')
          .replace(/(첫|둘째|셋째|넷째|다섯째|여섯째|일곱째|여덟째)회차/,(_,n)=>(ordinals.indexOf(n)+1)+'회차');

        if(/주|\d+월|\d{4}-/.test(before))prefix='';
        else if(/요일|회차/.test(before))prefix=prefix.split(/[월화수목금토일]요일|\d+회차/)[0];
        const scopeText=prefix+before;
        if(!prefix || /요일|회차/.test(before))prefix=scopeText;
        if(earlier && (!lift || lift.restSeconds==null || !/다음주|\d+주차/.test(scopeText)))continue;
        // Only a dated row anchors "next week". A general plan note has no
        // such reference date, so leave its relative wording unresolved.
        const resolved=source && lift && lift.restSeconds!=null && scopeText.includes('다음주') ?
          scopeText.replace('다음주',(Math.floor(daysBetween(plan.startDate,source.date)/7)+2)+'주차') : scopeText;
        if(!inScope(resolved,plan,session))continue;
        if(lift && lift.rows.length)directions.push({field,quote:quote.trim(),rows:lift.rows,sets:lift.sets,reps:lift.reps,restSeconds:lift.restSeconds});
        if(earlier || !match || !instruction(part.slice(match.index!+match[0].length)))continue;
        const [,name,mins,secs]=match;
        const minutes=Number(mins)+Number(secs??0)/60;
        if(!Number.isFinite(minutes) || Number(secs??0)>=60)continue;
        const scope=name==='유산소'?'all':/자전거|사이클/.test(name)?'cycle':'walk';
        const rows=session.exercises.filter(e=>e.kind==='aerobic' && !e.sideDose && matchesAerobicScope(scope,e));
        if(rows.length)directions.push({field,quote:quote.trim(),minutes,rows});
      }
    }
  };
  check('진행 안내',plan.progression);
  function checkSession(s:Session) {
    const prefix=s===session?'':s.date+' ';
    check(prefix+'회차명',s.title,undefined,s);
    for(const e of s.exercises) {
      check(prefix+'수행 설명',e.instructions,e,s);
      check(prefix+'조절 안내',e.adjustment,e,s);
      check(prefix+'강도',e.intensity,e,s);
      check(prefix+'부하',e.load,e,s);
      check(prefix+'운동 목적',e.purpose,e,s);
    }
  }
  checkSession(session);
  for(const s of plan.sessions)if(s.date<session.date)checkSession(s);
  return directions;
}

export function scheduledDoseIssue(plan:Plan,session:Session) {
  for(const entry of scheduledDoses(plan,session)) {
    const {field,quote,rows}=entry;
    if(!('minutes' in entry)) {
      if(rows.some(e=>e.sets==null || e.reps==null))continue;
      const sets=rows.reduce((sum,e)=>sum+e.sets!,0);
      // The stored break is not performed for a single set.
      const rest=entry.restSeconds==null ? undefined : rows.find(e=>e.sets!>1 && e.restSeconds!=null && e.restSeconds!==entry.restSeconds);
      if(rest || (entry.sets!=null && entry.sets!==sets) || (entry.reps!=null && rows.some(e=>e.reps!==entry.reps)))
        return {exerciseId:(rest??rows[0]).id, resistance:true,
          detail:session.date+' · '+field+' “'+quote+'” · 실행표의 '+rows.map(e=>e.name+' '+e.sets+'세트 × '+e.reps+'회'+
            (rest && e.sets!>1 && e.restSeconds!=null?' · 세트 간 휴식 '+e.restSeconds+'초':'')).join(' · ')+'와 다릅니다. 안내와 운동량을 대조하세요.'};
      continue;
    }
    const {minutes}=entry;
    if(rows.some(e=>e.minutes==null))continue;
    const total=rows.reduce((sum,e)=>sum+e.minutes!,0);
    if(Math.abs(total-minutes)>1e-9) return {exerciseId:rows[0].id,
      detail:session.date+' · '+field+' “'+quote+'” · 실행표의 '+rows.map(e=>e.name).join('·')+' '+secondsLabel(Math.round(total*60))+'와 다릅니다. 안내와 운동 시간을 대조하세요.'};
  }
}

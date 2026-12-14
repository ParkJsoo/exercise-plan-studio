import { domeMentions } from './facility';
import { validDate } from './dates';
import { CARDS } from './plan/catalog';
import type { Plan, Session } from './plan/types';
import { isoWeekday, weekdayNames } from './weekdays';

// An explicit workout date names one occurrence. A range boundary, a
// checkpoint or a historical note does not require a session on that day.
const calendarDate=/(?<!\d)(?:(\d{4})-(\d{2})-(\d{2})(?!\d)|(?:(\d{4})년)?(\d{1,2})월(\d{1,2})일)(?:\(([월화수목금토일])(?:요일)?\)|([월화수목금토일])요일)?/g;
const action=/(?:실시|시행|진행|수행|반복|연습|시작|실천|유지|고정)(?:하세요|하십시오|하시오|합니다|한다|해주세요|해보세요|할것|하기|예정)?$|(?:세트|회|분|초|걷기|운동|자전거|스쿼트)(?:씩|간)?[을를]?(?:하세요|하십시오|합니다|해주세요|해보세요)$|(?:걸으|걸어보|걸어주)세요$/;
// A check or conditional stop after the workout still requires doing it.
// A report that the member already checked or stopped does not.
const followup=/(?<=실시|시행|진행|수행|반복|연습|시작|실천|유지|고정)(?:한?(?:후|뒤)에?|하고|하시고|한다음)[,·]?(?:몸|운동중|운동후|신체)?(?:상태|반응|통증|불편|증상|이상|피로|회복)/;
function workout(clause:string) {
  let text=domeMentions(clause);
  const boundary=text.search(followup);
  if (boundary>=0 && /(?:확인|점검|(?:시|면)(?:즉시)?(?:운동)?(?:중단|중지))$|(?:확인|점검|기록|중단|중지)(?:하세요|하십시오|하시오|해주세요|합니다)$/.test(text))
    text=text.slice(0,boundary);
  if (/^(?:부터|까지|이후|이전|전까지|후부터|사이(?!클)|~)/.test(text) || !action.test(text)) return false;
  if (/재확인|확인일|검사|상담|예약|측정|기록|관찰|검토|예시|예를들어|하지마|하지말|하지않|보류|금지|중단|제한/.test(text)) return false;
  return /걷기|산책|보행|걸으세요|걸어|자전거|사이클|유산소|운동|스쿼트/.test(text) ||
    CARDS.some(c=>text.includes(c.name.replace(/\s/g,'')));
}

function matchesDay(date:string,match:RegExpMatchArray) {
  const [,isoYear,isoMonth,isoDay,year,month,day,shortWeekday,weekday]=match;
  const md=(isoMonth??month.padStart(2,'0'))+'-'+(isoDay??day.padStart(2,'0'));
  const y=isoYear??year;
  const dayName=shortWeekday??weekday;
  return validDate(date) && date.endsWith(y?y+'-'+md:md) &&
    (!dayName || dayName===weekdayNames[isoWeekday(date)-1]);
}

export function scheduledDateIssues(plan:Plan) {
  const issues:{detail:string;sessionId?:string}[]=[];
  function check(field:string,value:string,session?:Session) {
    if (!/[0-9０-９]/.test(value)) return;
    const notes=value.normalize('NFKC')
      .replace(/[“"'‘][^“”"'‘’\r\n]+[”"'’]\s*(?:라는|라고|는|의|지시|문구|안내|취소|보류|따르지|무시)/g,'');
    for (const quote of notes.split(/[;。!\r\n]|\.(?!\d)|(?<=\?)|(?<=세요|합니다|십시오|실시|수행|진행|유지|고정),/)) {
      const text=quote.replace(/\s/g,'').replace(
        /((?:\d{4}년)?\d{1,2}월)(\d{1,2}일(?:(?:[,·]|과|와|및|그리고)\d{1,2}일)+)/g,
        (_,month,days:string)=>days.replace(/\d{1,2}일/g,day=>month+day));
      const dates=[...text.matchAll(calendarDate)];
      const between=(i:number)=>text.slice(dates[i].index!+dates[i][0].length,dates[i+1]?.index);
      // A final verb may apply to a chain of dated workouts.
      const directed:boolean[]=[];
      for(let i=dates.length-1;i>=0;i--) {
        let clause=between(i);
        if(directed[i+1]) {
          clause=clause.replace(/(?:하고|한뒤|한후),?$/,'')
            .replace(/(세트|회|분|초),$/,'$1실시');
        }
        directed[i]=workout(clause);
      }
      for (let i=0;i<dates.length;i++) {
        if (i && /^(?:[~∼〜–—-]|부터|에서)$/.test(between(i-1))) continue;
        const before=text.slice(dates[i-1]?.index??0,dates[i].index);
        // A list shares its final instruction. Both range boundaries and
        // unrelated preceding dates are excluded from that list.
        const first=i;
        while (i+1<dates.length && /^(?:[,·ㆍᆞ]|과|와|및|그리고)$/.test(between(i))) i++;
        const after=between(i);
        if (/지난|과거|어제|이전기록|예시|예를들어/.test(before) || !directed[i]) continue;
        const other=first!==i || /다음(?:운동일|회차|세션)|\d+회차/.test(before+after);
        const scope=session && !other?[session]:plan.sessions;
        for(const d of dates.slice(first,i+1)) {
          if(scope.some(s=>matchesDay(s.date,d))) continue;
          const location=session ? session.date+' 회차 · '+field : field;
          issues.push({sessionId:session?.id,detail:location+' “'+quote.trim()+
            '” · '+d[0]+' 지시와 회차 일정이 다릅니다. 운동일이나 문구를 수정하세요.'});
        }
      }
    }
  }
  check('진행 안내',plan.progression);
  for(const s of plan.sessions) {
    check('회차명',s.title,s);
    for(const e of s.exercises) {
      check('수행 설명',e.instructions,s);
      check('조절 안내',e.adjustment,s);
      check('운동 목적',e.purpose,s);
      check('강도',e.intensity,s);
      check('부하',e.load,s);
    }
  }
  return issues;
}

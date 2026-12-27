import { validDate } from './dates';
import { visitLoan } from './visitEquipment';
import { datedStart } from './visitDirections';
import { isoWeekday, weekdayNames } from './weekdays';
import { aerobicNoteIssue, aerobicNotes, matchesAerobicScope } from './aerobicNotes';
import type { VisitAction, VisitDraft, VisitFinding } from './visitModel';

export type SlotEntry = {
  action: VisitAction; location: string; minutes: number;
  kind: 'walk' | 'cycle' | 'aerobic' | 'other'; continuous: boolean;
};

function timeKey(text: string) {
  const compact = text.replace(/\s/g, '').replace(/(아침|점심|저녁)식사(?=전|후|뒤)/, '$1')
    .replace(/(아침|점심|저녁|식사|출근|퇴근)(후|뒤)에?$/, '$1후');
  const clock = /^(오전|오후)?(\d{1,2})(?::([0-5]\d)|시(?:([0-5]?\d)분|(반))?)에?$/.exec(compact);
  if (!clock) return compact;
  const hour = Number(clock[2]);
  if (clock[1] ? hour < 1 || hour > 12 : hour > 23) return compact;
  const h = clock[1] ? hour % 12 + (clock[1] === '오후' ? 12 : 0) : hour;
  return h + ':' + String(Number(clock[3] ?? clock[4] ?? (clock[5] ? 30 : 0))).padStart(2,'0');
}

// Expand only explicit days. A shared Thursday must not merge Monday and Friday.
function schedule(value: string) {
  const text = value.normalize('NFKC').replace(/\s/g,'').replace(/[.。!]+$/, '');
  const match = /^(?:매주)?(매일|[월화수목금토일](?:요일)?(?:[,·ㆍᆞ/와과]?[월화수목금토일](?:요일)?)*)(?=$|아침|점심|저녁|식사|오전|오후|출근|퇴근|기상|취침|\d)/.exec(text);
  const days = match?.[1] === '매일' ? '월화수목금토일' : match?.[1].replace(/요일|[^월화수목금토일]/g, '');
  return { days: [...new Set(days || [''])], time: timeKey(text.slice(match?.[0].length ?? 0)) };
}

type Windowed = { row:SlotEntry; start:number; end:number };
function loanWindow(draft:VisitDraft, action:VisitAction) {
  const from = action.useFrom ?? '';
  const until = action.recurrence==='once' ? from : action.useUntil ?? '';
  if (!visitLoan(draft,action) || !validDate(from) || !validDate(until) || until < from) return;
  return {from:Date.parse(from),until:Date.parse(until)};
}

// An explicit start establishes one occurrence, not future repeat dates.
function actionSlot(draft:VisitDraft,action:VisitAction) {
  const window=loanWindow(draft,action);
  const start=datedStart(action.when,draft.date);
  if (start?.suffix) {
    const day=Date.parse(start.date);
    return {days:[weekdayNames[isoWeekday(start.date)-1]],time:timeKey(start.suffix),
      firstDay:undefined,window:{from:Math.max(day,window?.from??day),until:Math.min(day,window?.until??day)}};
  }
  const slot=schedule(action.when);
  // A separate loan start and a time specify one known occurrence.
  // Keep the original undated match too, without inventing a weekly repeat.
  const firstDay=window && action.useFrom && !slot.days[0] &&
    datedStart(action.useFrom+' '+action.when,draft.date)?.suffix
      ? weekdayNames[isoWeekday(action.useFrom)-1] : undefined;
  return {...slot,window,firstDay};
}

// A simultaneous group can grow only on the first eligible day of a window.
function simultaneous(windows: Windowed[]) {
  const starts = new Set(windows.map(w=>w.start));
  const groups = [...starts].map(t=>windows.filter(w=>w.start<=t && t<=w.end).map(w=>w.row));
  return groups.filter(group=>group.length>1 && !groups.some(other=>
    other.length>group.length && group.every(row=>other.includes(row))));
}

function sharedSlots(draft: VisitDraft, entries: SlotEntry[], findings:VisitFinding[]) {
  const groups = new Map<string, {day:string; windows:Windowed[]}>();
  for (const row of entries) {
    const {action, location} = row;
    const {days,time,window,firstDay}=actionSlot(draft,action);
    const place = location.normalize('NFKC').replace(/\s/g,'').replace(/[.。!]+$/, '').replace(/에서$/, '');
    let possible = false;
    for (const day of firstDay ? [...days,firstDay] : days) {
      const offset = window && day ? ('일월화수목금토'.indexOf(day) - new Date(window.from).getUTCDay() + 7) % 7 : 0;
      const start = window ? window.from+offset*86400000 : -Infinity;
      const end = window && firstDay ? window.from : window?.until ?? Infinity;
      if (start>end) continue;
      possible = true;
      const key = JSON.stringify([day, time, place]);
      const group = groups.get(key) ?? {day, windows:[]};
      group.windows.push({row,start,end});
      groups.set(key, group);
    }
    if (!possible) findings.push({
      status:'conflict',blocking:true,actionId:action.id,title:'실천일과 요일 불일치',
      detail:action.title+' · “'+action.when+'”에 해당하는 날이 대여 장비 실천 기간('+
        (action.recurrence==='once' ? action.useFrom : action.useFrom+' ~ '+action.useUntil)+')에 없습니다. 요일과 날짜를 다시 확인하세요.',
    });
  }
  const unique = new Map<string, {days:string[]; rows:SlotEntry[]}>();
  for (const {day, windows} of groups.values()) for (const rows of simultaneous(windows)) {
    const key = JSON.stringify(rows.map(r => r.action.id));
    const group = unique.get(key) ?? {days:[], rows};
    if (day) group.days.push(day);
    unique.set(key, group);
  }
  return unique.values();
}

export function visitSlotFindings(draft: VisitDraft, entries: SlotEntry[], walkLimit: number): VisitFinding[] {
  return inspectVisitSlots(draft,entries,walkLimit).findings;
}

// In the editor, the last entry can be one unselected candidate. Compare
// only its overlapping groups, keeping the actual selection unchanged.
export function inspectVisitSlots(draft:VisitDraft,entries:SlotEntry[],walkLimit:number,candidate?:VisitAction){
  const findings: VisitFinding[] = [];
  const groups = [];
  const notes = aerobicNotes(draft.member).filter(n => n.boundary.kind === 'cap');
  const sum = (rows:SlotEntry[]) => rows.reduce((n,r) => n + r.minutes, 0);
  const display = (minutes:number) => Number(minutes.toFixed(6)) + '분';
  for (const {days, rows} of sharedSlots(draft,entries,findings)) {
    if(candidate && !rows.some(r=>r.action===candidate))continue;
    const total=sum(rows);
    groups.push({days,rows,total});
    const aerobic = rows.filter(r => r.kind !== 'other');
    const walks = aerobic.filter(r => r.kind === 'walk');
    const available = draft.member.minutes, cap = draft.member.trainingProfile?.maxAerobicMinutes;
    const details: string[] = [];
    if (walks.length > 1 && sum(walks) > walkLimit + 1e-9)
      details.push('걷기 합계 ' + display(sum(walks)) + '이 ' + walkLimit + '분을 넘습니다. 방문 이유 “' +
        draft.reason + '” · 질문 “' + draft.question + '”' + (draft.preference ? ' · 선호 “' + draft.preference + '”' : ''));
    if (available != null && available > 0 && total > available + 1e-9)
      details.push((candidate?'후보 포함 합계 ':'선택 운동 합계 ') + display(total) + '이 가능 시간 ' + available + '분을 넘습니다.');
    const timed = aerobic.map(({action, kind, minutes}) => ({
      id: action.id, name: action.title, cardId: kind, equipment: action.equipment, kind:'aerobic' as const, minutes,
    }));
    const note = aerobicNoteIssue(notes.filter(n => timed.filter(r => matchesAerobicScope(n.scope,r)).length > 1),
      {date:draft.date, exercises:timed});
    if (note) details.push(note.detail);
    let status: VisitFinding['status'] = 'conflict';
    if (aerobic.length > 1 && cap != null && cap > 0 && sum(aerobic) > cap + 1e-9) {
      const breaks = aerobic.some(r => !r.continuous);
      if (breaks && !details.length) status = 'unknown';
      details.push('유산소 합계 ' + display(sum(aerobic)) + ' · 회당 유산소 상한 ' + cap + '분. ' +
        (breaks ? '휴식 포함 총시간에서 실제 운동 시간을 확인하세요.' : '휴식 없는 운동 시간이 상한을 넘습니다.'));
    }
    if (!details.length) continue;
    const {action, location} = rows[rows.length - 1];
    const amounts=rows.map(r=>r.action.title+' '+display(r.minutes)).join(' + ');
    findings.push({status, blocking:true, actionId:action.id, title:'같은 시점·장소의 운동 시간 초과',
      detail:(days.length ? days.join('·') + '요일 중복 · ' : '') + action.when + ' · ' + location + ' · ' + amounts + '. ' +
        details.join(' ') + ' 실행량이나 시점을 조정하거나 일부 행동을 보류하세요.'});
  }
  return {groups,findings:candidate?findings.filter(f=>f.actionId===candidate.id):findings};
}

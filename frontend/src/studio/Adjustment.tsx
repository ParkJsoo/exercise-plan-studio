import { Actions, Button, Checkbox, TextArea } from '../components/Controls';
import { useField, blankChange } from '../sessionStore';
import { useBlocker } from 'react-router';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import rules from '../../../shared/adjust.json' with { type:'json' };
import { newId } from './bodyReader';
import { correction, screen } from './intent';
import type { Metric } from './bodyMeasurement';
import { Advice } from './Safety';
import type { Signal } from './intake';
import { isRecord } from './jsonValue';
import { budget, chair, combinations, duration, wall, type IntakeData, type Session, type Settings, type Week } from './week';

const names = { retract:'철회', days:'저항운동 요일', bothDays:'두 날 모두', replace:'새 상한', bothMoves:'두 동작 유지', chair:'의자만', wall:'벽만' };
type Kind = keyof typeof names;
type Span = {kind:Kind;quote:string};
export function readChange(text:string,d:IntakeData,s:Settings) {
  if(text.length>200) return null;
  const parts = new RegExp(rules.pattern,'u').exec(text);
  if (!parts || screen(text)) return null;
  const [,prior,when,old,both,value,prefer]=parts;
  const days=when.replaceAll('요일','').match(/[월화수목금토일]/g)!;
  const minutes=parseInt(value,10);
  if ((prior&&old) || (both && days.length!==2) || new Set(days).size!==days.length ||
      minutes>budget(d) || days.some(day=>!s.liftDays.includes(day))) return null;
  const preference=prefer?.startsWith('의자')?'chair':prefer?.startsWith('벽')?'wall':'bothMoves';
  const keys:Kind[]=['retract','days','retract','bothDays','replace',preference];
  const spans:Span[]=parts.slice(1).flatMap((quote,i)=>quote?[{quote,kind:keys[i]}]:[]);
  if (spans.some(x=>text.indexOf(x.quote)!==text.lastIndexOf(x.quote))) return null;
  const previous=(old||prior)?.match(/[0-9]+/)?.[0];
  const caps={...s.caps}, picks={...s.picks};
  for (const day of days) {
    if (previous && Number(previous)!==(caps[day]??budget(d))) return null;
    caps[day]=minutes;
    delete picks[day];
  }
  const next={...s,caps,picks,checked:false};
  const possible=!prefer || days.every(day=>combinations(d,next,day).some(x=>preference==='bothMoves'?
    x.blocks.length===2:x.blocks.length===1 && x.blocks[0].move===(preference==='chair'?chair:wall)));
  return {spans,next,days,preference:prefer?names[preference]:'',possible};
}

function matches(raw:string,identity:Record<string,unknown>,spans:Span[]) {
  if(raw.length>4096) return false;
  const data:unknown=JSON.parse(raw);
  const count=(s:string)=>s.replace(/"(?:[^"\\]|\\.)*"/g,'').split(':').length;
  if(!isRecord(data)||Object.keys(data).length!==3||data.confirmed!==false||
    !isRecord(data.identity)||Object.keys(data.identity).length!==5||
    count(raw)!==count(JSON.stringify(data))) return false;
  const ticket=data.identity, items=data.spans;
  return Object.entries(identity).every(([k,v])=>ticket[k]===v) && Array.isArray(items) &&
    items.length===spans.length && spans.every(({kind,quote},i)=>isRecord(items[i]) &&
      Object.keys(items[i]).length===2 && items[i].kind===kind && items[i].quote===quote);
}

export function mentioned(text:string) {
  const value=text.normalize('NFKC').replace(/\s/g,'');
  const ids:(Metric|'date')[]=[];
  if (/측정일|검사일/.test(value)) ids.push('date');
  if (/체중|몸무게/.test(value)) ids.push('weight');
  if (/신장(?!질환|병)|키가|키는/.test(value)) ids.push('height');
  if (/골격근|근육량/.test(value)) ids.push('skeletalMuscle');
  if (/체지방(?!률|율)|지방량/.test(value)) ids.push('fatMass');
  if (/체지방률|체지방율|지방비율/.test(value)) ids.push('fatPercent');
  if (!ids.length && (correction(text)||/결과지|원본|수치/.test(value)))
    ids.push('date','weight','height','skeletalMuscle','fatMass','fatPercent');
  return ids;
}

type Props={
  d:IntakeData;s:Settings;flag:(signal:Signal)=>void;stop:RefObject<(()=>void)|null>;
  recheck:(ids:(Metric|'date')[])=>void;
  back:()=>void;
  select:(settings:Settings,hint?:string)=>void;
};
export function Adjustment({d,s,stop,flag,select,recheck,back}:Props) {
  const [saved,save]=useField('adjustment');
  const {text,touched,other}=saved;
  const [review,confirm]=useState(false);

  const [status,set]=useState<'idle'|'pending'|'error'|'checked'|'manual'>('idle');
  const active=useRef<AbortController|null>(null);
  // Do not leave mid-composition. Remember corrections across deletions.
  const pending=useRef([...new Set([...saved.erased,...mentioned(text)])]);
  const erased=useRef(new Set(saved.erased));
  const [needsReport,markReport]=useState(!!pending.current.length);
  const risk=saved.risk;
  const locked=useRef(!!saved.risk);
  const blocker=useBlocker(({historyAction})=>historyAction==='POP' && touched && (!review || other));
  const change=needsReport||risk?null:readChange(text,d,s);
  function resolve() {
    save(blankChange());
    if(pending.current.length) recheck(pending.current);
    if(risk) flag(risk);
    else if(!pending.current.length&&touched&&!review) flag({level:'check',reason:'운동안 변경 중 확인하지 않은 내용'});
  }
  function cancel() {
    active.current?.abort();
    active.current=null;
    set('idle');
  }
  useLayoutEffect(()=>{
    stop.current=()=>{cancel();resolve();};
    return ()=>{stop.current=null;};
  },[stop,recheck,touched,review,flag,risk]);
  useLayoutEffect(()=>()=>{active.current?.abort();active.current=null;},[]);
  async function analyze() {
    if (!change||active.current) return;
    const controller=new AbortController();
    active.current=controller;
    set('pending');
    const timer=setTimeout(()=>{if(active.current===controller){cancel();set('error');}},32000);
    try {
      const identity={sheet:d.report.sheet,revision:d.report.revision,utterance:newId(),request:newId(),version:'adjust-1'};
      const response=await fetch('/api/v1/report/adjust',{
        method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
        cache:'no-store',credentials:'omit',redirect:'error',body:JSON.stringify({identity,text}),
      });
      if (!response.ok||!matches(await response.text(),identity,change.spans)) throw Error();
      if (active.current===controller) set('checked');
    } catch {
      if(active.current===controller) set('error');
    } finally {
      clearTimeout(timer);
      if(active.current===controller) active.current=null;
    }
  }
  return <div className="intent adjust">
    {blocker.state==='blocked' && <p>변경 내용을 확인하거나 상담을 마쳐 주세요.</p>}
    {risk && <Advice {...risk}/> }
    <label htmlFor="adjust">바꿀 저항운동 요일과 시간 (분)</label>
    <TextArea id="adjust" value={text} error={!risk && !needsReport && text && !change
      ? '요일과 시간을 확인해 주세요. 직접 선택할 수도 있어요.' : ''}
        placeholder="월·금 20분은 취소하고 둘 다 12분이요. 두 동작 다 남겨 주세요."
        onChange={e=>{
          cancel();
          const value=e.target.value, level=screen(value);
          const ids=mentioned(value);
          // Composing a longer term may refine 체지방 into 체지방률.
          // Keep earlier corrections separately when text is deleted or replaced.
          if(!value.startsWith(text)) for(const id of mentioned(text)) erased.current.add(id);
          pending.current=[...new Set([...erased.current,...ids])];
          markReport(!!pending.current.length);
          if(risk && (value.length<text.length || !value.startsWith(text.slice(0,-1)))) locked.current=true;
          save({text:value,touched:true,other:false,erased:[...erased.current],
            risk:level && (!locked.current || level==='urgent' || (risk?.level==='check'&&level==='hold'))
              ? {level,reason:'운동안 변경 중 확인할 표현'} : risk});
          confirm(false);
        }}/>
    <small>한 번에 같은 상한을 쓸 하루나 이틀만 적으세요. 로컬 분석에는 이 문장만 보내요. 최종 조합은 직접 고릅니다.</small>
    {risk?<Button onClick={resolve}>운동 상담 잠그고 확인하기</Button>:needsReport?<div className="ready">
      <p>결과지와 대조할 내용이 있어요. 원래 값은 그대로 두고 해당 항목의 확인을 해제해요.</p>
      <Button onClick={resolve}>결과지 다시 대조하기</Button>
    </div>:<>
    {touched && <Checkbox checked={review} onChange={e=>confirm(e.target.checked)}>
      지운 내용도 다시 확인했어요. 증상·제한과 결과지 정정은 없어요.
    </Checkbox>}
    {status==='pending'?<Button onClick={cancel}>변경 분석 취소</Button>:
      <Actions>
        <Button disabled={!change} onClick={analyze}>{status==='error'?'변경 분석 재시도':'로컬 모델로 변경 분석'}</Button>
        <Button disabled={!change} onClick={()=>set('manual')}>규칙으로 구절 대조</Button>
      </Actions>}
    {status==='error' && <p role="alert">연결 또는 응답 대조 실패로 적용하지 않았어요. 문장을 확인하고 재시도하거나 직접 선택하세요.</p>}
    {change && (status==='checked'||status==='manual') && <div className="ready">
      <strong>{status==='checked'?'모델과 규칙 일치':'규칙 대조'} · 아직 적용 전</strong>
      {change.spans.map(x=><p key={x.kind}>{names[x.kind]}　<q>{x.quote}</q></p>)}
      {!change.possible && <p role="alert">이 시간 안에는 요청한 동작을 남길 수 없어요. 시간과 선호를 다시 정하세요.</p>}
      <Button variant="primary" disabled={!change.possible||!review||other}
        onClick={()=>{save(blankChange()); select(change.next,change.preference && change.days.join('·')+'요일 희망 · '+change.preference);}}>
        상한 확인하고 조합 다시 고르기</Button>
    </div>}
    {touched && review && <Checkbox checked={other} onChange={e=>save({...saved,other:e.target.checked})}>
      시간·선호 외에도 여건이나 수행이 바뀌었어요. 상담에서 고칠게요.
    </Checkbox>}
    <Button disabled={touched&&(!review||other)} onClick={()=>{save(blankChange());select({...s,checked:false});}}>직접 시간과 조합 선택</Button>
    <Button disabled={touched&&!review} onClick={()=>{save(blankChange());back();}}>상담 응답으로 돌아가기</Button>
    </>}
  </div>;
}

function detail(x?:Session) {
  if(!x) return '추가 운동 없음';
  const moves=x.blocks.map(b=>b.move+(b.kg?' 핀 '+b.kg+' kg':'')+' '+b.sets+'세트 × 최대 '+b.reps+'회').join(' · ');
  return [duration(x.total)+' / 상한 '+duration(x.cap),moves||x.type,
    x.rest?'휴식 합 '+duration(x.rest):'',x.extra?'편한 걷기 '+duration(x.extra):'',
    x.type!=='저항'?'중강도 '+duration(x.moderate):''].filter(Boolean).join(' · ');
}

export function comparison(w:Week) {
  const {sheet,revision,total,moderate,sessions}=w;
  return {sheet,revision,total,moderate,sessions,rest:w.settings.rest,tools:w.input.answers.tools};
}
export type Comparison=ReturnType<typeof comparison>;
export function changes(before:Comparison,after:Week) {
  const days=new Set([...before.sessions,...after.sessions].map(x=>x.day));
  return [...days].flatMap(day=>{
    const a=before.sessions.find(x=>x.day===day), b=after.sessions.find(x=>x.day===day);
    if(JSON.stringify(a)===JSON.stringify(b)) return [];
    const labels=['준비','본운동','휴식','이동','전환','편한 걷기','정리'];
    const times=(['warm','work','rest','transfer','exit','extra','cool'] as const)
      .flatMap((key,i)=>a&&b&&a[key]!==b[key]?[labels[i]+' '+duration(a[key])+' → '+duration(b[key])]:[]);
    const changedDose=a?.blocks.some(x=>b?.blocks.some(y=>x.move===y.move && (x.kg!==y.kg||x.reps!==y.reps)));
    const why=changedDose?'최근 수행 정정':!a||!b||a.type!==b.type?'일정 변경':a.cap!==b.cap?'요일 상한 변경':
      b.type==='저항' && before.tools!==after.input.answers.tools?'장비 변경':
      a.rest!==b.rest && before.rest!==after.settings.rest?'필요한 휴식 변경':'선택한 구성 변경';
    return [{day,why,times,before:detail(a),after:detail(b)}];
  });
}
export function Difference({before,after}:{before:Comparison;after:Week}) {
  const rows=changes(before,after);
  if(!rows.length) return null;
  return <div className="difference">
    <strong>변경 전후 · 주 {duration(before.total)} → {duration(after.total)}</strong>
    <p>중강도 목표 {duration(before.moderate)} {before.moderate===after.moderate?'유지':'→ '+duration(after.moderate)}</p>
    {rows.map(r=><div key={r.day}><b>{r.day}요일 · {r.why}</b>
      <p>전　{r.before}</p><p>후　{r.after}</p><small>{r.times.join(' · ')}</small></div>)}
  </div>;
}

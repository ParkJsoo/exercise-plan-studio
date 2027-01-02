import { Button } from '../components/Controls';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { newId } from './bodyReader';
import { isRecord } from './jsonValue';
import { chair, duration, priority, wall, type IntakeData, type Session } from './week';

type Pair = { focus:string; alternative:'upper'|'lower'; days:string[]; both:Session; single:Session };

// Compare only when a third set no longer fits. No report values or history
// leave the browser. A response can never edit a day or create a new option.
export function tradeoff(d:IntakeData,choices:{day:string;options:Session[]}[]):Pair|null {
  const a=d.answers;
  let pair:Pair|null=null;
  for (const {day,options} of choices) {
    if (options.some(x=>x.blocks.reduce((n,b)=>n+b.sets,0)>2)) continue;
    const both=options.find(x=>x.blocks.length===2);
    const single=options.find(x=>x.blocks.length===1 && x.blocks[0].sets===2);
    if (!both || !single) continue;
    const move=single.blocks[0].move, alternative=move===wall?'upper':'lower';
    const focus=priority(a)===wall && move===wall ? '상체 근비대' :
      priority(a)==='하체' && a.area!=='전신' && move!==wall ? '허벅지 근비대' :
      priority(a)===chair && move===chair ? '의자에서 일어나기 연습' : '두 동작 유지';
    if (pair && pair.single.total===single.total && pair.both.total===both.total &&
        pair.alternative===alternative) pair.days.push(day);
    else if (!pair) pair={days:[day],both,single,alternative,focus};
  }
  return pair;
}

type State='idle'|'pending'|'error'|'both'|'single';
type Props={d:IntakeData;pair:Pair;stop:RefObject<(()=>void)|null>};
export function CompareSets({d,pair,stop}:Props) {
  const [state,set]=useState<State>('idle');
  const active=useRef<AbortController|null>(null);
  function cancel() {
    active.current?.abort();
    active.current=null;
    set('idle');
  }
  useLayoutEffect(()=>{
    stop.current=cancel;
    return ()=>{stop.current=null;active.current?.abort();active.current=null;};
  },[stop]);
  async function compare() {
    if (active.current) return;
    const controller=new AbortController();
    active.current=controller;
    set('pending');
    const identity={sheet:d.report.sheet,revision:d.report.revision,request:newId(),version:'week-1'};
    const {focus,alternative}=pair;
    const timer=setTimeout(()=>{
      if (active.current===controller) {cancel();set('error');}
    },32000);
    try {
      const response=await fetch('/api/v1/report/compare',{
        method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
        cache:'no-store',redirect:'error',credentials:'omit',body:JSON.stringify({identity,focus,alternative}),
      });
      if (!response.ok) throw Error();
      const raw=await response.text();
      if (raw.length>1024) throw Error();
      const data:unknown=JSON.parse(raw);
      if (!isRecord(data)||Object.keys(data).length!==3||data.confirmed!==false||
          !isRecord(data.identity)||!isRecord(data.result)||Object.keys(data.result).length!==2||
          raw.replace(/"(?:[^"\\]|\\.)*"/g,'').split(':').length!==10) throw Error();
      const ticket=data.identity;
      if (Object.keys(ticket).length!==4||Object.entries(identity).some(([k,v])=>ticket[k]!==v)) throw Error();
      const wanted=focus==='두 동작 유지'?'both':alternative;
      const why={both:'variety',lower:'legs',upper:'push'}[wanted];
      if (data.result.choice!==wanted||data.result.reason!==why) throw Error();
      if (active.current===controller) set(wanted==='both'?'both':'single');
    } catch {
      if (active.current===controller) set('error');
    } finally {
      clearTimeout(timer);
      if (active.current===controller) active.current=null;
    }
  }
  const move=pair.single.blocks[0].move;
  return <div className="context">
    <strong>{pair.days.join('·')}요일 · 두 세트 비교</strong>
    <p>두 동작 각 한 세트({duration(pair.both.total)})와 {move} 두 세트({duration(pair.single.total)})를 비교해요. 로컬 모델에는 ‘{pair.focus}’와 조합 구분만 보내요.</p>
    {state==='pending'?<Button onClick={cancel}>비교 취소</Button>:
      <Button onClick={compare}>{state==='idle'?'로컬 모델로 비교':'비교 다시 시도'}</Button>}
    <div role="status">
      {state==='error' && '비교 응답을 확인하지 못했어요. 다시 시도하거나 아래에서 직접 고르세요.'}
      {state==='both' && '모델 제안 · 두 동작을 모두 연습하도록 한 세트씩 남겨요.'}
      {state==='single' && '모델 제안 · '+pair.focus+'에 집중하려면 '+move+' 두 세트를 남겨요. 다른 동작은 빠져요.'}
    </div>
  </div>;
}

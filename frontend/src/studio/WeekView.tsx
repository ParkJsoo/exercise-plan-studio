import { Actions, Button, Checkbox, Choices, Select } from '../components/Controls';
import { Navigate, useNavigate } from 'react-router';
import { useLayoutEffect, useRef, useState } from 'react';
import type { Metric } from './bodyMeasurement';
import { sourceText } from './bodyRows';
import { useField, blankChange, newDelivery, type Applied } from '../sessionStore';
import { Delivery } from './Delivery';
import { reassess, stopping } from './handout';
import { Adjustment, changes, comparison, Difference, type Comparison } from './Adjustment';
import { weekdays, type Signal } from './intake';
import { budget, chair, code, combinations, duration, exclusion, history, maxSets, once, ordered, press,
  priority, propose, schedule, techniques, walk, wall, type IntakeData, type Move, type Session,
  type Settings, type Week } from './week';
import { minRest, missing, needsRest, verified } from './weekCheck';
import { CompareSets, tradeoff } from './CompareSets';
import './week.css';

function range(start:number,end:number,step=1) {
  return Array.from({length:Math.floor((end-start)/step)+1},(_,i) => start+i*step);
}
function toggle<T>(list:T[],item:T) {
  return list.includes(item) ? list.filter(x=>x!==item) : [...list,item];
}
function Amount({title,value,options,choose,unit='초'}: {
  title:string; value?:number; options:number[]; choose:(n?:number)=>void; unit?:string;
}) {
  return <label>{title}<Select value={value??''} onChange={e=>choose(e.target.value===''?undefined:Number(e.target.value))}>
    <option value="">선택</option>
    {options.map(v=><option key={v} value={v}>{v}{unit}</option>)}
  </Select></label>;
}

function Goal({d}:{d:IntakeData}) {
  const a = d.answers;
  const value = (key:string) => {
    const row = d.report.values.find(r=>r.metric===key)!;
    return <b>{row.value} {row.unit}</b>;
  };
  return <div className="week-goal">
    <strong>{a.goal} · {a.area || (a.goal==='근비대'?'허벅지':a.task||a.keep)}</strong>
    {a.goal==='근비대' ? <p>골격근량 {value('skeletalMuscle')}은 전신 추정치예요. 키우려는 부위에 맞춰 {a.resistance} 조건과 세트마다 남은 여유를 비교해요. 수치로 무게를 정하지 않아요.</p> :
      a.goal==='일상 체력' ? <p>체중 {value('weight')}만으로 일상의 부담을 알 수 없어요. ‘{a.limit}’라고 답한 과제와 같은 조건에서 {a.task==='통근 걷기'?'같은 짐과 속도로 걸은 후반의 부담과 도착 후 회복':'움직임의 제어와 후반 피로'}을 살펴봐요.</p> :
      a.goal==='체지방 관리' ? <p>체지방량 {value('fatMass')}과 계산한 체지방률 {d.report.ratio?.value}%로 감량 필요성을 정할 수 없어요. ‘{a.sustain}’ 선택을 참고해 지속한 활동 시간과 지키고 싶은 수행을 함께 살펴봐요.</p> :
      <p>골격근량 {value('skeletalMuscle')} 한 번으로 근육이 유지되는지 알 수 없어요. 같은 방법으로 해낸 양과 피로를 비교해요.</p>}
    <small>{d.report.measuredOn} 검사 · {a.change} · {a.intensity} · 선호 {a.prefer} · 피할 동작 {a.avoid} · 장벽 {a.barrier}</small>
  </div>;
}

function scope(d:IntakeData,lifts:Move[],s:Settings) {
  const a=d.answers, gaps:string[]=[];
  if (!lifts.length) gaps.push('저항운동');
  if (!s.walkDays.length) gaps.push('평지 걷기');
  if (priority(a)==='하체' && !lifts.some(m=>m!==wall)) gaps.push('허벅지 운동');
  if (a.task==='통근 걷기' && !s.commute.length) gaps.push('실제 통근길 비교');
  if ((priority(a)===wall || a.area==='전신') && !lifts.includes(wall)) gaps.push('상체 밀기');
  if (priority(a)===chair && !lifts.includes(chair)) gaps.push('의자 일어나기');
  if (a.task==='계단 오르기') gaps.push('계단에서의 수행');
  if (a.prefer==='자전거'||a.sustain==='자전거') gaps.push('자전거');
  if (a.resistance && !lifts.some(m=>(m===press?'기구':'맨몸')===a.resistance)) gaps.push('희망 저항 방식');
  return '이번 범위에서 빠진 항목은 '+[...gaps,'등 당기기'].join(' · ')+' 등입니다. 전신 훈련이나 목표 달성을 보장하지 않아요.';
}

export const paths = {inputs:'/plan',options:'/plan/options',week:'/plan/week',adjust:'/plan/adjust',applied:'/plan/delivery'} as const;
type Props = {
  stage:keyof typeof paths; applied?:Applied; apply:(next?:Applied)=>void;
  recheck:(ids:(Metric|'date')[])=>void; baseline?:Comparison; remember:(value:Comparison)=>void;
  flag:(signal:Signal)=>void; stop:React.RefObject<(()=>void)|null>; d:IntakeData; s:Settings; save:(s:Settings)=>void; back:()=>void };
export function WeekView({stage,applied,apply,recheck,baseline,remember,flag,stop,d,s,save,back}:Props) {
  const navigate = useNavigate();
  const setStage = (next:keyof typeof paths) => navigate(paths[next]);
  const [session,setSession]=useField('delivery');
  const [,setChange]=useField('adjustment');
  const [hint,explain]=useState('');
  const final=stage==='applied' && applied?.settings===s;
  function edit(target:'inputs'|'adjust'|'options') {
    if(verified(d,s,week) && (final || !baseline)) remember(comparison(week));
    apply(undefined);
    explain('');
    save({...s,checked:false});
    if(target==='adjust') setChange(blankChange());
    setStage(target);
  }
  const root=useRef<HTMLHeadingElement>(null);
  useLayoutEffect(()=>{ root.current?.focus({preventScroll:true}); window.scrollTo(0,0); },[stage]);
  const a=d.answers, problem=missing(d,s);
  const candidates = [...(a.moves?.split(' · ')??[]),walk];
  const none = candidates.every(m=>exclusion(a,m));
  const selection = ordered(a,s);
  const choices = (stage==='options'?weekdays:[]).filter(day=>s.liftDays.includes(day)).map(day=>({day,options:combinations(d,s,day)}));
  const pair=stage==='options' && !problem ? tradeoff(d,choices.filter(({day})=>!s.picks[day])) : null;
  const picked = choices.map(({day,options})=>options.find(x=>code(x.blocks)===s.picks[day]));
  const included = selection.filter(m=>picked.some(x=>x?.blocks.some(b=>b.move===m)));
  const week=stage==='week'||final ? propose(d,s) : null;
  const previous=baseline && baseline.sheet===d.report.sheet && baseline.revision===d.report.revision?baseline:undefined;
  function accept() {
    if(stage!=='week'||!verified(d,s,week)) return;
    const rows=previous?changes(previous,week):[];
    const updates=[...new Set(rows.map(r=>r.why))].map(why=>
      rows.filter(r=>r.why===why).map(r=>r.day).join('·')+'요일 · '+why+' 반영');
    remember(comparison(week));
    setSession(newDelivery(session.edition+1,session.retry));
    apply({sheet:d.report.sheet,revision:d.report.revision,settings:s,edition:session.edition+1,updates});
    setStage('applied');
  }
  function change(patch:Partial<Settings>) {
    save({...s,checked:false,picks:{},...patch});
  }
  function days(title:string,key:'walkDays'|'liftDays'|'commute',available:string[]) {
    return <fieldset><legend>{title}</legend><Choices>{weekdays.filter(day=>available.includes(day)).map(day=>
      <Button key={day} aria-pressed={s[key].includes(day)} onClick={()=>{
        const next=toggle(s[key],day);
        change({[key]:next,...(key!=='liftDays'?{noCommute:false}:{}),...(key==='walkDays'?{commute:s.commute.filter(x=>next.includes(x)),confirmedMinutes:undefined}:{})});
      }}>{day}</Button>)}</Choices></fieldset>;
  }
  const minutes=Number(a.walkTime)-Number(s.easy)-Number(s.end);
  const walkOK = !exclusion(a,walk);
  const rest = minRest(d,s);
  if ((stage==='week' || stage==='applied') && !verified(d,s,week)) return <Navigate to="/plan" replace/>;
  if (stage!=='inputs' && problem) return <Navigate to="/plan" replace/>;
  return <section className="summary intake week"  aria-label="첫 주 운동">
    <div className="location">내부 시제품 · 외부 전문가 검증 전<span>운동 허가가 아니에요</span></div>
    <h2 ref={root} tabIndex={-1}>{stage==='inputs'?'같은 방법으로 다시 할 수 있나요?':stage==='options'?'시간 안에 무엇을 남길까요?':stage==='adjust'?'어떤 조건이 바뀌었나요?':final?'내가 적용한 첫 주':'첫 주 제안'}</h2>
    {stage==='inputs' ? <>
      <Goal d={d}/>
      <p>최근 수행을 바탕으로 가능한 활동만 골라요. 지금 시험하지 마세요.</p>
      {a.strength!=='최근에 했어요' && <p>저항운동 · {exclusion(a,chair)}</p>}
      {candidates.map(name=>{
        const m=name as Move, reason=exclusion(a,name);
        if (reason) return <p key={name} className="excluded"><b>{name} 제외</b> · {reason}</p>;
        if (name===walk) return null;
        const get=(field:string)=>history(a,m,field);
        const active=s.lifts.includes(m);
        return <div className="movement" key={m}>
          <strong>{m} · {m===press?'핀 '+get('pin')+' kg':'맨몸'}</strong>
          <p>{techniques[m][1]}</p>
          <small>최근 {get('sets')}세트 · 마지막 {get('reps')}회 · {get('rest')?'마지막 세트 전 '+get('rest')+'초 휴식 · ':''}{a.frequency}</small>
          <Checkbox checked={active} onChange={()=>{
            const lifts=toggle(s.lifts,m);
            change({lifts,rest:undefined,transfer:undefined,...(m===press?{exit:undefined}:{}),...(!lifts.length?{liftDays:[]}:{})});
          }}>같은 조건과 안정된 바닥에서 가능해요. {once(a)?'지난 한 번에':'최근 주 '+a.liftDays+'일씩'} 이 방법으로 매 세트 {get('reps')}회 이상 하고도 약 3회 여유가 있었고 직후에도 괜찮았어요.</Checkbox>
        </div>;
      })}
      {!!selection.length && <>
        <h3>{schedule(d).place} · 저항운동</h3>
        <p>하체 한 동작과 벽 밀기까지 골라요. {once(a)?'한 번 해 본 동작은 한 세트만, 둘째 날은 첫날과 다음 날 회복을 보고 결정해요.':'동작당 최대 두 세트로 제한해요.'}</p>
        {days('가능한 날 중 저항운동을 할 날 · 최대 이틀','liftDays',schedule(d).days)}
        <p>최근 필요했던 시간을 기준으로 충분히 잡으세요. 두 동작이면 더 오래 걸리는 쪽에 맞춰요. 맞는 값이 없으면 그 동작은 빼세요.</p>
        <div className="timing">
          <Amount title="준비 · 제자리 걷기" value={s.warm} options={range(3,10)} unit="분" choose={warm=>change({warm})}/>
          <Amount title="한 세트 예산" value={s.work} options={range(60,180,15)} choose={work=>change({work})}/>
          {needsRest(d,s) && <Amount title="모든 세트 사이 휴식" value={s.rest} options={range(rest,300,15)} choose={rest=>change({rest})}/>}
          {selection.length>1 && <Amount title="동작 사이 별도 이동" value={s.transfer} options={range(30,180,15)} choose={transfer=>change({transfer})}/>}
          <Amount title="마지막 세트 후 전환" value={s.exit} options={range(s.lifts.includes(press)?15:0,180,15)} choose={exit=>change({exit})}/>
          <Amount title="여유가 있으면 편한 걷기" value={s.extra} options={[0,1,2]} unit="분" choose={extra=>change({extra})}/>
          <Amount title="정리 · 느린 걷기" value={s.cool} options={range(2,10)} unit="분" choose={cool=>change({cool})}/>
        </div>
        <small>{s.lifts.includes(press)?'기구에서 내려올 시간을 포함하세요.':'제자리에서 바로 정리할 때만 전환 0초를 골라요.'} 시간이 모자라면 선택한 편한 걷기를 먼저 빼요.</small>
      </>}
      {walkOK && <>
        <h3>평지 걷기 · 최근 주 {a.walkDays}일, 한 번에 {a.walkTime}분</h3>
        <p>기존 걷기를 포함해요. 같은 평지와 짐으로 쉬지 않고 걸었고 이번에도 준비부터 정리까지 {a.walkTime}분을 따로 쓸 수 있는 날만 고르세요.</p>
        {days('기존 걷기를 이어 갈 날','walkDays',weekdays)}
        {!!s.walkDays.length && <>
          {a.commute==='포함' && <>
            {days('그중 통근으로 걷는 날','commute',s.walkDays)}
            <Checkbox checked={!!s.noCommute}
              onChange={e=>change({noCommute:e.target.checked,commute:[]})}>이번에 고른 날에는 통근 걷기가 없어요.</Checkbox>
          </>}
          <p>편하게 시작하고 마치는 시간을 빼고 남은 구간은 {a.talk==='대화만 가능' && a.intensity?.startsWith('중강도')?'이전에 대화가 가능했던 시간 이내에서 중강도를 목표로 해요.':'가볍게 걸어요.'}</p>
          <div className="timing">
            <Amount title="가볍게 준비" value={s.easy} options={range(2,10)} unit="분" choose={easy=>change({easy,confirmedMinutes:undefined})}/>
            <Amount title="천천히 정리" value={s.end} options={range(2,10)} unit="분" choose={end=>change({end,confirmedMinutes:undefined})}/>
          </div>
          {minutes>0 && a.talk==='대화만 가능' && a.intensity==='중강도 이내 · 여유 있게' &&
            <Checkbox checked={s.confirmedMinutes===minutes}
              onChange={e=>change({confirmedMinutes:e.target.checked?minutes:undefined})}>
              최근에도 매번 같은 짐과 속도로 최소 {minutes}분은 대화를 이어 갈 수 있지만 노래하기 어려운 정도로 걸었어요.</Checkbox>}
        </>}
      </>}
      {none ? <p className="context">지금은 같은 조건으로 다시 할 후보가 없어 운동안을 만들지 않아요. 수행과 여건을 다시 확인하거나 대면 지도를 요청하세요.</p> :
        <div className="progress"><small aria-live="polite">{problem||'요일별로 가능한 조합을 비교할 수 있어요.'}</small>
          <Button variant="primary" disabled={!!problem} onClick={()=>setStage('options')}>가능한 조합 보기</Button></div>}
    </> : stage==='adjust'? <Adjustment {...{d,s,stop,flag,recheck,back}} select={(settings,message)=>{
      save(settings); explain(message||''); setStage('options');
    }}/> : stage==='options' ? <>
      {hint && <p className="ready">{hint} · 아래에서 직접 선택하세요. 다른 조합을 고르면 직접 선택한 내용을 사용해요.</p>}
      <Goal d={d}/>
      {!!selection.length && <p>{priority(a)===wall && selection.includes(wall)?'두 동작을 함께 고르면 상체 목표에 맞춰 벽 밀기부터 시작해요.':priority(a)==='하체'?'허벅지 운동과 다른 동작을 함께 고르면 하체부터 시작해요.':'익숙한 동작 중 유지할 것을 골라요.'} 시간은 상한이에요. 필요한 휴식과 정리를 그대로 두고 동작과 세트를 골라요. 한 동작만 남기거나 시간을 줄일 수도 있어요.</p>}
      {pair && <CompareSets key={JSON.stringify([s.caps,s.picks])} {...{d,pair,stop}}/>}
      {choices.map(({day,options})=><fieldset key={day} className="pick">
        <legend>{day}요일 · {schedule(d).place}</legend>
        <Amount title={day+'요일 상한'} value={s.caps[day]??budget(d)} unit="분" options={range(1,budget(d))}
          choose={v=>{const picks={...s.picks}; delete picks[day]; change({caps:{...s.caps,[day]:v??budget(d)},picks});}}/>
        {!options.length && <p role="alert">시간이 부족해요. 상한을 바꾸거나 이 날을 빼세요. 휴식은 줄이지 않아요.</p>}
        {options.length>0 && options[0].blocks.length<selection.length && <p>두 동작을 함께 할 시간이 부족해요. 한 동작만 선택하거나 일정을 다시 정하세요.</p>}
        <Choices>{options.map(x=><Button key={code(x.blocks)} aria-pressed={s.picks[day]===code(x.blocks)}
          onClick={()=>change({picks:{...s.picks,[day]:code(x.blocks)}})}>
          {x.blocks.map(b=>b.move+' '+b.sets+'세트').join(' + ')} <b>{duration(x.total)}</b></Button>)}</Choices>
      </fieldset>)}
      {!!s.walkDays.length && <p>평지 걷기 · {s.walkDays.join('·')} 각 {a.walkTime}분 (통근 중복 제외)</p>}
      <p aria-live="polite">{picked.includes(undefined)?'요일마다 한 가지씩 골라 주세요. 선택한 범위와 빠진 항목을 확인할 수 있어요.':scope(d,included,s)}</p>
      <Checkbox disabled={picked.includes(undefined)} checked={!!s.checked}
        onChange={e=>save({...s,checked:e.target.checked})}>선택한 순서와 강도, 준비·이동·휴식·정리 시간이 최근 경험과 맞고 다른 활동과 겹치지 않아요. 빠진 운동을 확인했고 이 범위로 제안받을게요.</Checkbox>
      <Actions><Button onClick={()=>setStage('inputs')}>동작과 일정 다시 선택</Button>
        <Button variant="primary" disabled={!s.checked||!!problem||picked.includes(undefined)} onClick={()=>setStage('week')}>검사하고 첫 주 보기</Button></Actions>
    </> : <>
      {verified(d,s,week) ? <>
        {final && applied ? <Delivery w={week} edition={applied.edition} updates={applied.updates} stop={stop}/> :
          previous && <Difference before={previous} after={week}/>}
        {final && applied?.updates.map(note=><p key={note}>{note}</p>)}
        <Actions>
          <Button onClick={()=>document.getElementById('why-week')?.focus()}>왜 이 운동인가요?</Button>
          {!!s.liftDays.length && <Button onClick={()=>edit('adjust')}>문장으로 조건 바꾸기</Button>}
        </Actions>
        <Result w={week}/>
        {!final && <Button variant="primary" onClick={accept}>이 운동안 적용하기</Button>}
      </> : <p role="alert">현재 조건과 계산을 대조하지 못했어요. 선택을 확인하고 다시 검사하세요.</p>}
      <Actions><Button onClick={()=>edit('options')}>시간과 조합 다시 선택</Button>
        <Button onClick={()=>edit('inputs')}>동작과 일정 다시 선택</Button></Actions>
    </>}
    {stage!=='adjust' && <Actions><Button onClick={()=>{
        if(verified(d,s,week) && !baseline) remember(comparison(week));
        back();
      }}>상담 응답으로 돌아가기</Button></Actions>}
  </section>;
}

function Details({x,w}:{x:Session;w:Week}) {
  const s=w.settings;
  return <>
    {x.type==='저항'? <>
      <p>{schedule(w.input).place} · 주변과 바닥, 도구 고정을 확인하고 편하게 제자리 걷기 <b>{duration(x.warm)}</b></p>
      <ol>{x.blocks.map((b,i)=><li key={b.move}>
        {i>0 && <p>먼저 {duration(s.rest!)} 쉬고 {duration(x.transfer)} 동안 이동하고 자리를 잡아요.</p>}
        <strong>{b.move} · {b.kg?'핀 '+b.kg+' kg':'맨몸'} · {b.sets}세트 × 최대 {b.reps}회</strong>
        <p>{techniques[b.move][1]} {b.sets>1 && '같은 동작 세트 사이 '+duration(s.rest!)+' 쉬어요.'}</p>
        <small>{techniques[b.move][2]}</small>
      </li>)}</ol>
      <p>{!!x.exit && '전환 '+duration(x.exit)+' → '}{!!x.extra && '편한 걷기 '+duration(x.extra)+' → '}느린 걷기로 정리 {duration(x.cool)}</p>
      <p>양쪽을 동시에 움직여 한 번으로 세요. 숨을 참지 말고 약 3회 더 할 여유를 남겨요. 여유가 불분명하거나 자세가 흔들리면 상한 전에도 멈춰요.</p>
      <small>한 세트 {duration(s.work!)}은 속도 지시가 아닌 시간 예산이에요. 본세트 합 {duration(x.work)} · 휴식 합 {duration(x.rest)} · 이동과 전환 {duration(x.transfer+x.exit)}</small>
    </> : <>
      <p>평소와 같은 평지와 짐 · 편하게 {duration(x.warm)} → {x.moderate?'중강도':'가볍게'} {duration(x.work)} → 천천히 {duration(x.cool)}</p>
      <p>{x.moderate?'대화는 이어지지만 노래는 어려운 정도예요. 몇 마디마다 숨을 골라야 하면 속도를 낮춰요. 가볍게 걸은 분은 실제 중강도에서 빼요.':'노래할 수 있을 만큼 여유 있게 걸어요.'}</p>
    </>}
    <small className="day-sum">준비부터 정리까지 {duration(x.total)} 예상 · 상한 {duration(x.cap)}</small>
  </>;
}

function Result({w}:{w:Week}) {
  const d=w.input, a=d.answers, s=w.settings, first=w.sessions[0];
  const active=w.volume.map(v=>v.move);
  const shortened=w.sessions.filter(x=>x.type==='저항' && (x.blocks.length<s.lifts.length ||
    x.blocks.some(b=>b.sets<maxSets(a,b.move)) || x.extra<s.extra!*60));
  const label=(x:Session)=>x.type==='저항'?x.blocks.map(b=>b.move+' '+b.sets+'세트').join(' · '):
    (x.type==='통근'?'통근 · ':'')+walk+(x.moderate?' · 중강도 목표 '+duration(x.moderate):' · 가볍게');
  return <article aria-label="검사한 첫 주">
    <div className="week-head">
      <strong>첫날 · {first.day}요일 {duration(first.total)}</strong>
      <p>{label(first)}</p>
      <small>새 통증이나 평소와 다른 숨참·두근거림·어지럼·가슴 불편이 생기면 즉시 멈추세요. 응급 의심 시 즉시 119에 연락하세요.</small>
    </div>
    <Details x={first} w={w}/>
    <h3>한 주 예상 · {duration(w.total)}</h3>
    <div className="week-grid">{weekdays.map(day=>{
      const x=w.sessions.find(x=>x.day===day);
      return x ? <details key={day}><summary><b>{day}</b><span>{label(x)}</span>{duration(x.total)}</summary><Details x={x} w={w}/></details> :
        <div key={day}>{day}　추가 운동 없음</div>;
    })}</div>
    <p>저항운동 {s.liftDays.length}일 · 평지 걷기 {s.walkDays.length}일 {duration(w.walking)} 중 가볍게 {duration(w.walking-w.moderate)}, 중강도 목표 {duration(w.moderate)}</p>
    {w.volume.map(v=><p key={v.move}>{v.move} 주 {v.sets}세트 · 최대 {v.reps}회</p>)}
    <small>예정량이에요. 저항운동 중 준비와 정리, 휴식은 평지 걷기에 더하지 않아요. 장기 권장량을 첫 주에 채울 필요는 없어요.</small>
    <h3 id="why-week" tabIndex={-1}>이렇게 고른 이유와 다음 확인</h3>
    <Goal d={d}/>
    {!!shortened.length && <p>{shortened.map(x=>x.day).join('·')}요일은 선택한 시간과 우선순위에 맞춰 양을 줄였어요. 휴식과 정리는 그대로 남겼어요.</p>}
    {active.length>0 && <p>{once(a)?'한 번 경험해 한 세트씩만 남겼어요. 다음 회차는 첫날과 다음 날 반응을 보고 결정해요.':'최근 주 '+a.liftDays+'일 반복하고 회복한 범위 안에서 골랐어요.'}
      </p>}
    {active.map(m=><p key={m}>{m} · {m===wall?'상체를 쓰는 밀기 동작':'다리로 몸이나 발판을 미는 움직임'}을 익숙한 방식으로 연습해요. 최근 {history(a,m,'sets')}세트와 마지막 {history(a,m,'reps')}회를 상한으로 삼았어요.</p>)}
    {!!w.walking && <p>최근 주 {a.walkDays}일 {a.walkTime}분씩, ‘{a.talk}’라고 답하고 다음 날까지 무리 없던 평지 걷기를 골랐어요. 통근은 따로 더하지 않아요.</p>}
    <p>{scope(d,active,s)}</p>
    <h3>다음 회차를 결정할 때</h3>
    <ul>{[...stopping,...reassess(w)].map(line=><li key={line}>{line}</li>)}</ul>
    <details className="evidence"><summary>확인한 원본과 동작·강도 출처</summary>
      {d.report.values.map(r=><p key={r.metric}>{r.location} · {r.value} {r.unit} · {sourceText(r.candidate)}</p>)}
      <small>본인 응답과 시간 예산을 사용했어요. 아래 자료는 개인의 분량과 효과를 검증하지 않아요. 외부 사이트가 새 탭에서 열려요.</small>
      {[
        ['인바디 · 항목 정의','https://inbody.com/kr/ko/blog/209701'],
        ['NHS · 의자와 벽 동작','https://www.nhs.uk/live-well/exercise/strength-exercises/'],
        ['ACE · 맨몸 스쿼트','https://www.acefitness.org/resources/everyone/exercise-library/135/bodyweight-squat/'],
        ['ACE · 레그프레스','https://www.acefitness.org/resources/everyone/exercise-library/154/seated-leg-press/'],
        ['CDC · 걷기 대화 강도','https://www.cdc.gov/physical-activity-basics/measuring/'],
        ['ACSM · 건강한 성인의 장기 저항운동','https://pubmed.ncbi.nlm.nih.gov/41843416/'],
      ].map(([title,url])=><div key={url}><a href={url} target="_blank" rel="noopener noreferrer">{title} ↗</a></div>)}
    </details>
  </article>;
}

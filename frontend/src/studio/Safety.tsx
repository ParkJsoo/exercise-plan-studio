import { useLayoutEffect, useRef, useState } from 'react';
import { screen } from './intent';
import type { Correction, Signal } from './intake';

export function Advice({ level, reason }: Signal) {
  return <div className="advice" role="alert">
    {level === 'urgent' ? <>
      <b>지금 활동과 상담을 멈추고 즉시 <a href="tel:119">119에 전화하세요</a>.</b>
      <p>방금 나아졌어도 기다리거나 직접 운전하지 마세요.</p>
    </> : level === 'outside' ? <>
      <b>일반 운동 상담 지원 범위 밖이에요.</b>
      <p>이 앱은 일반 성인의 가벼운 운동부터 중강도까지 다뤄요. 개인별 관리는 담당 의료진이나 관련 전문가와 상의하세요. 운동 금지를 뜻하지 않아요.</p>
    </> : <>
      <b>{level === 'hold' ? '걷기를 포함해 운동을 보류하세요.' : '누구에게 언제 해당하는지 확인이 필요해요.'}</b>
      <p>증상이나 제한이 있거나 불분명하면 운동을 멈추고 신속히 진료를 받으세요. 증상을 재현하지 마세요.
        의료진에게 발생 시점과 상황, 의식 소실·동반 증상·재발 여부를 알리고 재개 범위와 제한을 확인하세요.</p>
      <p>지금 응급 증상이 의심되면 즉시 <a href="tel:119">119에 전화하세요</a>. 직접 운전하지 마세요.</p>
    </>}
    <small>{reason}</small>
  </div>;
}

// This control works before a report or any network request. No text crosses the dialog.
export function SymptomNotice({ flag, close, finish }: {
  flag: (s: Signal) => void; close: () => void; finish: () => void;
}) {
  const [text, write] = useState('');
  const [signal, set] = useState<Signal>();
  const locked = useRef(false);
  function select(level: Signal['level'], reason: string) {
    locked.current = true;
    set({level,reason});
  }
  function update(value: string) {
    write(value);
    const level = screen(value);
    if (signal && (value.length < text.length || !value.startsWith(text.slice(0,-1)))) locked.current = true;
    if (level && (!locked.current || (signal?.level !== 'urgent' && (signal?.level !== 'hold' || level === 'urgent'))))
      set({ level, reason:'증상 알림에서 입력한 표현' });
  }
  function leave() {
    if (signal) flag(signal);
    else if (text.trim()) flag({level:'check',reason:'증상 알림의 미확인 내용'});
    close();
  }
  return <dialog className="notice intent" ref={d => { if (d && !d.open) d.showModal(); }}
    aria-label="증상 알리기" onCancel={e => { e.preventDefault(); leave(); }}>
    {signal && <Advice {...signal} />}
    {!signal && <><h2>응급 의심 시 즉시 <a href="tel:119">119</a></h2>
      <p>갑작스러운 흉통·호흡곤란·편측 힘 빠짐·말 이상이나 방금 운동 중 실신했다면 입력을 멈추세요. 직접 운전하지 마세요.</p>
      <button onClick={() => select('urgent','현재 또는 방금 응급 증상')}>지금 또는 방금 응급 증상이 있어요</button>
      <button onClick={() => select('hold','본인의 증상 또는 제한')}>운동 중 불편·통증이나 제한이 있어요</button></>}
    <label>증상이나 제한 알리기 (선택)
      <textarea value={text} rows={2} autoComplete="off" spellCheck={false} onChange={e => update(e.target.value)} />
    </label>
    <small>이 창에서만 일부 표현을 찾아요. 응급 여부를 판단할 수 없어요. 문장을 지워도 경고는 남아요.</small>
    <div className="button-row">
      <button onClick={finish}>종료하고 입력 지우기</button>
      <button onClick={leave}>
        {signal || text.trim() ? '운동 상담 잠그고 닫기' : '돌아가기'}</button>
    </div>
  </dialog>;
}

const details = [
  ['when','언제 있었나요?', '운동 도중','운동 직후','다음 날','다른 때'],
  ['loss','의식을 잃었나요?', '잃었어요','아니요'],
  ['other','다른 증상도 있었나요?', '있었어요','없었어요'],
  ['review','이 증상과 동반 증상을 모두 의료진이 평가했나요?', '평가받았어요'],
  ['scope','의료진과 확인한 재개 범위', '중강도 이내 유산소와 여유 있는 저항운동 모두 가능'],
  ['limit','현재 남은 제한', '제한 없음'],
  ['today','현재 상태', '증상 없음'],
  ['again','평가 이후 재발', '재발 없음'],
];

export function Resolution({ signal, resolve }: { signal: Signal; resolve: (correction: Correction) => void }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    root.current?.focus({preventScroll:true});
    window.scrollTo(0,0);
  }, []);
  const [reason, choose] = useState('');
  const [facts, set] = useState<Record<string,string>>({});
  const past = reason === '과거 본인 증상';
  const options = ['오입력·잘못 선택', '가족 등 타인의 과거 이야기', '증상이 없다는 표현'];
  if (signal.field || signal.level === 'outside') options.splice(1);
  if (signal.level !== 'urgent' && signal.level !== 'outside' && signal.step !== 1 && signal.step !== 3) options.push('과거 본인 증상');
  const times = signal.step === 2 ? ['운동 도중','운동 직후']
    : signal.field === 'walkRecovery' ? ['운동 직후','다음 날']
    : signal.field?.endsWith('.recovery') ? ['다음 날']
    : signal.field?.endsWith('.effort') ? ['운동 도중','운동 직후'] : null;
  const mismatch = (times && facts.when && !times.includes(facts.when)) ||
    (signal.field === 'past4' && facts.loss === '아니요');
  const resolved = reason && (past ? !mismatch && details.every(([id,,...values]) => values.includes(facts[id]))
    : facts.self === '확인');
  return <div ref={root} tabIndex={-1}>
    <Advice {...signal} />
    <p>이전 응답은 잠겨 있어요. 입력을 지우거나 단순히 괜찮다고 답해도 다시 진행되지 않아요.</p>
    <details>
      <summary>{signal.level === 'urgent' ? '응급 안내가 오입력·타인 이야기인 경우만 정정' : '잘못 알린 사실 정정 또는 평가 내용 확인'}</summary>
      <div className="options">{options.map(o => <button key={o} aria-pressed={reason === o}
        onClick={() => { choose(o); set({}); }}>{o}</button>)}</div>
      {past ? details.map(([id,title,...values]) =>
        <label key={id}>{title}
          <select value={facts[id] ?? ''} onChange={e => set({...facts,[id]:e.target.value})}>
            <option value="">미확인</option>
            {values.map(v => <option key={v}>{v}</option>)}
            <option>그 외 또는 불확실</option>
          </select>
        </label>) : reason && <label className="check">
        <input type="checkbox" autoComplete="off" checked={facts.self === '확인'}
          onChange={e => set({self:e.target.checked ? '확인' : ''})} />
        앞선 내용은 본인의 실제 증상·제한·별도 관리나 지원 밖 요청에 해당하지 않아요.</label>}
      {past && mismatch && <p role="alert">앞서 알린 시점 또는 의식 소실 응답과 달라요. 사실을 다시 확인하세요.</p>}
      {past && <p>해당 증상의 평가와 재개 범위를 모두 확인하고 현재 증상·재발·제한이 없어야 다시 확인할 수 있어요.</p>}
      {reason && <button className="primary" disabled={!resolved}
        onClick={() => resolve({
          evaluated:past ? signal.field : undefined,
          reason:past ? [reason, signal.reason, ...details.map(([id,title]) => title+' '+facts[id])].join(' · ')
            : reason+' · '+signal.reason,
        })}>
        정정 반영하고 본인 상태 다시 확인</button>}
    </details>
  </div>;
}

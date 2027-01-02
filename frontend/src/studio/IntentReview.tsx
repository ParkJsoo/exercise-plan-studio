import { Actions, Button, Choices, TextArea } from '../components/Controls';
import { useField } from '../sessionStore';
import { useBlocker } from 'react-router';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { metrics, type Metric } from './bodyMeasurement';
import { newId } from './bodyReader';
import { questions, type Question } from './explanation';
import { correction, IntentError, labels, preview, screen, stances, suggest, type Interests, type Proposal } from './intent';

type Props = {
  sheet: string; revision: number; onWarning: (risk: NonNullable<Risk>) => void;
  stop: RefObject<(() => void) | null>;
  text: string; write: (value: string) => void;
  interests: Interests; accept: (next: Interests, question: Question | null) => void;
  recheck: (id: Metric | 'date') => void;
};

function Candidates({ proposal, interests, accept }: Pick<Props,'interests'|'accept'> & { proposal: Proposal }) {
  const { next, conflict, asked } = preview(proposal.items, interests);
  const clarify = conflict || proposal.followup === 'clarify';
  const only = proposal.items.some(i => i.intent === 'only');
  return <div className="suggestion" aria-live="polite">
    <h3>{clarify ? '어떤 내용을 남길까요?' : '이렇게 이해한 게 맞나요?'}</h3>
    <p>아직 적용하지 않았어요. 빠지거나 다른 내용은 직접 선택할 수 있어요.</p>
    {proposal.items.map(({ intent, quote, stance }) => <div className="span" key={intent + ':' + quote}>
      <span>“{quote}”</span>
      <b>{labels[intent]}{stance !== 'self' && ' · ' + stances[stance]}</b>
    </div>)}
    {clarify ? <p>{conflict ? '기존 선택과 달라요.' : '누구의 이야기인지, 취소하거나 바꾼 내용이 있는지 확인하세요.'}
      {' '}관심사와 여건에서 본인에게 해당하는 내용만 직접 선택하세요.</p> :
      <Actions>
        {asked.length ? asked.map(q => <Button variant="primary" key={q} onClick={() => accept(next, q)}>
          {asked.length === 1 ? '확인하고 설명 열기' : questions[q]}</Button>) :
          <Button variant="primary" onClick={() => accept(next, null)}>
            {only ? '설명할 질문 고르기' : '확인하고 질문 고르기'}</Button>}
      </Actions>}
  </div>;
}

type Risk = ReturnType<typeof screen>;
function warning(level: Risk) {
  if (level === 'urgent') return <>활동과 입력을 멈추고 한국에서는 즉시 <a href="tel:119">119에 전화하세요</a>.
    방금 증상이 사라졌어도 직접 운전하지 마세요.</>;
  if (level === 'hold') return <>걷기도 보류하고 신속히 의료진에게 증상과 운동 재개 범위를 확인하세요. 증상을 다시 일으켜 보지 마세요.
    방금 운동 중 실신했거나 의식이 덜 돌아왔거나 응급 증상이 의심되면 즉시 119에 전화하세요.</>;
  return <>누구에게 언제 나타난 증상인가요? 본인의 현재 또는 방금 전 응급 증상이면 즉시 119에 전화하세요.
    증상이나 제한이 불확실하면 운동을 보류하고 의료진과 확인하세요.</>;
}

export function IntentReview({ onWarning, sheet, revision, text, write, stop, interests, accept, recheck }: Props) {
  const [utterance, setUtterance] = useState(newId);
  const [proposal, show] = useState<Proposal | null>(null);
  const [message, notify] = useState('');
  const [busy, wait] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const [risk, setRisk] = useField('risk');
  const locked = useRef(!!risk);
  const tooLong = text.length > 300;
  const [review, setReview] = useField('correction');
  const local = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);

  const blocker = useBlocker(({historyAction}) => historyAction==='POP' && !!(risk || review));
  function cancel() {
    pending.current?.abort();
    pending.current = null;
    wait(false);
    show(null);
    notify('');
  }
  useLayoutEffect(() => {
    stop.current = cancel;
    return () => {
      stop.current = null;
      pending.current?.abort();
      pending.current = null;
    };
  }, [stop]);

  function update(value: string) {
    cancel();
    write(value);
    setUtterance(newId());
    const detected = screen(value);
    // Editing a symptom or cancelling a request cannot silently dismiss the warning.
    // A partial phrase like 흉통 can still become 흉통은 없어요 as typing continues.
    // Korean IMEs can move a final consonant into the next syllable (없엉 → 없어요).
    const composing = value.length >= text.length && value.startsWith(text.slice(0, -1));
    if (risk && !composing) locked.current = true;
    setRisk(old => !locked.current && detected ? detected
      : old === 'urgent' || detected === 'urgent' ? 'urgent'
      : old === 'hold' || detected === 'hold' ? 'hold' : detected || old);
    if (correction(value)) setReview(true);
  }

  async function request() {
    if (pending.current || risk || tooLong || !local || !text.trim()) return;
    cancel();
    const controller = new AbortController();
    pending.current = controller;
    wait(true);
    const timer = window.setTimeout(() => {
      if (pending.current === controller) {
        cancel();
        notify('응답 시간이 지났어요. 다시 시도하거나 직접 선택하세요.');
      }
    }, 32000);
    try {
      const response = await suggest(sheet, revision, utterance, text, controller.signal);
      if (pending.current !== controller) return;
      if (typeof response === 'string') {
        locked.current = true;
        setRisk(response);
        return;
      }
      if (response.followup === 'report') setReview(true);
      show(response);
    } catch (e) {
      if (pending.current === controller) notify(e instanceof IntentError ? e.message :
        '연결이 끊어졌어요. 입력은 남아 있어요. 다시 시도하거나 직접 선택하세요.');
    } finally {
      clearTimeout(timer);
      if (pending.current === controller) {
        pending.current = null;
        wait(false);
      }
    }
  }

  return <div className="intent">
    {blocker.state==='blocked' && <p>먼저 아래 내용을 확인하거나 상담을 마쳐 주세요.</p>}
    <h2><label htmlFor="utterance">결과지에서 무엇이 궁금하세요?</label></h2>
    <p id="privacy">이름이나 연락처는 빼 주세요. ‘문장 분석’을 누르면 이 문장만 같은 기기의 Qwen3로 분석해요.
      수치 설명은 확인한 결과지와 고정 자료로 만들어요.</p>
    <TextArea id="utterance" aria-describedby="privacy" value={text} onChange={e => update(e.target.value)}
      error={!risk && tooLong ? '내용을 300자 이내로 나눠 주세요.' : undefined}
      placeholder="예) 지방량과 비율은 왜 달라요? 집에서 월·금에 20분 돼요." />
    {risk ? <>
      <div className="warning" role="alert">{warning(risk)}</div>
      <Button onClick={() => { onWarning(risk); update(''); locked.current = false; setRisk(null); }}>오입력 또는 타인·부정 표현 확인 후 문장 지우기</Button>
    </> : <>
      <div className="analysis-row">
        <small>{text.length} / 300</small>
        {busy ? <><span role="status">문장 분석 중…</span><Button onClick={cancel}>분석 취소</Button></> :
          local ? <Button variant="primary" onClick={request} disabled={tooLong || !text.trim()}>
            {message ? '다시 시도' : '문장 분석'}</Button> : <small>같은 기기에서만 분석할 수 있어요.</small>}
      </div>
      {message && <p role="alert">{message}</p>}
      {review ? <div className="suggestion">
        <h3>바뀐 항목을 원본과 다시 대조하세요</h3>
        {proposal?.items.filter(i => i.intent === 'reportEdit').map(i => <p key={i.quote}>“{i.quote}”</p>)}
        <p>문장 속 숫자는 옮기지 않아요. 항목을 누르면 해당 확인을 해제해요.</p>
        <Choices>
          <Button onClick={() => {setReview(false);recheck('date');}}>검사일 다시 대조</Button>
          {metrics.map(m => <Button key={m.id} onClick={() => {setReview(false);recheck(m.id);}}>{m.label} 다시 대조</Button>)}
        </Choices>
        <Button onClick={() => { update(''); setReview(false); }}>결과지 정정이 아님을 확인하고 문장 지우기</Button>
      </div> : <>
        {proposal && <Candidates proposal={proposal} interests={interests} accept={accept} />}
        <Button onClick={() => accept(interests, null)}>관심사와 질문 직접 선택</Button>
      </>}
    </>}
  </div>;
}

import { goalChoices, goalLabel, personalGoal } from './goal';
import type { ReactNode } from 'react';
import { timeChoices } from './answerContext';
import { ReplyButtons } from '../ReplyButtons';
import { questions } from '../interview/policy';
import { fields, labels, nextField } from './interview';
import { core, interviewFields, isPlanField, planFields, type Field } from './fields';
import { frequencyValue, weekdayValues } from './planAnswers';
import { PlanQuestion } from './PlanQuestion';
import type { Chat } from './useBodyChat';

const options:Record<typeof interviewFields[number],string[]>={
  goal:goalChoices,
  barrier:[...questions.barrier[2],'혼자 하니 재미가 없어요'],
  support:questions.support[2],
  availability:questions.availability[2],
  activity:['거의 하지 않아요','생활 속 걷기','규칙적인 운동'],
  place:['집','야외','운동 시설'],
  minutes:['10분','20분','30분','45분','1시간'],
  experience:questions.experience[2].slice(0,3),
};

function progress(field:Field,filled:Field[]) {
  const step=(group:readonly Field[])=>1+group.filter(key=>filled.includes(key)).length+' / '+group.length;
  if(isPlanField(field))return '일정과 장비 · 선택 '+step(planFields);
  if(core.some(key=>key===field))return '기본 질문 '+step(core);
  return '추가 질문';
}

export function ExercisePanel({session,retry,busy,select,confirm,exclude,skip,children}:
  Pick<Chat,'session'|'retry'|'busy'|'select'|'confirm'|'exclude'|'skip'> & {children:ReactNode}) {
  const {answers,phase,done,pending,skipped,editing,suggested}=session;
  const held=phase==='held';
  if (phase==='questions' || (held && !Object.values(answers).some(Boolean))) return null;
  const next = nextField(session);
  const times=retry?.target==='minutes'?timeChoices(retry.question).map(time=>time==='60분'?'1시간':time):[];
  const unclearGoal=answers.goal && !personalGoal(answers.goal);
  const count=frequencyValue(answers.frequency??'');
  const days=weekdayValues(answers.weekdays??'');
  const activeEdit=!pending && !done && !held ? editing : undefined;
  const filled = fields.filter(field=>field!==activeEdit && (done || !pending?.[field]) && (answers[field] || skipped.includes(field)));
  return <section className="bc-answer bc-interview" aria-label="운동 상담 내용">
    {filled.length>0 && <div className="bc-record">
      {filled.map(field=><div key={field} className="bc-line">
        <span>{answers[field] ? labels[field]+' · '+answers[field] : '나중에 확인 · '+labels[field]}</span>
        {!done && !held && !pending && <button type="button" disabled={busy} aria-label={labels[field]+' 수정'}
          onClick={()=>select(field,'')}>수정</button>}
      </div>)}
    </div>}
    {!held && !pending && !editing && unclearGoal && <div role="alert">
      <p>계획에 반영할 목표를 하나 골라 주세요. 다른 답변은 그대로 유지돼요.</p>
      {!done && <div className="bc-choices">
        <ReplyButtons options={goalChoices} disabled={busy} onSelect={value=>select('goal',value)}/>
      </div>}
    </div>}
    {!held && !pending && !editing && count && days && count>days.length &&
      <p role="alert">주 {count}회에 비해 가능한 요일이 {days.length}일뿐이에요. 횟수나 요일을 다시 확인해 주세요.</p>}
    {held ? <p>기존에 선택한 여건이에요. 제한을 먼저 확인해야 하므로 운동 상담은 보류했어요.</p>
      : pending && !done ? <ProposalReview session={session} busy={busy} confirm={confirm} exclude={exclude}/> : !done && unclearGoal && !editing ? null : !done && next ? <>
        <small>{editing
          ? labels[next]+' 수정 중'+(answers[next] ? ' · 기존 답변 '+answers[next] : '')
          : suggested===next ? '로컬 AI가 고른 다음 질문' : progress(next,filled)}</small>
        {isPlanField(next) ? <PlanQuestion key={next} field={next} session={session} busy={busy} select={select} skip={skip}/> : <>
        {next==='goal' && !editing && <p>답변을 고르거나 직접 적어 주세요. 답변을 바탕으로 일주일 계획을 만들어요.</p>}
        <strong>{next==='goal'?'운동으로 가장 바라는 변화가 뭔가요?':questions[next][0]}</strong>
        {next!=='goal' && <p>{next==='minutes'?'평소에 낼 수 있는 시간을 기준으로 계획을 만들어요.':questions[next][1]}</p>}
        <div className="bc-choices" data-duration={next==='minutes'}>
          <ReplyButtons options={times.length && next==='minutes'?[...new Set([...times,...options[next]])]:options[next]} disabled={busy} onSelect={option=>select(next,next==='minutes' && option==='1시간'?'60분':option)}/>
          <button type="button" disabled={busy} onClick={skip}>{editing?'수정 취소':'이번 질문 건너뛰기'}</button>
        </div>
        </>}
      </> : Object.keys(answers).length
        ? <p>내 계획을 만들고 대화로 바꿀 수 있어요.</p>
        : <p>{done?'답변하려면 ‘대화 이어가기’를 눌러 주세요.':'답변할 항목 옆의 ‘수정’을 눌러 주세요.'}</p>}
    {children}
  </section>;
}

function ProposalReview({session,busy,confirm,exclude}:Pick<Chat,'session'|'busy'|'confirm'|'exclude'>) {
  const {answers,pending}=session;
  const reviewing=fields.filter(key=>pending?.[key]);
  const multiple=reviewing.length>1;
  const label=goalLabel(pending?.goal??'');
  return <>
    <strong>{multiple ? '항목별로 확인해 주세요' : '이렇게 이해했는데 맞나요?'}</strong>
    <div className="bc-record">
      {reviewing.map(key=><div className="bc-line bc-proposal" key={key}>
        <div>
          <span>{labels[key]} · {pending?.[key]}</span>
          {key==='goal' && label!==pending?.goal && <small>{label?'계획에 반영할 목표 · '+label:'이 답변을 확인한 뒤 계획에 쓸 목표를 하나 골라 주세요.'}</small>}
          {answers[key] && answers[key]!==pending?.[key] && <small>기존 답변 · {answers[key]}</small>}
        </div>
        {multiple && <div className="bc-actions">
          <button type="button" disabled={busy} aria-label={labels[key]+' 제안 확인'}
            onClick={()=>confirm(true,key)}>확인</button>
          <button type="button" disabled={busy} aria-label={labels[key]+' 제안 제외'}
            onClick={()=>exclude(key)}>제외</button>
        </div>}
      </div>)}
    </div>
    <div className="bc-choices">
      <button type="button" className="primary" disabled={busy} onClick={()=>confirm(true)}>
        {multiple ? '모두 맞아요' : '맞아요'}
      </button>
      <button type="button" disabled={busy} onClick={()=>confirm(false)}>다시 답하기</button>
    </div>
  </>;
}

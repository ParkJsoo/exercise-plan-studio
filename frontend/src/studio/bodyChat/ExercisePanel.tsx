import { ReplyButtons } from '../ReplyButtons';
import { questions } from '../visit/interview/policy';
import { fields, labels, nextField, type Field } from './interview';
import type { Chat } from './useBodyChat';

const options:Record<Field,string[]>={
  goal:['체력 키우기','체지방 관리','근력 키우기'],
  barrier:[...questions.barrier[2],'혼자 하니 재미가 없어요'],
  support:questions.support[2],
  availability:questions.availability[2],
  activity:['거의 하지 않아요','생활 속 걷기','규칙적인 운동'],
  place:['집','야외','운동 시설'],
  minutes:['10분','20분','30분','아직 몰라요'],
  experience:questions.experience[2].slice(0,3),
};

export function ExercisePanel({session,busy,select,confirm,exclude,skip}:
  Pick<Chat,'session'|'busy'|'select'|'confirm'|'exclude'|'skip'>) {
  const {answers,phase,done,pending,skipped,editing,suggested}=session;
  const held=phase==='held';
  if (phase==='questions' || (held && !Object.values(answers).some(Boolean))) return null;
  const next = nextField(session);
  const reviewing = fields.filter(field=>pending?.[field]);
  const prompt = next==='goal' ? '운동으로 가장 바라는 변화가 뭔가요?' : next && questions[next][0];
  const activeEdit=!pending && !done && !held ? editing : undefined;
  const filled = fields.filter(field=>field!==activeEdit && (answers[field] || skipped.includes(field)));
  return <section className="bc-answer bc-interview" aria-label="운동 상담 내용">
    {filled.length>0 && <div className="bc-record">
      {filled.map(field=><div key={field} className="bc-line">
        <span>{answers[field] ? labels[field]+' · '+answers[field] : '나중에 확인 · '+labels[field]}</span>
        {!done && !held && !pending && <button type="button" disabled={busy} aria-label={labels[field]+' 수정'}
          onClick={()=>select(field,'')}>수정</button>}
      </div>)}
    </div>}
    {held ? <p>기존에 선택한 여건이에요. 제한을 먼저 확인해야 하므로 운동 상담은 보류했어요.</p>
      : pending && !done ? <>
        <strong>이렇게 이해했는데 맞나요?</strong>
        <div className="bc-record">
          {reviewing.map(k=><div className="bc-line" key={k}>
            <span>{labels[k]} · {pending[k]}</span>
            {reviewing.length>1 && <button type="button" disabled={busy} aria-label={labels[k]+' 제안 제외'}
              onClick={()=>exclude(k)}>제외</button>}
          </div>)}
        </div>
        {fields.some(k=>pending[k] && answers[k] && answers[k]!==pending[k]) &&
          <p>확인하면 기존 답변 중 위 항목만 바뀌어요.</p>}
        <div className="bc-choices">
          <button type="button" className="primary" disabled={busy} onClick={()=>confirm(true)}>맞아요</button>
          <button type="button" disabled={busy} onClick={()=>confirm(false)}>다시 답하기</button>
        </div>
      </> : !done && next ? <>
        <small>{editing
          ? labels[next]+' 수정 중'+(answers[next] ? ' · 기존 답변 '+answers[next] : '')
          : suggested===next ? '로컬 AI가 고른 다음 질문' : '운동 상담'}</small>
        <strong>{prompt}</strong>
        {next!=='goal' && <p>{questions[next][1]}</p>}
        <div className="bc-choices">
          <ReplyButtons options={options[next]} disabled={busy} onSelect={option=>select(next,option)}/>
          <button type="button" disabled={busy} onClick={skip}>{editing?'수정 취소':'이번 질문 건너뛰기'}</button>
        </div>
      </> : <p>전문가와 상의할 내용이에요. 현재 불편한 증상과 운동 제한을 함께 확인한 뒤 종목과 분량을 정하세요.</p>}
  </section>;
}

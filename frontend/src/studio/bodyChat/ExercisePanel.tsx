import { ReplyButtons } from '../ReplyButtons';
import { fields } from './session';
import type { Chat } from './useBodyChat';

const steps = {
  goal: ['목표', '운동으로 가장 바라는 변화가 뭔가요?', '체력 키우기', '체지방 관리', '근력 키우기'],
  activity: ['평소 활동', '요즘 주로 어떤 활동을 하세요?', '거의 하지 않아요', '생활 속 걷기', '규칙적인 운동'],
  place: ['장소', '어디에서 할 수 있나요?', '집', '야외', '운동 시설'],
  minutes: ['가능 시간', '한 번에 낼 수 있는 시간은 얼마인가요?', '10분', '20분', '30분', '아직 몰라요'],
};

export function ExercisePanel({session,busy,select}: Pick<Chat,'session'|'busy'|'select'>) {
  const {answers,phase,done}=session;
  const held=phase==='held';
  if (phase==='questions' || (held && !Object.values(answers).some(Boolean))) return null;
  const next = fields.find(field=>!answers[field]);
  return <div className="bc-answer">
    {fields.map(field=>answers[field] && <div key={field} className="bc-line">
      <span>{steps[field][0]} · {answers[field]}</span>
      {!done && !held && <button type="button" disabled={busy} aria-label={steps[field][0]+' 수정'}
        onClick={()=>select(field,'')}>수정</button>}
    </div>)}
    {held ? <p>기존에 선택한 여건이에요. 제한을 먼저 확인해야 하므로 운동 상담은 보류했어요.</p> : !done && next ? <>
      <strong>{steps[next][1]}</strong>
      <div className="bc-choices">
        <ReplyButtons options={steps[next].slice(2)} disabled={busy} onSelect={option=>select(next,option)}/>
      </div>
    </> : <p>전문가와 상의할 내용이에요. 운동 경험과 현재 불편한 증상, 운동 제한을 함께 확인한 뒤 종목과 분량을 정하세요.</p>}
  </div>;
}

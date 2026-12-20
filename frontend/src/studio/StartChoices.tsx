import { ArrowRight, CalendarPlus, ClipboardCheck, MessagesSquare, NotebookPen } from 'lucide-react';
import './startChoices.css';

const plans = [
  { id: 'new', title: '케이스로 계획 만들기', detail: '목표와 일정에 맞춰 주차별 운동을 구성합니다.', Icon: CalendarPlus },
  { id: 'import', title: '기존 계획 검토하기', detail: '계획을 붙여넣고 운동량과 휴식을 점검합니다.', Icon: ClipboardCheck },
] as const;

export function StartChoices({ begin, chooseVisit }: {
  begin: (kind: 'new' | 'import') => void;
  chooseVisit: (button: HTMLButtonElement, startMemo: boolean) => void;
}) {
  return (
    <section className="start-choices" aria-labelledby="task-heading">
      <h1 id="task-heading" tabIndex={-1}>작업 선택</h1>
      <div className="start-paths">
        <div className="visit-start">
          <MessagesSquare size={30} aria-hidden="true"/>
          <h2 id="visit-task">1회 상담·실천 안내</h2>
          <p>오늘의 질문과 합의한 내용을 회원용 안내문으로 정리합니다.</p>
          <div className="visit-methods">
            <button type="button" className="primary start-memo" onClick={event=>chooseVisit(event.currentTarget,true)}>
              <NotebookPen size={19} aria-hidden="true"/>메모로 상담 시작
            </button>
            <button type="button" className="start-card" aria-describedby="visit-task"
              onClick={event=>chooseVisit(event.currentTarget,false)}>
              항목별로 입력
            </button>
          </div>
        </div>
        <div className="plan-paths">
          {plans.map(({ id, title, detail, Icon }) => (
            <div key={id} className="start-row">
              <button type="button" className="start-card" data-path={id} aria-label={title}
                aria-describedby={'task-detail-'+id} onClick={()=>begin(id)}>
                <Icon className="task-icon" aria-hidden="true" size={24}/>
                <strong>{title}</strong>
                <span className="choice-detail" id={'task-detail-'+id}>{detail}</span>
                <ArrowRight aria-hidden="true" className="choice-chevron" size={20}/>
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

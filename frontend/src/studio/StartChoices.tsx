import './startChoices.css';

const paths = [
  { id: 'new', title: '케이스로 계획 만들기', detail: '회원의 목표와 일정에 맞춰 운동을 구성합니다.' },
  { id: 'import', title: '기존 계획 검토하기', detail: '계획을 붙여넣고 운동량과 휴식을 점검합니다.' },
  { id: 'visit', title: '1회 상담·실천 안내', detail: '상담 요점과 안내문을 작성합니다.' },
] as const;

export function StartChoices({ begin, chooseVisit }: {
  begin: (kind: 'new' | 'import') => void;
  chooseVisit: (button: HTMLButtonElement, startMemo: boolean) => void;
}) {
  return (
    <section className="start-choices" aria-labelledby="task-heading">
      <h1 id="task-heading" tabIndex={-1}>작업 선택</h1>
      <div className="start-paths">
        {paths.map(({ id, title, detail }) => (
          <div key={id} className="start-row">
            <button type="button" className="start-card" data-path={id}
              aria-label={title} aria-describedby={'task-detail-'+id}
              onClick={event => id === 'visit' ? chooseVisit(event.currentTarget,false) : begin(id)}>
              <strong>{title}</strong>
              <span className="choice-detail" id={'task-detail-'+id}>{detail}</span>
              <svg aria-hidden="true" className="choice-chevron" width="21" height="21" viewBox="0 0 24 24"
                fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 12h16m-7-7 7 7-7 7"/>
              </svg>
            </button>
            {id==='visit' && <button type="button" className="start-memo"
              onClick={event=>chooseVisit(event.currentTarget,true)}>메모로 상담 시작</button>}
          </div>
        ))}
      </div>
    </section>
  );
}

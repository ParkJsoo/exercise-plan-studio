import './startChoices.css';

const icons = {
  new: <path d="M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18m-9 3v5m-2.5-2.5h5"/>,
  import: <path d="M14 5h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m0-2h7v4H8zM8 14l2.5 2.5L16 11"/>,
  visit: <path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-6 4v-4a2 2 0 0 1-1-2V6a2 2 0 0 1 2-2Zm2 6h10m-10 4h6"/>,
};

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
              <svg className="task-icon" aria-hidden="true" width="28" height="28" viewBox="0 0 24 24"
                fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                {icons[id]}
              </svg>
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

import './startChoices.css';

const paths = [
  { id: 'new', title: '케이스로 계획 만들기', detail: '회원의 목표와 시간, 장비, 운동 제한에 맞춰 초안을 만들고 수정합니다.' },
  { id: 'import', title: '기존 계획 검토하기', detail: '계획을 텍스트로 붙여넣고 원문과 대조해 빠진 운동량이나 휴식을 보완합니다.' },
  { id: 'visit', title: '1회 상담·실천 안내', detail: '방문자의 질문과 함께 정한 행동이나 추가 확인 사항을 안내문으로 정리합니다.' },
] as const;

function PathArt({ path }: { path: typeof paths[number]['id'] }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 100 80" className="choice-art"
      fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      {path === 'new' && <>
        <rect x="13" y="15" width="67" height="53" rx="7" fill="white"/>
        <path d="M13 31h67M29 10v11m34-11v11"/>
        <path d="M23 44h9m10 0h9m10 0h9M23 56h9m10 0h9" strokeWidth="7" opacity=".22"/>
        <path d="M42 44h9M23 56h9" strokeWidth="7"/>
        <circle cx="75" cy="57" r="15" fill="currentColor"/>
        <path d="M68 57h14m-7-7v14" stroke="white" strokeWidth="3"/>
      </>}
      {path === 'import' && <>
        <rect x="15" y="14" width="49" height="55" rx="5" fill="currentColor" opacity=".18" stroke="none"/>
        <rect x="23" y="8" width="49" height="55" rx="5" fill="white"/>
        <path d="M33 19h15" strokeWidth="4"/>
        <path d="M33 30h29M33 39h17M33 48h13" opacity=".46"/>
        <circle cx="68" cy="47" r="15" fill="white" strokeWidth="3.5"/>
        <path d="m79 58 10 10" strokeWidth="6"/>
        <path d="m61 47 5 5 9-10" strokeWidth="3"/>
      </>}
      {path === 'visit' && <>
        <path d="M34 49V18a7 7 0 0 1 7-7h39a7 7 0 0 1 7 7v22a7 7 0 0 1-7 7h-4v10L62 47H41" fill="currentColor"/>
        <path d="M48 23h24M56 33h16" stroke="white"/>
        <path d="M13 34a7 7 0 0 1 7-7h30a7 7 0 0 1 7 7v18a7 7 0 0 1-7 7H35L21 70V59h-1a7 7 0 0 1-7-7Z" fill="white"/>
        <path d="M26 43h.1m9 0h.1m9 0h.1" strokeWidth="5"/>
      </>}
    </svg>
  );
}

export function StartChoices({ begin, chooseVisit }: {
  begin: (kind: 'new' | 'import') => void;
  chooseVisit: (button: HTMLButtonElement) => void;
}) {
  return (
    <section className="start-choices" aria-labelledby="task-heading">
      <h1 id="task-heading" tabIndex={-1}>작업 선택</h1>
      <div className="start-paths">
        {paths.map(({ id, title, detail }) => (
          <button type="button" key={id} className="start-card" data-path={id}
            aria-label={title} aria-describedby={'task-detail-'+id}
            onClick={event => id === 'visit' ? chooseVisit(event.currentTarget) : begin(id)}>
            <span className="choice-preview"><PathArt path={id}/></span>
            <strong>{title}</strong>
            <span className="choice-detail" id={'task-detail-'+id}>{detail}</span>
            <svg aria-hidden="true" className="choice-chevron" width="21" height="21" viewBox="0 0 24 24"
              fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 12h16m-7-7 7 7-7 7"/>
            </svg>
          </button>
        ))}
      </div>
      <div className="scope-note">
        성인의 체력 증진·체성분 관리·근력·근비대와 담당자가 확인한 재활 범위를 지원합니다.
        {' '}앱이 제안한 운동량은 전문가가 검토할 초안이며 회원의 수행 능력이나 임상적 안전성을 보장하지 않습니다.
      </div>
    </section>
  );
}

import { ArrowRight, CalendarPlus, ClipboardCheck, MessagesSquare, NotebookPen, UserPlus } from 'lucide-react';
import type { VisitMode } from './StudioFrame';
import './startChoices.css';

const plans = [
  { id: 'new', title: '케이스로 계획 만들기', detail: '목표와 일정을 입력해 1~8주 운동계획을 만듭니다.', Icon: CalendarPlus },
  { id: 'import', title: '기존 계획 검토하기', detail: '작성해 둔 계획을 붙여넣고 운동량과 휴식을 점검합니다.', Icon: ClipboardCheck },
] as const;

type Stage='setup'|'work'|'output';
type Progress={
  mode:'new'|'import'; stage:Stage; hasDraft:boolean; edition:number; date:string;
  savedId?:string; dirty:boolean; memberInfo:boolean; reviewing:boolean;
  open:(stage:Stage)=>void; newMember:()=>void;
};

function ResumePlan({progress:p}:{progress:Progress}) {
  const actions=[
    {stage:'setup',label:'계획 조건'},
    ...(p.hasDraft?[{stage:'work' as const,label:p.reviewing?'검토 이어가기':'초안 편집'}]:[]),
    ...(p.edition?[{stage:'output' as const,label:'회원용 확정본'}]:[]),
  ] as const;
  return <section className="case-context" aria-labelledby="resume-title">
    <div>
      <h2 id="resume-title">{p.stage==='output'?'운동계획 전달':p.stage==='work'?'운동계획 편집·검토':p.mode==='new'?'새 계획 준비 중':'기존 계획 입력 중'}</h2>
      <div className="plan-meta">
        {p.date && <span>{p.date} 시작</span>}
        {!!p.edition && <span>확정본 {p.edition}판 선택</span>}
        {p.savedId && <span>작업 {p.savedId}</span>}
      </div>
      <span className={p.dirty?'unsaved-plan':undefined}>{p.dirty?'저장하지 않은 변경이 있습니다':'이 기기에 저장됨'}</span>
    </div>
    <nav aria-label="계획 작성 단계">
      {[...actions].sort((a,b)=>Number(b.stage===p.stage)-Number(a.stage===p.stage)).map(({stage,label})=>
        <button type="button" key={stage} className={stage===p.stage?'primary':undefined} onClick={()=>p.open(stage)}>
          {label}{stage===p.stage && <ArrowRight size={18} aria-hidden="true"/>}
        </button>)}
    </nav>
  </section>;
}

export function StartChoices({ begin, chooseVisit, progress }: {
  begin: (kind: 'new' | 'import') => void;
  chooseVisit: (button: HTMLButtonElement, mode: VisitMode) => void;
  progress?:Progress;
}) {
  return (
    <section className="start-choices" aria-labelledby="task-heading">
      <div className="start-heading">
        <h1 id="task-heading" tabIndex={-1}>{progress?'작업 이어가기':'작업 선택'}</h1>
        {progress && <button type="button" onClick={progress.newMember}><UserPlus size={18} aria-hidden="true"/>새 회원 시작</button>}
      </div>
      {progress && <>
        <ResumePlan progress={progress}/>
        <h2 className="other-tasks">같은 회원으로 다른 작업</h2>
      </>}
      <div className="start-paths">
        <div className="visit-start">
          <MessagesSquare size={30} aria-hidden="true"/>
          <h2 id="visit-task">1회 상담·실천 안내</h2>
          <p id="visit-start-hint">{progress?.memberInfo
            ? '회원 정보와 운동 제한을 가져와 질문과 상담 내용을 항목별로 적습니다.'
            : progress?'짧은 메모나 항목별 답변으로 오늘 전달할 안내문을 만듭니다.'
            : '기본 정보를 적고 면담을 시작하세요. 답변에 따라 다음 질문을 제안합니다.'}</p>
          <div className={progress?"visit-methods":"visit-methods start-consultation"}>
            {!progress && <button type="button" className="primary start-visit" onClick={event=>chooseVisit(event.currentTarget,'guided')}>
              상담 시작 <ArrowRight size={19} aria-hidden="true"/>
            </button>}
            {!progress?.memberInfo && <button type="button" className={progress?"primary start-memo":"start-card start-memo"} onClick={event=>chooseVisit(event.currentTarget,'memo')}>
              <NotebookPen size={19} aria-hidden="true"/>메모로 상담 시작
            </button>}
            <button type="button" className="start-card" aria-describedby="visit-task visit-start-hint"
              onClick={event=>chooseVisit(event.currentTarget,'visit')}>
              항목별로 입력
            </button>
          </div>
        </div>
        <div className="plan-paths">
          {plans.filter(path=>path.id!==progress?.mode).map(({ id, title, detail, Icon }) => (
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

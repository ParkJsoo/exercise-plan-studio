import { useState, type ComponentType } from 'react';
import { ScanLine } from 'lucide-react';
import { ArrowRight, CalendarPlus, ClipboardCheck, MessagesSquare, NotebookPen, UserPlus } from 'lucide-react';
import type { VisitMode } from './StudioFrame';
import './startChoices.css';

const plans = [
  { id: 'new', title: '새 운동계획 만들기', detail: '목표와 일정에 맞춰 1~8주 계획을 짭니다.', Icon: CalendarPlus },
  { id: 'import', title: '기존 계획 검토하기', detail: '계획을 붙여넣고 운동량과 휴식을 확인하세요.', Icon: ClipboardCheck },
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
  const [Chat,setChat] = useState<ComponentType<{close:()=>void}>>();
  const [loading,setLoading] = useState(false);
  const [failed,setFailed] = useState(false);
  async function openChat() {
    setLoading(true);
    setFailed(false);
    try {
      const {BodyChat} = await import('./BodyChat');
      setChat(()=>BodyChat);
    } catch { setFailed(true); }
    finally { setLoading(false); }
  }
  return (
    <section className="start-choices" aria-labelledby="task-heading">
      <div className="start-heading">
        <h1 id="task-heading" tabIndex={-1}>{progress?'작업 이어가기':'작업 선택'}</h1>
        {progress && <button type="button" onClick={progress.newMember}><UserPlus size={18} aria-hidden="true"/>새 회원 시작</button>}
      </div>
      {!progress && <>
        <button type="button" className="body-entry" onClick={openChat} disabled={loading} aria-haspopup="dialog">
          <ScanLine aria-hidden="true" size={28}/>
          <span><strong>체성분 상담</strong>인바디 결과를 함께 읽고 궁금한 점을 물어보세요.</span>
          <ArrowRight aria-hidden="true" size={21}/>
        </button>
        {loading && <p role="status">상담 화면을 여는 중입니다.</p>}
        {failed && <p role="alert">상담 화면을 열지 못했어요. 연결을 확인하고 다시 시도하세요.</p>}
        {Chat && <Chat close={()=>setChat(undefined)}/>}
      </>}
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
            : 'AI 면담으로 안내문을 만들고, 필요하면 운동계획까지 이어가세요.'}</p>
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

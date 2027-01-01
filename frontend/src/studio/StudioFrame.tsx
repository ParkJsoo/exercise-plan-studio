import { useId, useRef, useState, type MouseEventHandler, type ReactNode } from 'react';
import { ArrowLeft, Activity, ChevronRight, FolderOpen, Save, UserPlus } from 'lucide-react';
import './studioFrame.css';

export type VisitMode='visit'|'memo'|'guided';
export type Entry='new'|'import'|VisitMode|'restore'|'archive'|'backup';
type Action = MouseEventHandler<HTMLButtonElement>;

export function StudioHeader({home,newMember,title,visit=false,disabled=false,save,dirty,children}:{
  home?:Action; newMember?:Action; title?:ReactNode; visit?:boolean; disabled?:boolean;
  save?:Action; dirty?:boolean; children?:ReactNode;
}) {
  const homeLabel=visit?'시작 화면으로':'시작으로';
  const nextLabel=visit?'다음 방문자 시작':'새 회원 시작';
  return <header className="studio-header no-print">
    <div className="studio-brand">
      {home ? <button type="button" className="return-start" onClick={home} aria-label={homeLabel}
        title={homeLabel} disabled={disabled}>
        <ArrowLeft size={20} aria-hidden="true"/><span>{homeLabel}</span>
      </button> : <>
        <Activity size={26} strokeWidth={3} aria-hidden="true"/>
        <span className="brand-name">운동상담 스튜디오</span>
      </>}
      {title && <div className="task-title">{title}</div>}
    </div>
    {!home && <a className="personal-return" href="./">개인 상담 홈</a>}
    {(newMember || children || save) && <div className="header-tools">
      {children}
      {save && <button type="button" className="header-save" disabled={disabled} onClick={save}
        aria-label="이 기기에 저장" title="이 기기에 저장" data-dirty={dirty} aria-describedby={dirty?'dirty-state':undefined}>
        <Save size={18} aria-hidden="true"/><span>저장</span>
        {dirty && <span className="visually-hidden" id="dirty-state">저장하지 않은 변경</span>}
      </button>}
      {newMember && <button type="button" onClick={newMember} disabled={disabled} aria-label={nextLabel} title={nextLabel}>
        <UserPlus size={18} aria-hidden="true"/><span>{nextLabel}</span>
      </button>}
    </div>}
  </header>;
}

type StepLink={name:string; open:()=>void};
export function WorkflowSteps({labels,active,links=[]}:{
  labels:string[]; active:number; links?:(StepLink|undefined)[];
}) {
  return <ol className="workflow-steps no-print" aria-label="작업 진행 단계">
    {labels.map((label,i)=>{
      const link=links[i];
      const caption=<><span aria-hidden="true">{i+1}</span>{link?.name??label}</>;
      return <li key={label} aria-current={active===i?'step':undefined}>
        {i>0 && <ChevronRight aria-hidden="true" size={15}/>}
        {link ? <button type="button" onClick={link.open}>{caption}</button> : caption}
      </li>;
    })}
  </ol>;
}

export function StorageBar({start=false,status,save,automatic,lock,children,info,records,onCollapse}:{
  start?:boolean;status?:string;save?:ReactNode;automatic?:ReactNode;lock?:ReactNode;
  children:ReactNode;info:ReactNode;records?:ReactNode;onCollapse?:()=>void;
}) {
  const [expanded,setExpanded]=useState(false);
  const panel=useRef<HTMLDivElement>(null);
  const toggle=useRef<HTMLButtonElement>(null);
  const id=useId();
  function collapse() {
    onCollapse?.();
    setExpanded(false);
  }
  const title=<strong><FolderOpen size={22} aria-hidden="true"/>이 기기의 작업</strong>;
  // Keep the backup dialog mounted across the start-to-editor transition.
  return <div className={start?'storage-bar':'storage-bar storage-tools'} onKeyDown={event=>{
    if(event.key!=='Escape' || !expanded || event.defaultPrevented || event.nativeEvent.isComposing ||
      (event.target as HTMLElement).closest('dialog'))return;
    collapse();
    toggle.current?.focus();
  }}>
    {!start && <div className="save-state">
      {status && <strong>{status}</strong>}
      {save}
      {automatic}
      {lock}
      <button type="button" ref={toggle} className="storage-toggle" aria-controls={id} aria-expanded={expanded}
        onClick={()=>{
          if(expanded)return collapse();
          setExpanded(true);
          requestAnimationFrame(()=>panel.current?.scrollIntoView({block:'nearest'}));
        }}>저장본·백업</button>
    </div>}
    <div className="storage-panel" ref={panel} id={id} hidden={!start && !expanded}>
      <div className="frame-actions">{start && <>{title}{save}{automatic}</>}{children}{start && lock}</div>
      {records}
      {info}
    </div>
  </div>;
}

export function StudioFooter({hidden,start=false,status,save,restore,automatic,lock,backup,archive}:{
  hidden?:boolean;start?:boolean;status?:string;save?:()=>void;restore:()=>void;automatic?:ReactNode;lock?:ReactNode;backup:ReactNode;archive?:(button:HTMLButtonElement)=>void;
}) {
  return (
    <footer hidden={hidden} className="studio-footer no-print">
      <StorageBar start={start} status={status} automatic={automatic} lock={lock}
        save={save && <button className="save-current" type="button" onClick={save}>{status?'작업 저장':'이 기기에 작업 저장'}</button>}
        info={
          <div className="frame-info">
            <details>
              <summary>저장 안내 및 지원 범위</summary>
              <p>공용 기기에서는 저장하지 마세요. 저장한 작업은 이 브라우저에 암호화해 보관합니다. 회원 정보, 계획, 확정 이력, 확인값, 작성 중인 TUG와 정정 이력이 포함됩니다. 체성분 원본과 확인 전 입력은 제외합니다.</p>
              <p>불러오면 현재 초안이 저장본으로 바뀝니다. 저장한 자료를 모두 지우려면 브라우저에서 이 사이트의 데이터를 삭제하세요.</p>
              <p>성인의 체력 증진, 체성분 관리, 근력, 근비대와 담당자가 확인한 재활 범위를 지원합니다. 앱이 제안한 운동량은 전문가가 검토할 초안이며 회원의 수행 능력이나 임상적 안전성을 보장하지 않습니다.</p>
              <div className="frame-notices">
                <a href="/licenses/pdf-components.txt" target="_blank" rel="noopener noreferrer">PDF·글꼴</a>
                {import.meta.env.PROD && <a href="/licenses/dependencies.md" target="_blank" rel="noopener noreferrer">웹 의존성</a>}
              </div>
            </details>
          </div>
        }>
        <button type="button" onClick={restore}>저장한 운동계획</button>
        {start && archive && <button type="button" onClick={event=>archive(event.currentTarget)}>저장한 상담</button>}
        {backup}
      </StorageBar>
    </footer>
  );
}

// A downloaded edition and a restorable workspace have different lifetimes.
export function OutputSaveNotice({changed,bodyPending,save,collection,stale=false}:{
  changed:boolean; bodyPending:boolean; save:()=>void; stale?:boolean; collection:'저장한 운동계획'|'저장한 상담';
}) {
  return <aside className="output-save no-print" aria-label="확정 후 작업 보관">
    <div>
      {stale ? <p role="alert">저장본이 바뀌었거나 확인할 수 없습니다. 이 화면을 닫기 전에 ‘저장본·백업 → 백업·복원’에서 현재 작업을 내보내세요.</p> : <>
        <strong>{changed ? '저장하지 않은 변경' : '마지막 저장 이후 작업 변경 없음'}</strong>
        {changed ? <p>PDF 다운로드와 작업 저장은 별개예요. 공용 기기에서는 저장하지 마세요.</p>
          : <p>이 브라우저에서 ‘상담 도구 → {collection}’으로 다시 열 수 있어요.</p>}
      </>}
      {bodyPending && <p>체성분 원본과 확인 전 입력은 저장에서 제외됩니다.</p>}
    </div>
    {changed && !stale && <button type="button" onClick={save}>이 브라우저에 저장</button>}
  </aside>;
}

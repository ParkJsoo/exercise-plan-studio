import { ArrowLeft, CalendarDays, ClipboardCheck, Dumbbell, ShieldCheck, UserRound } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { revealField } from './disclosure';
import { goals } from './MemberEditor';
import type { Member } from './model';

export function WorkSummary({member, open, toggle, children}:{
  member:Member; open:boolean; toggle:(trigger:HTMLButtonElement)=>void; children:ReactNode;
}) {
  const equipment=member.inventory ? member.inventory.places.map(p=>p.name+' '+p.items.length+'종').join(' · ')
    : member.equipment.join(' · ');
  return <div className="work-summary" data-open={open}>
    <strong><UserRound size={18} aria-hidden="true"/>{goals[member.goal]}</strong>
    <dl className="member-summary">
      <div><dt>가능 횟수</dt><dd>{member.daysPerWeek==null?'미확인':'주 '+member.daysPerWeek+'회'}</dd></div>
      <div><dt>회당 시간</dt><dd>{member.minutes==null?'미확인':member.minutes+'분'}</dd></div>
    </dl>
    <span>{equipment || '장비 확인 필요'}</span>
    <button id="edit-member" type="button" aria-expanded={open} aria-controls="work-member" onClick={event=>toggle(event.currentTarget)}>
      {open?'회원 정보 닫기':'회원 정보 확인·수정'}
    </button>
    {children}
  </div>;
}

const sections=[
  ['intake-basics', '기본·일정', CalendarDays],
  ['work-training', '경험·장비', Dumbbell],
  ['work-check', '건강·제한', ShieldCheck],
] as const;

// Scroll the form, not the plan next to it. On smaller screens the document owns the scroll.
export function scrollMemberField(target:HTMLElement, top=false) {
  const fields=target.closest<HTMLElement>('.member-fields');
  if(!fields || fields.scrollHeight<=fields.clientHeight) {
    target.scrollIntoView({block:top?'start':'center'});
    return;
  }
  const rect=target.getBoundingClientRect();
  const offset=top || rect.height>=fields.clientHeight ? 16 : (fields.clientHeight-rect.height)/2;
  fields.scrollTop+=rect.top-fields.getBoundingClientRect().top-offset;
  fields.closest('#work-member')?.scrollIntoView({block:'nearest'});
}

export function WorkMember({open, back, toReview, review, changed, pending, children}:{
  open:boolean; back:()=>void; toReview:boolean; review:()=>void; changed:boolean; pending:boolean; children:ReactNode;
}) {
  const panel=useRef<HTMLElement>(null);
  useEffect(()=>{
    if(!open)return;
    const compact=window.matchMedia('(max-width:1100px)');
    let frame=0;
    function refocus() {
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        const field=document.activeElement;
        if(field instanceof HTMLElement && panel.current?.contains(field)) {
          if(field.closest('.member-fields'))scrollMemberField(field);
          else field.scrollIntoView({block:'nearest'});
        }
      });
    }
    compact.addEventListener('change',refocus);
    return ()=>{
      cancelAnimationFrame(frame);
      compact.removeEventListener('change',refocus);
    };
  },[open]);

  function jump(id:string) {
    const heading=panel.current?.querySelector<HTMLElement>('#'+id);
    revealField(heading);
    heading?.focus({preventScroll:true});
    if(heading) scrollMemberField(heading, true);
  }
  return <aside ref={panel} id="work-member" aria-label="회원 정보" tabIndex={-1} hidden={!open}
    onKeyDown={event=>{
      if(event.key==='Escape' && !event.defaultPrevented && !event.nativeEvent.isComposing &&
        !(event.target as HTMLElement).closest('dialog,select,[role=listbox]')) {
        event.preventDefault();
        back();
      }
    }} className="member-sidebar work-task">
    <div className="member-tools">
      <h2>회원 정보 수정</h2>
      <p aria-live="polite">{pending?'작성 중인 운동 조건을 적용하거나 취소하세요.':
        changed?'조건이 바뀌었습니다. 기존 운동과 분량을 다시 검토하세요.':
        '입력한 조건은 바로 반영되며 현재 운동과 분량은 유지됩니다.'}</p>
    </div>
    <nav aria-label="회원 정보 바로가기" className="member-shortcuts">
        {sections.map(([id,title,Icon])=><button type="button" key={id} onClick={()=>jump(id)}>
          <Icon aria-hidden="true" size={16}/>{title}
        </button>)}
    </nav>
    <div className="member-fields">{children}</div>
    <div className="member-return">
      <button type="button" onClick={back}><ArrowLeft size={16} aria-hidden="true"/>{toReview?'검토로 돌아가기':'계획으로 돌아가기'}</button>
      <button type="button" className="primary" onClick={review}>
        <ClipboardCheck size={17} aria-hidden="true"/>{changed?'수정 후 재검토':'계획 검토하기'}
      </button>
    </div>
  </aside>;
}

import { onRecordHeading, revealField } from './disclosure';
import { Interview } from "./Interview";
import { CalendarDays, Dumbbell, History, ShieldCheck } from 'lucide-react';
import {supportsMixedPriority} from './plan/priority';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ExerciseChoices } from './ExerciseChoices';
import { TrainingResponseEditor, type ResponsePeriod } from './TrainingResponseEditor';
import { hasResponse } from './trainingResponse';
import { memoChecks, memoFields, memoText } from './memoDose';
import { weekdayNames } from './weekdays';
import { AssessmentEditor } from './AssessmentEditor';
import { ResistanceEditor } from './ResistanceEditor';
import { RehabSheet } from './RehabSheet';
import { createEntryId } from './entryId';
import { StartIndex, movementExperience } from './StartIndex';
import type { AllowedExercise, Fact, Member, Rehab, TrainingProfile } from './model';
import { CARDS, confirmedTraining, factReady } from './model';

export const goals: Record<Member['goal'], string> = {
  fitness: '체력 증진', body_composition: '체성분 관리', strength: '근력', hypertrophy: '근비대', rehab: '확인된 재활 범위',
};
const statuses: Record<Fact['status'], string> = { confirmed: '확인됨', unknown: '미확인', not_applicable: '해당 없음', conflict: '자료 간 상충' };
import { Field, ToolFields } from './EquipmentFields';
export { Field, ToolFields };
import { EquipmentEditor } from './EquipmentEditor';
import { factComplete, confirmationSummary, QuickNumber, ScheduleWish, RecordSource, SourceShortcut, type FactKey } from './Intake';
import './memberForm.css';
export { EquipmentEditor };
function MemoField({field,value,onChange}:{
  field:keyof typeof memoFields;value:string;onChange:(value:string)=>void;
}) {
  const label=(field==='information'?'내용 · ':'')+memoFields[field];
  return <label className="studio-field"><span>{field==='information'?'내용':field==='experience'?'운동 경험':'현재 활동'}</span>
    <textarea className="member-memo" id={'member-'+field} aria-label={label} rows={2}
      placeholder={field==='experience'?'예) 스쿼트, 실내 자전거':field==='activity'?'예) 출퇴근 걷기 주 3회, 20분씩':'확인한 환경이나 이번에 합의한 내용'}
      value={value} onChange={e=>onChange(e.target.value)}/>
  </label>;
}

export function FactEditor({ label, fact, onChange, freshSource, reuse }: {
  label:string; fact:Fact; onChange:(f:Fact)=>void; freshSource?:boolean;
  reuse?:{member:Member;target:FactKey};
}) {
  const restriction=label==='운동 제한' || label==='담당자 운동 제한';
  const options=restriction?{unknown:'미확인',not_applicable:'운동 제한 없음 확인',confirmed:'운동 제한 있음 · 내용 기록',conflict:'자료 간 상충'}:statuses;
  const choose=(status:Fact['status'])=>{
    if (restriction && status==='not_applicable' && fact.status!=='not_applicable' &&
        (fact.value.trim() || (!freshSource && (fact.source.trim() || fact.confirmedAt)) || fact.status==='confirmed' || fact.status==='conflict')) {
      if(!window.confirm('이전 제한 기록을 다시 확인했습니까? 기존 내용은 남습니다. 제한이 없음을 확인한 경우에만 내용을 직접 정정하고 출처와 날짜를 다시 기록하세요.')) return;
      onChange({...fact,status,source:'',confirmedAt:''});
    } else onChange({...fact,status});
  };
  const complete=reuse ? factComplete(reuse.member,reuse.target) :
    factReady(fact,label!=='활동·실천 여건') && !(fact.status==='not_applicable' && fact.value.trim());
  const status=complete ? options[fact.status] : fact.status==='conflict' ? '자료 간 상충' :
    fact.status==='unknown' ? '미확인' : '추가 확인 필요';
  const panel=useRef<HTMLDetailsElement>(null);
  // Changing a related field can invalidate a record while its summary is visible.
  useLayoutEffect(()=>{
    if(!complete && panel.current)panel.current.open=true;
  },[complete,fact.status]);
  return <details ref={panel} open className="record-panel" data-complete={complete} data-conflict={fact.status==='conflict'}>
    <summary>
      <strong>{label}</strong><span className="record-status">{status}</span>
      <span className="record-readout">
        {fact.value && <span>{fact.value}</span>}
        {(fact.source || fact.confirmedAt) && <small>{fact.source || '출처 미입력'} · {fact.confirmedAt || '확인일 미입력'}</small>}
      </span>
    </summary>
    <fieldset className="fact-field source-fact" aria-label={label} tabIndex={reuse ? -1 : undefined}>
      <label className="studio-field"><span>확인 상태</span><select aria-label={`확인 상태 · ${label}`} value={fact.status} onChange={e => choose(e.target.value as Fact['status'])}>{Object.entries(options).map(([v, title]) => <option value={v} key={v}>{title}</option>)}</select></label>
      {restriction && <p className="muted">{fact.status==='not_applicable'
        ? fact.value.trim()?'제한 내용이 남아 있습니다. 기록과 상태를 대조하세요. 제한이 있다면 ‘운동 제한 있음’을 선택하고, 없음이 확인되면 내용 칸을 비운 후 출처와 날짜를 확인하세요.':'제한이 없음을 확인한 출처와 날짜를 기록하세요.'
        :'제한이 없음을 확인한 경우에만 ‘운동 제한 없음 확인’을 선택하세요.'}</p>}
      {label==='기본 정보·환경' ?
        <MemoField field="information" value={fact.value} onChange={value=>onChange({...fact,value})}/> :
        (!restriction || fact.status!=='not_applicable' || fact.value.trim()) && <Field shortLabel="내용" label={`내용 · ${label}`} value={fact.value} onChange={value => onChange({ ...fact, value })} />}
      <div className="field-pair"><Field shortLabel="출처" label={`출처 · ${label}`} value={fact.source} onChange={source => onChange({ ...fact, source })} />
        <Field shortLabel="확인일" label={`확인일 · ${label}`} type="date" value={fact.confirmedAt} onChange={confirmedAt => onChange({ ...fact, confirmedAt })} /></div>
      {reuse && <RecordSource {...reuse} onChange={onChange}/>}
    </fieldset>
  </details>;
}
function IntakeSection({compact,group,title,status,children}:{
  compact:boolean;group:'training'|'check';title:string;status:string;children:ReactNode;
}) {
  const Icon=group==='check'?ShieldCheck:Dumbbell;
  if (!compact) return <><h3 className="member-subheading" id={'work-'+group} tabIndex={-1}><Icon aria-hidden="true"/>{title}</h3>{children}</>;
  return <details className={'member-section member-'+group}>
    <summary onClick={group==='check'?onRecordHeading:undefined}>
      <strong><Icon aria-hidden="true"/>{title}</strong><span>{status}</span>
    </summary>
    {children}
  </details>;
}

export function MemberEditor({ member, period, onChange, onPendingChange, draftError, compact=false }: { compact?:boolean; draftError?:string; onPendingChange?:(pending:boolean)=>void; member: Member; period?:ResponsePeriod; onChange: (v: Member) => void }) {
  // Only offer local reconfirmation for edits to one previously checked response.
  const [freshRestriction,setFreshRestriction]=useState<Fact>();
  const [pending,setPending]=useState<{member:Member;cardId:string}>();
  const change = (patch: Partial<Member>, responseId?:string) => {
    const next={ ...member, ...patch, revision: member.revision + 1 };
    if (member.memoContext && !patch.memoContext) {
      next.memoContext={...member.memoContext};
      for(const key of Object.keys(memoFields) as (keyof typeof memoFields)[]) {
        if (memoText(next,key)!==memoText(member,key)) delete next.memoContext[key];
      }
    }
    setPending(responseId ? {member:next,cardId:responseId} : undefined);
    onChange(next);
  };
  function selectMemo(field:keyof typeof memoFields,quote:string) {
    const input=document.getElementById('member-'+field) as HTMLTextAreaElement|null;
    if (!input) return;
    revealField(input);
    const index=input.value.indexOf(quote);
    input.focus({preventScroll:true});
    if(index>=0) input.setSelectionRange(index,index+quote.length);
    input.scrollIntoView({block:'center'});
  }
  const [needsCheck,setNeedsCheck]=useState(false);
  const [sharedSource,setSharedSource]=useState<Fact>();
  const grouped=sharedSource && [member.information,member.health,member.restrictions].every(
    f=>f.source===sharedSource.source && f.confirmedAt===sharedSource.confirmedAt
  );
  const factual = (patch: Partial<Member>) => {
    if(member.information.status==='confirmed') setNeedsCheck(true);
    change({ ...patch, information: { ...member.information, status: member.information.status==='conflict' ? 'conflict' : 'unknown' } });
  };
  const rehab = member.rehab;
  const emptyRehab = rehab?.status === 'unknown' && rehab.allowed.length === 0 && Object.entries(rehab).every(([key, value]) => key === 'status' || key === 'allowed' || value === '' || value == null);
  const profile = member.trainingProfile ?? { familiarResistanceIds: [], aerobicCardId: null, maxAerobicMinutes: null, maxResistanceSets: null };
  const records = profile.resistanceRecords ?? [];
  const checks=memoChecks(member);
  const directCount = records.filter(row => row.agreementOnly).length;
  const openMovements=useRef<() => void>(null);
  const preview=movementExperience(profile.familiarResistanceIds);
  const linked=!!preview && !!member.experienceFromMovements && member.experience===preview;
  const changeProfile = (patch: Partial<TrainingProfile>) => {
    const trainingProfile={...profile,...patch};
    if(trainingProfile.leadResistanceId && !trainingProfile.familiarResistanceIds.includes(trainingProfile.leadResistanceId))
      delete trainingProfile.leadResistanceId;
    if(linked && patch.familiarResistanceIds) {
      const experience=movementExperience(patch.familiarResistanceIds);
      factual({trainingProfile,experience,experienceFromMovements:!!experience});
    } else factual({trainingProfile});
  };
  const changeRehab = (patch: Partial<Rehab>) => change({ rehab: { ...rehab!, status:rehab!.status==='conflict'?'conflict':'unknown', ...patch } });
  const editOrder=(index:number, patch:Partial<AllowedExercise>)=>changeRehab({
    allowed:rehab!.allowed.map((r,n)=>n===index?{...r,orderId:r.orderId??createEntryId(),...patch}:r)
  });
  function selectAllowed(index: number, exerciseId: string) {
    const current = rehab!.allowed[index];
    if (current.exerciseId === exerciseId) return;
    const populated = Object.entries(current).some(([k,v]) => k !== 'exerciseId' && k!=='orderId' && v != null && v !== '');
    if (populated && !window.confirm('다른 운동으로 바꾸면 이 항목의 기존 허용 조건이 지워집니다. 새 지시를 입력하시겠습니까?')) return;
    changeRehab({
      allowed: rehab!.allowed.map((r,n) => n === index ? { exerciseId, orderId:createEntryId(), intensity: '', instructions: '' } : r) });
  }
  const limits=(
      <div className="field-pair start-limits">
        <Field label="확인한 회당 유산소 시간 상한 (분, 선택)" type="number" min={0.1} max={240} step="any" value={profile.maxAerobicMinutes}
          onChange={value => changeProfile({ maxAerobicMinutes: value === '' ? null : Number(value) })} />
        <Field label="확인한 운동당 세트 상한 (선택)" type="number" min={1} max={20} value={profile.maxResistanceSets}
          onChange={value => changeProfile({ maxResistanceSets: value === '' ? null : Number(value) })} />
      </div>
  );
  return <div className="member-editor" data-shared-source={!!grouped}>
    <div id="intake-basics" tabIndex={-1}>
      <div className="field-pair intake-basics">
        <label className="member-goal"><span>우선 목표</span>
          <select aria-label="우선 목표 / 케이스" value={member.goal} onChange={e => factual({ goal: e.target.value as Member['goal'] })}>
            {Object.entries(goals).map(([v, title]) => <option key={v} value={v}>{title}</option>)}
          </select>
        </label>
        <label className="member-age"><span>나이</span>
          <span className="number-field"><input aria-label="실제 나이" aria-describedby={draftError ? "draft-error" : undefined} type="number" inputMode="numeric" min={0} max={120} value={member.age??''}
            onChange={e=>factual({age:e.target.value===''?null:Number(e.target.value)})}/><span>세</span></span>
        </label>
      </div>
      <div className="field-pair intake-availability">
        <QuickNumber label="주당 가능 횟수" prefix="주당 가능 횟수" unit="회" max={7} values={[2,3,4,5]} value={member.daysPerWeek} onChange={daysPerWeek=>factual({daysPerWeek})}/>
        <QuickNumber label="회당 가능 시간 (분)" prefix="회당 가능 시간" unit="분" max={240} values={[20,30,45,60]} value={member.minutes} onChange={minutes=>factual({minutes})}/>
      </div>
      <ScheduleWish member={member}/>
      {needsCheck && member.information.status==='unknown' && <div className="recheck-member" role="status">
        회원 정보가 바뀌어 기본 정보·환경을 다시 확인해야 합니다.
        <button type="button" onClick={e=>{
          const editor=e.currentTarget.closest('.member-editor');
          const field=editor?.querySelector<HTMLElement>('button[data-basic=true]:enabled') ??
            editor?.querySelector<HTMLElement>('select[aria-label="확인 상태 · 기본 정보·환경"]');
          revealField(field);
          field?.focus({preventScroll:true});
          field?.scrollIntoView({block:'center'});
        }}>기본 정보 재확인</button>
      </div>}
      {draftError && <p className="draft-error" id="draft-error" role="alert">{draftError}</p>}
    </div>
    {compact && !rehab && member.goal!=="rehab" && <Interview member={member} factual={factual} change={change}/>}
    <div className="schedule-options">
    {!rehab && member.goal !== 'rehab' && <details className="fact-field recent-sessions" tabIndex={-1}>
      <summary><strong><History aria-hidden="true"/>최근 7일 운동·희망 일정 (선택)</strong>
        <span>{[member.recentSessions!=null && '최근 7일 '+member.recentSessions+'회',
          member.recentResistanceDays!=null && '근력 '+member.recentResistanceDays+'일'].filter(Boolean).join(' · ')}</span>
      </summary>
      <h4>최근 7일 운동 기록</h4>
      <div className="field-pair">
        <Field label="최근 7일 운동 횟수" type="number" min={0} value={member.recentSessions??null}
          onChange={v=>factual({recentSessions:v===''?null:Number(v)})}/>
        <Field label="최근 7일의 마지막 날" type="date" value={member.recentWeekEnd??''}
          onChange={recentWeekEnd=>factual({recentWeekEnd})}/>
      </div>
      <QuickNumber label="이 중 근력운동을 한 날 (일)" unit="일" values={[0,1,2,3]} min={0} max={7} value={member.recentResistanceDays??null}
        onChange={recentResistanceDays=>factual({recentResistanceDays})}/>
      <p className="muted">걷기만 했다면 0일, 모르면 빈칸으로 두세요. 하루 두 번 해도 1일입니다.</p>
      {member.recentSessions!=null && member.recentResistanceDays!=null && member.recentResistanceDays>member.recentSessions &&
        <p className="studio-notice error" role="alert">근력운동 일수가 전체 운동 횟수보다 많습니다.</p>}
      {member.recentResistanceDays===0 && !!member.recentSessions && (member.goal==='strength'||member.goal==='hypertrophy') && member.preferredDaysPerWeek==null &&
        <p className="studio-notice">최근 근력운동은 0일입니다. 아래 희망 횟수에 시작 횟수를 정하세요.</p>}
      {member.recentSessions===0 && member.preferredDaysPerWeek==null && <p className="studio-notice">최근 0회입니다. 새 초안의 시작 횟수를 아래 희망 횟수에 정하세요.</p>}
      <h4>희망 일정</h4>
      {compact && member.daysPerWeek!=null && member.daysPerWeek>1 && member.daysPerWeek<=7 &&
        <div className="wish-shortcut" role="group" aria-label="주당 희망 횟수 정하기">
          <span>더 적게 시작하려면</span>
            {Array.from({length:member.daysPerWeek-1},(_,i)=>i+1).map(n=>
              <button type="button" key={n} aria-pressed={member.preferredDaysPerWeek===n}
                onClick={()=>change({preferredDaysPerWeek:member.preferredDaysPerWeek===n?null:n})}>주 {n}회</button>)}
        </div>}
      {(member.goal==='strength'||member.goal==='hypertrophy') &&
        <p className="muted">희망 횟수, 확인한 근력운동 일수, 전체 운동 횟수 순으로 일정을 정합니다. 시간은 상한으로 사용합니다.</p>}
      <div className="field-pair">
        <Field label="희망 횟수 (주당)" type="number" min={1} max={member.daysPerWeek ?? 7} value={member.preferredDaysPerWeek ?? null}
          onChange={v=>change({preferredDaysPerWeek:v===''?null:Number(v)})}/>
        <Field label="희망 시간 이내 (회당 분)" type="number" min={1} max={member.minutes ?? 240} value={member.preferredMinutes ?? null}
          onChange={v=>change({preferredMinutes:v===''?null:Number(v)})}/>
      </div>
    </details>}
    <details className="fact-field weekday-editor" tabIndex={-1}>
      <summary><strong><CalendarDays aria-hidden="true"/>운동 가능 요일 · {member.availableWeekdays==null?'미지정':member.availableWeekdays.map(d=>weekdayNames[d-1]).join('·') || '선택 필요'}</strong></summary>
      <p className="muted">실제로 가능한 요일만 고르세요. 일정은 시작일부터 7일씩 나눠 날짜 간격을 고르게 배치합니다. 직접 작성하거나 가져온 날짜는 검토할 때 대조합니다.</p>
      <div className="available-days">{weekdayNames.map((name,i)=>{
        const selected=member.availableWeekdays?.includes(i+1) ?? false;
        return <button key={name} type="button" aria-label={name+'요일 가능'} aria-pressed={selected}
          onClick={()=>change({availableWeekdays:selected?member.availableWeekdays!.filter(d=>d!==i+1):
            [...member.availableWeekdays??[],i+1].sort((a,b)=>a-b)})}>{name}</button>;
      })}</div>
      {member.availableWeekdays!=null && <>
        {!member.availableWeekdays.length && <p role="alert">가능한 요일을 선택하거나 미지정으로 바꾸세요.</p>}
        <button onClick={()=>change({availableWeekdays:null})} type="button">요일 미지정으로 변경</button>
      </>}
    </details>
    </div>
    <IntakeSection compact={compact} group="training" title="운동 경험과 장비"
      status={[member.experience && '경험',member.activity && '현재 활동',member.assessments?.length ? '보행 검사 '+member.assessments.length+'건' : '',
        member.inventory ? '장소 '+member.inventory.places.length+'곳' : member.equipment.length ? '장비 '+member.equipment.length+'종' : '',
        records.length ? '수행 기록 '+records.length+'건' : ''].filter(Boolean).join(' · ') || '입력하기'}>
    <div className="field-pair intake-notes">
      <div>
        <MemoField field="experience" value={member.experience} onChange={experience => factual({ experience,experienceFromMovements:false })} />
        {!rehab && member.goal!=='rehab' && (linked || !member.experience) &&
          <button type="button" className="experience-jump" onClick={()=>openMovements.current?.()}>{linked?'연결한 동작 보기':'확인한 동작으로 입력'}</button>}
        {linked && <p className="muted">직접 수정하면 목록과의 연결이 해제됩니다.</p>}
      </div>
      <MemoField field="activity" value={member.activity} onChange={activity => factual({ activity })} />
    </div>
    <AssessmentEditor value={member.assessments} onChange={assessments=>change({assessments})}/>
    <div id="intake-gear" tabIndex={-1}><EquipmentEditor member={member} onChange={factual}/></div>
    {(rehab || member.goal==='rehab') && <p className="muted">재활 장비 설정은 아래 허용표에 별도로 기록하세요.</p>}
    {!rehab && member.goal !== 'rehab' && <details className="fact-field resistance-settings" tabIndex={-1}>
      <summary><span>확인한 동작과 시작 분량 (선택)</span>
        {records.length > directCount && <span className="muted"> · 수행 기록 {records.length-directCount}건 · 시작량 선택 {records.filter(row => !row.agreementOnly && row.start).length}건</span>}
        {directCount > 0 && <span className="muted"> · 시작량 직접 입력 {directCount}건</span>}
      </summary>
      <StartIndex ref={openMovements} records={records} selected={profile.familiarResistanceIds}
        onSelect={familiarResistanceIds=>changeProfile({familiarResistanceIds})}>
        <p className="muted">직접 확인한 동작을 고르고 기본 정보·환경에서 출처와 확인일을 확인하세요.</p>
        <label className="check-line"><input type="checkbox" checked={!!profile.familiarOnly}
          onChange={e=>changeProfile({familiarOnly:e.target.checked})}/>확인한 저항운동만 사용</label>
        <p className="muted">{profile.familiarOnly
          ? '일반 기간 계획에서 회차별로 가능한 동작을 목적별 한 가지씩 최대 세 가지로 구성합니다. 수기·가져오기와 운동 교체에도 같은 목록을 적용합니다.'
          : '기본 설정은 확인한 동작을 우선하고, 다른 운동도 초안과 대안에 포함합니다.'}</p>
      </StartIndex>
      {profile.familiarResistanceIds.length>0 && <>
        <label className="studio-field"><span>먼저 할 저항운동 (선택)</span>
          <select aria-label="먼저 할 저항운동 (선택)" value={profile.leadResistanceId??''} onChange={e=>changeProfile({leadResistanceId:e.target.value||undefined})}>
            <option value="">기본 순서</option>
            {CARDS.filter(c=>profile.familiarResistanceIds.includes(c.id)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <p className="muted">새 초안에 이 동작이 포함된 날에만 저항운동 중 첫 순서로 놓습니다. 시간이 부족하면 다른 조절 가능한 동작의 세트부터 줄입니다.</p>
      </>}
      {preview && (!member.experience || linked) && <div className="experience-link">
        <strong>{linked?'운동 경험에 연결됨':'운동 경험으로 사용할 동작'}</strong>
        <p>{preview}</p>
        {linked ? <p>선택을 바꾸면 운동 경험도 바뀝니다. 경험을 직접 수정하면 연결이 해제됩니다.</p> :
          <button type="button" onClick={()=>factual({experience:preview,experienceFromMovements:true})}>
            운동 경험에 연결
          </button>}
      </div>}
      <ResistanceEditor member={member} period={period}
        reconfirm={pending?.member===member ? {cardId:pending.cardId, confirm:()=>{
          change({information:{...member.information,status:'confirmed'}});
        }} : undefined}
        onChange={(resistanceRecords,selection,responseId) => {
          const trainingProfile={...profile,resistanceRecords};
          if(selection) change({trainingProfile});
          else if(responseId && (confirmedTraining(member) || (pending?.member===member && pending.cardId===responseId)))
            change({trainingProfile,information:{...member.information,status:'unknown'}},responseId);
          else changeProfile({resistanceRecords});
        }}/>
      <label className="studio-field aerobic-start">
        <span>현재 수행을 확인한 유산소 운동 (선택)</span>
        <select aria-label="현재 수행을 확인한 유산소 운동 (선택)" value={profile.aerobicCardId ?? ''} onChange={e => changeProfile({ mixedPriority:undefined, startAerobicMinutes:null, aerobicCardId: e.target.value === 'walk' ? 'walk' : e.target.value === 'cycle' ? 'cycle' : null })}>
          <option value="">선택 없음</option>
          <option value="walk">걷기</option>
          <option value="cycle">고정식 자전거</option>
        </select>
      </label>
      <p className="muted">기본 순서에서 수행을 확인한 유산소 운동은 체력 증진에서는 저항운동 뒤에, 체성분 관리에서는 준비운동 뒤에 넣습니다. 근력·근비대 초안은 시작 시간을 정했을 때만 유산소를 포함합니다.</p>
      {profile.aerobicCardId && supportsMixedPriority(member) && <>
        <label className="studio-field"><span>혼합 회차 우선순위 (선택)</span>
          <select aria-label="혼합 회차 우선순위 (선택)" value={profile.mixedPriority??''} onChange={e=>changeProfile({mixedPriority:e.target.value==='aerobic'?'aerobic':e.target.value==='resistance'?'resistance':undefined})}>
            <option value="">목표별 기본 순서</option><option value="resistance">저항운동 먼저 · 세트 우선</option>
            <option value="aerobic">유산소 먼저 · 시간 우선</option>
          </select>
        </label>
        <p className="muted">새 초안에서 준비운동 뒤의 순서와 시간이 부족할 때 먼저 유지할 분량입니다. 선택한 시작량과 확인된 상한이 우선합니다.</p>
      </>}
      {profile.aerobicCardId && <>
        <Field label="합의한 회당 유산소 시작 시간 (분)" type="number" min={0.1} max={profile.maxAerobicMinutes ?? 240} step="any"
          value={profile.startAerobicMinutes ?? null} onChange={v=>changeProfile({startAerobicMinutes:v===''?null:Number(v)})}/>
        <p className="muted">초안에 넣을 실제 분량입니다. 운동을 바꾸면 새로 정하세요. 시간 상한은 아래에서 따로 확인합니다.</p>
      </>}
      {limits}
      <p className="muted">상한과 합의한 시작량이 맞지 않으면 두 값을 다시 확인하세요. 합의한 시작량은 자동으로 줄이지 않습니다.</p>
    </details>}
    {(rehab || member.goal==='rehab') && <section className="order-note" aria-label="재활 지시와 대조할 회원 상한">
      <strong>회원에게 확인한 분량 상한</strong>
      {records.length > 0 && <p>일반 계획의 저항운동 입력은 유지됩니다. 재활 운동에는 일반 계획 시작량을 적용하지 않습니다.</p>}
      {records.map((row,index)=>row.response && hasResponse(row) && <details className="resistance-settings" key={row.cardId}>
        <summary>{CARDS.find(card=>card.id===row.cardId)?.name} · 수행 반응 확인</summary>
        <p>수행일 {row.performedOn || '미확인'} · {row.source || '출처 미확인'}<br/>기록이 잘못된 경우에만 정정하세요. 정정 후 기본 정보를 다시 확인하세요.</p>
        <TrainingResponseEditor row={row} member={member} period={period}
          onChange={next=>changeProfile({resistanceRecords:records.map((item,i)=>i===index?next:item)})}/>
      </details>)}
      <p>담당자 지시와 함께 적용합니다. 서로 맞지 않으면 두 기록의 출처와 적용 범위를 확인하세요. 값을 바꾸면 기본 정보·환경을 다시 확인해야 합니다.</p>
      {limits}
    </section>}
    </IntakeSection>
    <IntakeSection compact={compact} group="check" title="건강 상태와 운동 제한"
      status={confirmationSummary(member)}>
    <SourceShortcut member={member} onChange={patch=>{
      if(patch.information && patch.health && patch.restrictions) setSharedSource(patch.information);
      if(patch.restrictions) setFreshRestriction(patch.restrictions);
      change(patch);
    }}/>
    {grouped && <div className="interview-source">
      <span>세 항목 모두 {sharedSource.source} · {sharedSource.confirmedAt}</span>
      <button type="button" onClick={e=>{
        e.currentTarget.closest('.member-editor')?.querySelectorAll<HTMLDetailsElement>('.record-panel')
          .forEach(panel=>panel.open=true);
        setSharedSource(undefined);
      }}>출처·확인일 수정</button>
    </div>}
    <FactEditor label="기본 정보·환경" fact={member.information} onChange={information => {setNeedsCheck(false);change({information});}}
      reuse={{member,target:'information'}}/>
    {records.filter(hasResponse).map(row=><button key={row.cardId} type="button" onClick={()=>{
      const field=Array.from(document.querySelectorAll<HTMLElement>('[data-response]')).find(el=>el.dataset.response===row.cardId);
      const training=field?.closest<HTMLDetailsElement>('.member-training');
      if(training)training.open=true;
      const settings=field?.closest('details');
      if (settings) settings.open=true;
      const result=field?.querySelector<HTMLElement>('.response-result');
      result?.focus(); result?.scrollIntoView({block:'center'});
    }}>{CARDS.find(card=>card.id===row.cardId)?.name} 반응 비교로 이동</button>)}
    {!!checks.length && <section className="memo-dose" aria-label="메모의 합의량 대조" tabIndex={-1}>
      <strong>메모의 합의량 대조 · {checks.filter(c=>c.status==='linked').length}/{checks.length}건 일치</strong>
      <p>원문과 장비를 확인하세요. 연결하면 같은 동작과 장비의 모든 회차에 적용할 시작량이 바뀝니다. 기존 계획은 재검토 후 따로 수정하세요.</p>
      {!confirmedTraining(member) && <p className="resistance-warning">위 기본 정보·환경의 내용과 출처, 확인일을 대조하고 확인 상태를 선택하세요.</p>}
      {checks.map(({source,detail,candidate,equipment,status,agreement,field,other,context},i)=><div key={i}>
        <small>{memoFields[field]} · {status==='linked'?'일치':status==='conflict'?'상충':agreement?'연결 확인':'해석 보류'}</small>
        <q>{source}</q>
        <p className={status==='linked'?'':'resistance-warning'}>{detail}</p>
        {candidate && <><p>적용 장비 · {equipment}</p>
          <button type="button" disabled={!confirmedTraining(member)} onClick={()=>{
            const existing=records.some(r=>r.cardId===candidate.cardId);
            const resistanceRecords=existing?records.map(r=>r.cardId===candidate.cardId?candidate:r):[...records,candidate];
            change({trainingProfile:{...profile,resistanceRecords}});
          }}>원문 확인 후 {agreement?.name} 시작량 연결</button></>}
        {other && <><small>{memoFields[other.field]} · 상충</small><q>{other.quote}</q>
          <button type="button" onClick={()=>selectMemo(other.field,other.quote)}>다른 원문 수정</button></>}
        {context && <button type="button" disabled={!confirmedTraining(member)} onClick={()=>{
          const raw=memoText(member,field),saved=member.memoContext?.[field];
          const lines=saved?.raw===raw?saved.lines:[];
          change({memoContext:{...member.memoContext,[field]:{raw,lines:status==='linked'
            ? lines.filter(line=>line!==source):[...lines,source]}}});
        }}>{status==='linked'?'참고 확인 취소':'운동량·제한 지시가 없는 참고 문장으로 확인'}</button>}
        {status!=='linked' && !candidate && <>
          {!agreement && !context && status!=='conflict' && <p>확인한 저항운동은 ‘이번 합의 · 맨몸 스쿼트 2세트 × 8회, 휴식 60초’처럼 한 문장씩 적으세요. 미확인 값은 추정하지 마세요.</p>}
          <button type="button" onClick={()=>selectMemo(field,source)}>{memoFields[field]} 원문 수정</button>
        </>}
      </div>)}
      <button type="button" onClick={()=>{
        const settings=document.querySelector<HTMLDetailsElement>('.resistance-settings');
        if (settings) { const group=settings.closest<HTMLDetailsElement>('.member-training'); if(group)group.open=true; settings.open=true; settings.focus(); settings.scrollIntoView({block:'start'}); }
      }}>수행 동작·시작량 확인하기</button>
    </section>}
    <FactEditor label="현재 증상·건강 확인" fact={member.health} onChange={health => change({ health })}
      reuse={{member,target:'health'}}/>
    <FactEditor label="운동 제한" freshSource={member.restrictions===freshRestriction} fact={member.restrictions} onChange={restrictions => change({ restrictions })}
      reuse={{member,target:'restrictions'}}/>
    <ExerciseChoices member={member} startDate={period?.startDate} onPendingChange={onPendingChange} onChange={exerciseChoices=>factual({exerciseChoices})}/>
    <section className="rehab-editor" tabIndex={-1}>
      {(rehab || member.goal==='rehab') && <>
        <h3>담당자가 확인한 재활 허용 범위</h3>
        <p>담당자가 허용한 운동과 분량을 기록하세요. 목표를 바꿔도 계속 적용됩니다. 프로토콜 추천과 단계 판정은 지원하지 않습니다.</p>
      </>}
      {emptyRehab && <button onClick={() => factual({ rehab: null })}>작성 전 허용 범위 입력 취소</button>}
      {!rehab ? <button onClick={() => change({ rehab: { status: 'unknown', protocol: '', version: '', source: '', stage: '', functionalStatus: '', restrictions: '', progression: '', confirmedBy: '', confirmedAt: '', allowed: [] } })}>재활 허용 범위 입력</button> : <RehabSheet
        rehab={rehab} inventory={!!member.inventory} statuses={statuses}
        changeRehab={changeRehab} editOrder={editOrder} selectAllowed={selectAllowed}/>}
    </section>
    </IntakeSection>
  </div>;
}

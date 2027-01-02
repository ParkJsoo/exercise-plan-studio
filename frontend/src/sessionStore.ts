import type { Dispatch, SetStateAction } from 'react';
import { create } from 'zustand';
import { emptyDraft } from './studio/bodyRows';
import { metrics, type Metric } from './studio/bodyMeasurement';
import { currentReport, edition, questions, type Review, type Question } from './studio/explanation';
import type { Interests } from './studio/intent';
import { sections, type Signal } from './studio/intake';
import { fresh } from './studio/intakeState';
import type { Comparison } from './studio/Adjustment';
import type { Settings } from './studio/week';

const key = 'studio.session.v1';
const source = key + '.preview';
export type Applied = {sheet:string;revision:number;settings:Settings;edition:number;updates:string[]};
export type AdjustmentDraft = {
  text:string; risk?:Signal; erased:(Metric|'date')[]; touched:boolean; other:boolean;
};
export const blankChange = ():AdjustmentDraft => ({text:'',erased:[],touched:false,other:false});
export const initial = (): Interests => ({ topics: [], days: [], place: '', minutes: '' });
const stages = ['first','effort','walk','stop','review','skip','hold','delivered'] as const;
export type Stage = typeof stages[number];
export const newDelivery = (edition=0,retry=false) => ({edition,retry,stage:'first' as Stage,skipped:false,message:''});

function blank() {
  return {
    started:false, consulting:false, lastDate:'', draft:emptyDraft(), review:null as Review|null,
    writing:false, text:'', question:null as Question|null, interests:initial(),
    state:fresh(), pending:false, editing:false, signal:undefined as Signal|undefined,
    warnings:[] as Signal[], baseline:undefined as Comparison|undefined,
    applied:undefined as Applied|undefined, delivery:newDelivery(),
    risk:null as Exclude<Signal['level'],'outside'>|null, correction:false, adjustment:blankChange(),
    hasFile:false,
  };
}
type Session = ReturnType<typeof blank>;
const memory = {file:null as File|null, storageError:false, previewError:false};
function restore(): Session & typeof memory {
  const empty = {...blank(),...memory};
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return empty;
    const data = JSON.parse(raw);
    if (data.version!==edition || data.started!==true || typeof data.draft?.sheet!=='string' ||
      !data.state?.answers || !Number.isInteger(data.state.step) || data.state.step<0 || data.state.step>sections.length ||
      !Array.isArray(data.warnings) || !Array.isArray(data.interests?.topics) ||
      !Array.isArray(data.interests.days) || !Array.isArray(data.state.corrections) ||
      (data.question && !Object.hasOwn(questions,data.question) && !['swimming','conversion'].includes(data.question)))
      throw Error();
    const {draft,state,adjustment,delivery} = data;
    if (!Number.isInteger(draft.revision) || typeof draft.date?.value!=='string' ||
      metrics.some(({id})=>typeof draft.rows?.[id]?.value!=='string' || typeof draft.rows[id].unit!=='string') ||
      !Array.isArray(adjustment?.erased) || typeof adjustment.text!=='string' ||
      typeof data.text!=='string' || !Number.isInteger(delivery?.edition) ||
      (delivery.stage && !stages.includes(delivery.stage)) ||
      Object.values(state.answers).some(v=>typeof v!=='string') ||
      (state.settings && (!state.settings.picks || !state.settings.caps ||
        ['lifts','walkDays','commute','liftDays'].some(k=>!Array.isArray(state.settings[k]))))) throw Error();
    const saved:Session = {...blank(),...data,delivery:{...newDelivery(),...delivery}};
    if (!Object.hasOwn(questions,data.question)) saved.question=null;
    if (saved.signal?.level==='check' && saved.signal.field && saved.signal.reason.endsWith(' · 잘 모르겠어요')) {
      saved.state.answers[saved.signal.field]='잘 모르겠어요';
      saved.signal=undefined;
    }
    delete draft.history;
    // Earlier drafts treated the percentage as a separate editable measurement.
    if (draft.rows.fatPercent.value) {
      draft.rows.fatPercent=empty.draft.rows.fatPercent;
      draft.revision++;
      saved.applied=undefined;
      saved.adjustment=blankChange();
      saved.consulting=false;
      saved.state.agreed=undefined;
      saved.state.settings=undefined;
    }
    for (const {id} of metrics) draft.rows[id].value=draft.rows[id].value.trim();
    if (!currentReport(saved.draft,saved.review)) saved.review=null;
    if (saved.adjustment.touched && (!saved.review || !saved.consulting || saved.writing ||
      saved.state.agreed!==draft.revision || !saved.state.settings)) {
      saved.signal=saved.signal ?? saved.adjustment.risk ?? {level:'check',reason:'조율 중 확인하지 않은 변경'};
      saved.adjustment=blankChange();
    }
    if (saved.applied && saved.review && saved.applied.sheet===draft.sheet &&
        saved.applied.revision===draft.revision && saved.applied.edition===saved.delivery.edition && saved.state.settings &&
        JSON.stringify(saved.state.settings)===JSON.stringify(saved.applied.settings)) {
      saved.applied.settings=saved.state.settings;
    } else saved.applied=undefined;
    const restored = {...saved,...memory};
    if (saved.hasFile) {
      restored.previewError=true;
      try {
        const preview=JSON.parse(sessionStorage.getItem(source) || 'null');
        if (preview?.sheet===saved.draft.sheet && ['image/jpeg','image/png','application/pdf'].includes(preview.type)) {
          const bytes=Uint8Array.from(atob(preview.data),c=>c.charCodeAt(0));
          restored.file=new File([bytes],'report',{type:preview.type});
          restored.previewError=false;
        }
      } catch { /* The numeric draft remains usable without a preview. */ }
    }
    return restored;
  } catch {
    forget(key);
    forget(source);
    return {...empty,storageError:true};
  }
}

export const useStudio = create<Session & typeof memory>(() => restore());
type Store = ReturnType<typeof useStudio.getState>;
export function useField<K extends keyof Store>(key:K):[Store[K],Dispatch<SetStateAction<Store[K]>>] {
  const value = useStudio(s=>s[key]);
  return [value,next=>useStudio.setState(old=>({
    // Settings alone do not identify a plan. Changing an answer or interest
    // invalidates the applied edition even if the same settings are reselected.
    ...((key==='state' || key==='interests') && old.applied ? {
      applied:undefined,delivery:newDelivery(old.delivery.edition,old.delivery.retry),
    } : {}),
    [key]: typeof next==='function' ? next(old[key]) : next,
  }))];
}

function forget(name:string) {
  try { sessionStorage.removeItem(name); } catch { /* Storage may be disabled. */ }
}

// Keep the potentially large preview separate. Never sacrifice typed edits to keep a file.
let reading:FileReader|undefined;
function cacheFile(file: File|null, sheet:string) {
  if (reading) {
    reading.onloadend=null;
    reading.abort();
    reading=undefined;
  }
  forget(source);
  if (!file) return;
  const reader = reading = new FileReader();
  reader.onloadend=()=>{
    if (useStudio.getState().draft.sheet!==sheet || useStudio.getState().file!==file) return;
    try {
      if (typeof reader.result!=='string') throw Error();
      sessionStorage.setItem(source,JSON.stringify({sheet,type:file.type,data:reader.result.split(',')[1]}));
    } catch { useStudio.setState({previewError:true}); }
  };
  reader.readAsDataURL(file);
}

useStudio.subscribe((current,previous)=>{
  const {file,storageError,previewError,...snapshot}=current;
  if (previous.file!==file) cacheFile(file,snapshot.draft.sheet);
  if (!snapshot.started) return;
  const raw=JSON.stringify({...snapshot,version:edition});
  try {
    sessionStorage.setItem(key,raw);
  } catch {
    forget(source);
    try {
      sessionStorage.setItem(key,raw);
      if (!previewError && snapshot.hasFile) useStudio.setState({previewError:true});
    } catch {
      forget(key);
      if (!storageError) useStudio.setState({storageError:true});
    }
  }
});

export function replaceSheet(file:File|null) {
  const {delivery,warnings}=useStudio.getState();
  forget(source);
  forget(key);
  useStudio.setState({...blank(),...memory,started:true,delivery:newDelivery(delivery.edition,delivery.retry),warnings,file,hasFile:!!file},true);
}


export function clearSession() {
  forget(key);
  forget(source);
  useStudio.setState({...blank(),...memory},true);
}

// Cached documents must never revive an older draft after a reset in this tab.
if (typeof window !== 'undefined') window.addEventListener('pagehide',event=>{
  if (!event.persisted) return;
  document.documentElement.hidden=true;
  if (reading) {
    reading.onloadend=null;
    reading.abort();
  }
});
if (typeof window !== 'undefined') window.addEventListener('pageshow',event=>{
  if (event.persisted) window.location.reload();
});

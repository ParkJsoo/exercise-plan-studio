import { createEntryId } from './entryId';
import { GOAL_LABELS } from './model';
import { loadWorkspace, WORKSPACE_STORAGE_KEY as legacy } from './storage';
import { vaultInfo, type VaultAccess } from './vault';
import { readVisit, visitPrefix } from './visitStorage';

export const newKey=()=>legacy+'.'+createEntryId();
export const workNumber=(key:string)=>key===legacy?'이전 저장본':key.slice(-8).toUpperCase();
export type WorkChoice={key:string; title:string; raw:string; invalid:boolean};

// Only skip vault access when there is definitely nothing to unlock.
export function archiveIsEmpty() {
  try {
    const {header,legacy}=vaultInfo(localStorage);
    return header===null && !legacy.length;
  } catch {
    return false; // Let the vault handle access errors and damaged storage.
  }
}

async function readChoices(
  db: Pick<VaultAccess,'read'>,
  keys: string[],
  titleFor: (raw:string|null, key:string)=>string|undefined,
) {
  const choices:WorkChoice[]=[];
  for(const key of keys) {
    try {
      const {raw,token}=await db.read(key);
      const title=titleFor(raw,key);
      if(title===undefined)continue;
      if(token===null)throw new Error();
      choices.push({key,raw:token,invalid:false,title});
    } catch {
      choices.push({key,raw:'',invalid:true,title:'읽기 실패 · 저장 자료 확인 필요'});
    }
  }
  return choices.sort((a,b)=>b.title.localeCompare(a.title));
}

export function savedChoices(db:Pick<VaultAccess,'read'|'planKeys'>) {
  return readChoices(db,db.planKeys(),(raw,key)=>{
    const saved=loadWorkspace({getItem:()=>raw},key);
    if(!saved)return;
    const date=saved.plan?.startDate??saved.setup.startDate;
    const goal=GOAL_LABELS[saved.plan?.goal??saved.member.goal];
    return date+' 시작 · '+(saved.plan?'확정 ':'준비 중 · 확정 ')+saved.finals.length+'건 · '+goal;
  });
}

export function visitChoices(db:Pick<VaultAccess,'read'|'allKeys'>) {
  const keys=db.allKeys().filter(k=>k.startsWith(visitPrefix));
  return readChoices(db,keys,(raw,key)=>{
    const {value}=readVisit({getItem:()=>raw},key.slice(visitPrefix.length));
    const pending=value.entries.filter(entry=>!entry.receipt).length;
    const latest=value.entries.at(-1)?.final;
    const history=pending?'미전달 '+pending+'건':'전달 확인';
    const status=value.handoffAt?'중단·인계':value.draft.handoff.active?'현장 대응 중 · 인계 대기':
      !latest?'작성 중':latest.revision===value.draft.revision?history:'작성 중 · 이전 판 '+history;
    return value.draft.date+' · '+status+' · '+value.draft.reason.slice(0,60);
  });
}

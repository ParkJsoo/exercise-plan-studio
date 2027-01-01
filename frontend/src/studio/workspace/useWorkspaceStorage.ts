import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { canonical, restoreDraft } from '../restoreDraft';
import { loadWorkspace, serializeWorkspace, type SavedWorkspace } from '../storage';
import { useUnsavedChanges } from '../ui/useUnsavedChanges';
import { useAutosave } from '../useAutosave';
import { usePlanArchive } from '../useWorkspaceArchive';
import { useVault } from '../VaultProvider';
import type { VaultAccess } from '../vault';
import { newKey, type WorkChoice } from '../workspaceArchive';
import { copyWorkspace } from './copyWorkspace';

type Message = string | {saved: string};
type Options = {
  workspace: SavedWorkspace;
  initialDraft: boolean;
  viewingOutput: boolean;
  choicePending: boolean;
  bodyDraftDirty: boolean;
  pendingChoice: () => boolean;
  message: Message;
  setMessage: (value: Message) => void;
  setError: (value: string) => void;
  canRestore: () => boolean;
  replaceWorkspace: (next: SavedWorkspace) => void;
};

function watchStorage(notify:()=>void) {
  window.addEventListener('storage',notify);
  window.addEventListener('pageshow',notify);
  document.addEventListener('visibilitychange',notify);
  return ()=>{
    window.removeEventListener('storage',notify);
    window.removeEventListener('pageshow',notify);
    document.removeEventListener('visibilitychange',notify);
  };
}

export function useWorkspaceStorage({
  workspace, initialDraft, viewingOutput, choicePending, bodyDraftDirty, pendingChoice,
  message, setMessage, setError, canRestore, replaceWorkspace,
}: Options) {
  const vault = useVault();
  const [workKey, setWorkKey] = useState(newKey);
  // The opaque storage token detects other writers. The canonical text tracks local edits.
  const baseline = useRef<string | null>(null);
  const workspaceText = useMemo(() => canonical(workspace), [workspace]);
  const [savedText, setSavedText] = useState(initialDraft ? '' : workspaceText);
  const changed = workspaceText !== savedText;
  const dirty = choicePending || changed || bodyDraftDirty;
  // A matching in-memory draft does not guarantee the saved edition still exists.
  const staleOutput=useSyncExternalStore(watchStorage,()=>{
    if(!viewingOutput || baseline.current===null)return false;
    try {return localStorage.getItem(workKey)!==baseline.current;}
    catch {return true;}
  });
  useEffect(()=>{
    if (typeof message !== 'string' && (staleOutput || message.saved !== workspaceText || choicePending)) setMessage('');
  },[message,workspaceText,choicePending,staleOutput]);
  useUnsavedChanges(dirty);

  function assertCurrent() {
    if (baseline.current !== null && localStorage.getItem(workKey) !== baseline.current)
      throw Error('다른 탭에서 저장본이 변경됐습니다. 현재 입력을 유지합니다. 최신 저장본을 확인하세요.');
  }

  async function persist(db:VaultAccess) {
    baseline.current=await db.write(workKey,serializeWorkspace(workspace),baseline.current);
    setSavedText(workspaceText);
  }
  const automatic=useAutosave(workKey,workspaceText,changed,choicePending,persist,staleOutput);
  function saveLocal() {
    if(pendingChoice())return;
    setError('');setMessage('');
    void vault.run(async db=>{
      await persist(db);
      setMessage({saved:workspaceText});
    },setError);
  }

  function switchTo(next: SavedWorkspace, key: string, token: string | null, saved: string, notice: string) {
    setWorkKey(key);
    baseline.current = token;
    setSavedText(saved);
    replaceWorkspace(next);
    setMessage(notice);
  }

  function duplicateDraft() {
    const expected = baseline.current;
    if (!workspace.plan || dirty || !expected) return;
    if (!window.confirm('같은 회원의 계획을 새 작업으로 복사할까요? 확인한 건강 제한·측정값과 기존 날짜를 유지합니다. 확정 이력은 원본에만 남습니다.')) return;
    void vault.run(async db => {
      if ((await db.read(workKey)).token !== expected)
        throw new Error('다른 탭에서 원본이 바뀌거나 삭제되었습니다. 현재 화면을 유지합니다. 백업 후 저장본을 확인하세요.');
      switchTo(copyWorkspace(workspace), newKey(), null, '',
        '새 작업으로 복사했습니다. 기존 날짜와 회원 조건·제한을 다시 대조하고 검토한 뒤 별도로 저장하세요.');
    }, setError);
  }

  async function loadChoice(db: VaultAccess, {key, raw}: WorkChoice) {
    const stored = await db.read(key);
    if (stored.token !== raw) throw new Error('저장 자료가 변경되었습니다. 목록을 다시 열어 확인하세요.');
    const saved = loadWorkspace({getItem: () => stored.raw}, key);
    if (!saved) throw new Error('이 브라우저에 저장된 작업이 없습니다.');
    const {restoredFinals, continuation, reopen, draft} = restoreDraft(saved, key === workKey ? workspace.finals : []);
    const notice = reopen ? '이전 초안에 현재 재활 지시와의 대조 기록이 없습니다. 원문을 다시 대조하고 검토하세요.' :
      !saved.plan ? '저장한 계획 조건을 불러왔습니다.' :
      restoredFinals.length ? '저장한 초안을 불러왔습니다. 전달하려면 위의 ‘확정본 '+restoredFinals.length+'’을 선택하세요.' :
      '저장한 초안을 불러왔습니다. 확정하기 전에 다시 검토하세요.';
    if (!canRestore()) return;
    // Retained newer editions are unsaved changes relative to the actual stored data.
    switchTo({...saved, plan: draft, finals: restoredFinals, continuation}, key, raw, canonical(saved), notice);
  }

  const archive = usePlanArchive({dirty, loadChoice, setMessage, setError});
  return {...archive, workKey, hasSaved: !!baseline.current, changed, dirty, automatic, saveLocal,
    staleOutput, assertCurrent, duplicateDraft};
}

import { useVault } from './VaultProvider';
import { useLayoutEffect, useRef, useState } from 'react';
import { checkTarget, createBackup, inspectFile, exportAll, type BackupSource } from './backup';
import { workNumber } from './workspaceArchive';
import { visitPrefix } from './visitStorage';

type Props={initialOpen?:boolean;source:BackupSource; canExport:boolean; restored?:()=>void};
export function BackupButton(props:Props) {
  const [open,setOpen]=useState(props.initialOpen??false);
  return <><button onClick={()=>setOpen(true)}>백업·복원</button>
    {open && <BackupDialog {...props} close={()=>setOpen(false)}/>}</>;
}
function BackupDialog({source,canExport,restored,close}:Props & {close:()=>void}) {
  const vault=useVault();
  const ref=useRef<HTMLDialogElement>(null);
  const [file,setFile]=useState<File>();
  const [reading,setReading]=useState(!canExport);
  const [all,setAll]=useState(false);
  const [preview,setPreview]=useState<Awaited<ReturnType<typeof inspectFile>>>();
  const first=preview?.rows[0];
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [password,setPassword]=useState('');
  const [repeat,setRepeat]=useState('');
  const plan=source.kind==='plan';
  const number=(key:string)=>plan?workNumber(key):key.slice(visitPrefix.length,visitPrefix.length+8);
  const label=plan?'기간 계획':'1회 상담';
  useLayoutEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  function reset() {
    setPassword('');setRepeat('');setPreview(undefined);setFile(undefined);setMessage('');
  }
  async function run() {
    setBusy(true);setMessage('');
    try {
      if (!reading) {
        if(password!==repeat) throw new Error('두 비밀번호가 다릅니다.');
        let blob:Blob|undefined;
        if(all) {
          if(!await vault.run(async db=>{blob=await exportAll(db,password);},setMessage))return;
        } else blob=await createBackup(source,password);
        if(!blob || !ref.current?.isConnected)return;
        const link=document.createElement('a');
        link.href=URL.createObjectURL(blob);
        link.download='studio-'+new Date().toISOString().replace(/[:.]/g,'-')+'.epsb';
        link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
        reset();setMessage('다운로드를 요청했습니다. 파일과 비밀번호를 확인한 뒤 작업을 닫으세요.');
      } else if (preview?.batch) {
        let added=0;
        if(!await vault.run(async db=>{added=await db.insertAll(preview.rows);},setMessage))return;
        restored?.();reset();
        setMessage('전체 복원 완료 · 추가 '+added+'건 · 동일 자료 '+(preview.rows.length-added)+'건 유지. 계획과 상담 목록에서 여세요.');
      } else if (first) {
        if(!await vault.run(async db=>{
          const {raw}=await db.read(first.key);
          checkTarget({getItem:()=>raw},first,source.key);
          await db.write(first.key,first.raw,null);
        },setMessage))return;
        restored?.();reset();
        setMessage(number(first.key)+' 복원 완료 · '+(plan?'저장한 작업 불러오기':'보관한 상담 열기')+'에서 여세요. 현재 화면은 유지됩니다.');
      } else if(file) {
        const result=await inspectFile(file,password);
        const next=result.rows[0];
        if(result.batch) {
          if(result.rows.some(r=>r.key===source.key))throw new Error('현재 작업과 같은 번호가 있습니다. 빈 작업에서 복원하세요.');
          setPreview(result);setPassword('');return;
        }
        if(next.kind!==source.kind) throw new Error((plan?'1회 상담':'기간 계획')+' 화면의 백업·복원에서 여세요.');
        if(source.key===next.key)checkTarget({getItem:()=>null},next,source.key);
        setPreview(result);setPassword('');
      }
    } catch(e) {
      setMessage(e instanceof Error && e.constructor===Error ? e.message : '처리하지 못했습니다. 파일과 브라우저 저장 공간·권한을 확인하세요.');
    } finally {setBusy(false);}
  }
  return <dialog ref={ref} className="workspace-picker backup-dialog" aria-labelledby="backup-title"
      onCancel={e=>busy?e.preventDefault():close()}>
    <h2 id="backup-title">{label} 백업·복원</h2>
    {!crypto.subtle || !navigator.locks ? <p>HTTPS 또는 localhost에서 암호화와 잠금을 지원하는 브라우저로 여세요.</p> : <>
      <div className="backup-tabs">{['내보내기','전체 백업','가져오기'].map((s,i)=>
        <button key={s} disabled={busy || (!canExport && i===0)} aria-pressed={i===(reading?2:all?1:0)}
          onClick={()=>{if(i!==(reading?2:all?1:0)){reset();setAll(i===1);setReading(i===2);}}}>{s}</button>)}</div>
      {all ? <p>저장된 기간 계획과 상담 전체를 암호화합니다. 화면의 미저장 변경은 제외합니다. 파일 비밀번호는 따로 보관하세요.</p> : !reading ? <p>현재 {number(source.key)} 한 건의 초안·건강정보·확정 이력{!plan?'·전달 기록':''}을 암호화합니다. 체성분 원본과 확인 전 체성분 입력은 제외합니다. 비밀번호는 복구할 수 없습니다. 파일과 따로 보관하세요.</p>
        : <p>신뢰하는 .epsb 파일만 선택하세요. 복원하면 이 브라우저의 저장소 비밀번호로 다시 암호화합니다. 공용 기기는 피하세요.</p>}
      {preview && first ? <p><strong>{preview.batch?
        '전체 백업 · 계획 '+preview.rows.filter(r=>r.kind==='plan').length+'건 · 상담 '+preview.rows.filter(r=>r.kind==='visit').length+'건':
        label+' '+number(first.key)+' · 확정 '+first.count+'건'}</strong><br/>백업 시각 {first.created.toLocaleString('ko-KR')}<br/>
        {preview.batch?'같은 내용은 유지하고 같은 번호에 다른 내용이 있으면 전체 복원을 중단합니다.':'현재 작업과 합치지 않고 별도로 저장합니다.'}</p> : <>
        {reading && <label>백업 파일<input type="file" accept=".epsb" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]);setMessage('');}}/></label>}
        <label>백업 비밀번호 (12자 이상)<input type="password" autoComplete="off" value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>
        {!reading && <label>비밀번호 확인<input type="password" autoComplete="off" value={repeat} disabled={busy} onChange={e=>setRepeat(e.target.value)}/></label>}
      </>}
      <p role="status">{busy?'처리 중…':message}</p>
      <button className="primary" disabled={busy || (reading && !file)} onClick={run}>{preview?'이 브라우저에 복원':reading?'파일 확인':'암호화 파일 받기'}</button>
    </>}
    <button disabled={busy} onClick={close}>닫기</button>
  </dialog>;
}

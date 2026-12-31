import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useVault } from './VaultProvider';
import type { VaultAccess } from './vault';
import { archiveIsEmpty, savedChoices, visitChoices, type WorkChoice } from './workspaceArchive';

const emptyArchive='이 브라우저에 저장한 운동계획이 없습니다.';

export function usePlanArchive({dirty,loadChoice,setMessage,setError}:{
  dirty:boolean;
  loadChoice:(db:VaultAccess,choice:WorkChoice)=>Promise<void>;
  setMessage:(text:string)=>void;
  setError:(text:string)=>void;
}) {
  const vault=useVault();
  const [picker,setPicker]=useState<WorkChoice[]|null>(null);

  function restoreLocal(manage=false) {
    setError('');setMessage('');
    if(archiveIsEmpty()){setMessage(emptyArchive);return;}
    void vault.run(async db=>{
      const choices=await savedChoices(db);
      const [only]=choices;
      if(!only){setMessage(emptyArchive);return;}
      if(!manage && choices.length===1 && !dirty && !only.invalid)await loadChoice(db,only);
      else setPicker(choices);
    },setError);
  }

  function openWork(choice:WorkChoice) {
    setError('');setMessage('');
    void vault.run(db=>loadChoice(db,choice),setError);
  }
  return {picker,setPicker,restoreLocal,openWork};
}

export function useVisitArchive(startArchive:boolean,setError:(text:string)=>void) {
  const vault=useVault();
  const [archive,setArchive] = useState<WorkChoice[]|null>(null);
  const [browsing,setBrowsing]=useState(startArchive);
  const [reading,setReading]=useState(false);
  const archiveRequest=useRef(0);
  const archiveHeading=useRef<HTMLHeadingElement>(null);
  const retryArchive=useRef<HTMLButtonElement>(null);
  const firstArchive=useRef(startArchive);
  function closeArchive() {
    archiveRequest.current++;
    setArchive(null);
    setBrowsing(false);
  }
  function readArchive() {
    if(reading)return;
    const request=++archiveRequest.current;
    if(archiveIsEmpty()){setArchive([]);return;}
    setReading(true);
    void vault.run(async db=>{
      const choices=await visitChoices(db);
      if(request===archiveRequest.current)setArchive(choices);
    },setError).finally(()=>setReading(false));
  }
  useEffect(()=>{
    if(!firstArchive.current)return;
    firstArchive.current=false;
    readArchive();
  },[]);
  const archiveOpen=archive!==null;
  useLayoutEffect(()=>{
    if(reading)return;
    if(!archiveOpen){
      if(browsing)retryArchive.current?.focus();
      return;
    }
    archiveHeading.current?.focus({preventScroll:true});
    archiveHeading.current?.scrollIntoView({block:browsing?'nearest':'start'});
  },[archiveOpen,reading,browsing]);
  function refreshArchive(items:WorkChoice[]) {
    setArchive(current=>current && items);
  }
  return {archive,browsing,reading,archiveHeading,retryArchive,closeArchive,readArchive,refreshArchive};
}

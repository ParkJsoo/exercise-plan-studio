import {useLayoutEffect,useRef} from 'react';
import {vaultKey,type VaultSession} from './vault';

const idle=15*60*1000;
const signal=vaultKey+'.lock';

let broadcasts=0;
export const lockStamp=()=>broadcasts+':'+localStorage.getItem(signal);
export function notifyLock() {
  try {
    localStorage.setItem(signal,crypto.randomUUID());
    return;
  } catch {
    // A full storage area must not prevent the local tab from locking.
    try {
      const channel=new BroadcastChannel(signal);
      channel.postMessage('lock');
      channel.close();
    } catch { /* Messaging unavailable. */ }
  }
}

export function useTabLock(session:VaultSession|undefined,lock:(broadcast:boolean)=>void) {
  const latest=useRef(lock);
  useLayoutEffect(()=>{latest.current=lock;});
  useLayoutEffect(()=>{
    // Listen throughout authentication, including when quota blocks the storage stamp.
    let channel:BroadcastChannel|undefined;
    try {
      channel=new BroadcastChannel(signal);
      channel.onmessage=()=>{broadcasts++;latest.current(false);};
    } catch { /* storage events */ }
    return ()=>channel?.close();
  },[]);
  useLayoutEffect(()=>{
    if(!session)return;
    let last=Date.now();
    let timer:number;
    let stamp:string|null;
    const suspend=()=>latest.current(false);
    function check(event?:Event) {
      if(event?.type==='focus' && event.target!==window)return;
      try {
        if(Date.now()-last>=idle)return latest.current(true);
        if(localStorage.getItem(signal)!==stamp ||
          (!session?.detached && localStorage.getItem(vaultKey)!==session?.header))return suspend();
      } catch {suspend();return;}
      if(event?.isTrusted && activity.includes(event.type))last=Date.now();
      clearTimeout(timer);
      timer=window.setTimeout(check,Math.max(1,idle-(Date.now()-last)));
    }
    const activity=['pointerdown','keydown','input','wheel','touchstart'];
    const events=[...activity,'pageshow','focus','storage','visibilitychange'];
    try {stamp=localStorage.getItem(signal);} catch {suspend();return;}
    events.forEach(name=>window.addEventListener(name,check,true));
    check();
    return ()=>{
      clearTimeout(timer);
      events.forEach(name=>window.removeEventListener(name,check,true));
    };
  },[session]);
}

import {useEffect, useState} from 'react';
import {seoulDate} from './dates';

export function useSeoulDay() {
  const [day,setDay]=useState(()=>seoulDate());
  useEffect(()=>{
    let timer:number;
    function refresh() {
      window.clearTimeout(timer);
      const now=new Date();
      const today=seoulDate(now);
      setDay(today);
      const midnight=Date.parse(today+'T00:00:00+09:00')+86400000;
      timer=window.setTimeout(refresh,midnight-now.getTime()+1);
    }
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return ()=>{
      window.clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  },[]);
  return day;
}

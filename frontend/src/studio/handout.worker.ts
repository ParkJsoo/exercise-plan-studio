import * as fontkit from 'fontkit';
import { PDFDocument, rgb, type PDFPage } from 'pdf-lib';
import type { Handout } from './handout';

const teal=rgb(.04,.32,.28), ink=rgb(.08,.16,.16), muted=rgb(.26,.36,.35);
const tint=rgb(.92,.96,.95), line=rgb(.77,.83,.81), rust=rgb(.51,.18,.08);

async function render(h:Handout) {
  const response=await fetch('/Pretendard-Regular.ttf',{credentials:'omit',redirect:'error'});
  if (!response.ok) throw Error();
  const bytes=await response.arrayBuffer();
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')!==
    '6d0af5258997aec7354a6e340fc2325ba321c410ca48b3af858c8c3d6e92a324') throw Error();
  const doc=await PDFDocument.create();
  doc.setLanguage('ko-KR');
  doc.setTitle(h.title,{showInWindowTitleBar:true});
  doc.registerFontkit(fontkit);
  const font=await doc.embedFont(bytes,{features:{calt:false,clig:false}});
  let page:PDFPage, y=0;
  function text(value:string,x:number,top:number,size=12,color=ink) {
    if(x+font.widthOfTextAtSize(value,size)>560 || top>810) throw Error();
    page.drawText(value,{x,y:842-top-size,font,size,color});
  }
  function box(x:number,top:number,width:number,height:number,color=line) {
    page.drawRectangle({x,y:842-top-height,width,height,color});
  }
  function start(title:string) {
    page=doc.addPage([595,842]);
    box(38,34,5,15,teal);
    text('첫 주   /   적용 '+h.edition+'판',52,34,11,teal);
    text('내부 시제품   ·   운동 허가 아님',393,34,10,muted);
    text(title,38,65,25,teal);
    box(38,100,519,1);
    y=115;
  }
  function wrap(value:string,size:number) {
    const lines:string[]=[];
    let row='';
    for(const word of value.split(' ')){
      const next=row?row+' '+word:word;
      if(font.widthOfTextAtSize(next,size)>513){lines.push(row);row=word;}
      else row=next;
    }
    return [...lines,row];
  }
  function block(heading:string,body:string[],color=teal) {
    const lines=body.map(v=>wrap(v,12));
    const height=heading?24:0;
    const total=height+lines.reduce((a,l)=>a+l.length*17+3,0)+7;
    if(y+total>786) start('실행 순서와 다시 볼 기준');
    if(y+total>786) throw Error();
    if(heading){text(heading,38,y,15,color);y+=height;}
    for(const row of lines){
      for(const v of row){text(v,38,y);y+=17;}
      y+=3;
    }
    y+=7;
  }
  start(h.title);
  box(38,y,519,48,tint);
  text(h.summary,51,y+12,18,teal);
  y+=62;
  block('',h.intro);
  for(const row of h.calendar) {
    box(38,y,519,.65);
    text(row.day,44,y+8,13,teal);
    text(row.name,90,y+8);
    text(row.time,555-font.widthOfTextAtSize(row.time,11),y+8,11,muted);
    y+=29;
  }
  y+=14;
  block('즉시 멈출 때',h.stopping,rust);
  block('다음 회차와 주말에 확인할 것',h.review);
  start('요일별 실행 순서');
  for(const g of h.groups) block(g.days.join('·')+'요일   /   '+g.title,g.lines);
  if(h.methods.length) {
    block('횟수는 상한이에요',[
      '양쪽을 동시에 움직여 한 번으로 세세요. 숨을 참지 말고 약 3회 더 할 여유를 남기세요. 여유가 불분명하거나 자세가 흔들리면 일찍 멈추세요. 시간에 맞춰 서두르지 마세요.',
    ]);
    for(const m of h.methods) block(m.title,m.lines);
  }
  doc.getPages().forEach((p,i)=>{
    page=p;
    box(38,792,519,1);
    text('첫 주 운동안    /    적용 '+h.edition+'판    ·    증상이 있으면 중단하세요. 응급 의심 시 즉시 119',38,801,10,muted);
    text((i+1)+' / '+doc.getPageCount(),522,801,10,teal);
  });
  return doc.save();
}

self.onmessage=async (event:MessageEvent<Handout>)=>{
  try { self.postMessage(await render(event.data)); }
  catch { self.postMessage(null); }
};

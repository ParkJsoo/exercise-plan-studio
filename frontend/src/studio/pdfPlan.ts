import { addDays } from './model';
import type { Handout, PlanBook, SessionSheet } from './handoutDocument';
import { Sheet, W, bottom, fog, ink, mint, muted, rule, teal, white } from './pdfSheet';
import { drawSession } from './pdfSession';

export const dayName=(date:string)=>'일월화수목금토'[new Date(date+'T00:00:00Z').getUTCDay()];
const dateLabel=(date:string)=>date.slice(5).replace('-','/')+' ('+dayName(date)+')';

function calendar(s:Sheet,p:PlanBook){
  const w=(W-43)/7;
  s.heading('주간 달력',78);
  const days=Array.from({length:7},(_,col)=>dayName(addDays(p.start,col)));
  const table=s.table(['주차',...days],22,ink,(label,i)=>{
    if(i===0)s.text(label,10,s.y+6,10,white,true);
    else s.center(label,43+(i-.5)*w,s.y+6,10,white,true);
  });
  for(let week=0;week<p.weeks;week++){
    const cells=Array.from({length:7},(_,col)=>{
      const date=addDays(p.start,week*7+col);
      const numbers=p.sessions.flatMap((session,i)=>session.date===date?[i+1]:[]);
      return {date,numbers};
    });
    let offset=0;
    const count=Math.max(1,...cells.map(c=>c.numbers.length));
    while(offset<count){
      const n=Math.min(12,count-offset), h=31+n*15;
      s.ensure(h);
      const row=s.tags.node('TR',table);
      s.box(0,s.y,43,h,fog);
      s.tags.within(s.tags.node('TH',row,{Scope:'Row'}),()=>s.text((week+1)+'주',10,s.y+10,11,ink,true));
      cells.forEach(({date,numbers},i)=>s.tags.within(s.tags.node('TD',row),()=>{
        const x=43+i*w;
        const group=numbers.slice(offset,offset+n);
        if(group.length)s.box(x,s.y,w,h,mint);
        s.line(x,s.y,x,s.y+h,rule);
        s.center(date.slice(5).replace('-','/'),x+w/2,s.y+7,11,group.length?ink:muted,!!group.length);
        group.forEach((num,j)=>{
          s.box(x+9,s.y+23+j*15,w-18,14,teal);
          s.center(num+'회차',x+w/2,s.y+25+j*15,10,white,true);
        });
      }));
      s.y+=h;offset+=n;
      s.line(0,s.y,W,s.y);
    }
  }
  s.onContinue=undefined;s.y+=12;
}

// Reserve a fixed column and fill it once the real row/appendix pagination is known.
function directory(s:Sheet,sessions:SessionSheet[],pages:number[],reserve:number){
  s.heading('회차 찾아보기',60);
  const table=s.table(['회차','날짜','수업 이름 / 본운동','예상 시간','쪽'],24,fog,(title,i)=>{
    s.text(title,[9,65,159,400,490][i],s.y+7,10,muted,true);
  });
  const rows=sessions.map((session,index)=>{
    const width=session.duration?205:232;
    const title=s.wrap(session.title || (index+1)+'회차',width,11);
    const main=session.rows.filter(row=>row.phase==='본운동').map((row,i,rows)=>{
      const separator=i===0 ? '' : row.hand || rows[i-1].hand ? '\n' : ' · ';
      return separator+(row.hand ? row.name+' ('+row.hand+')' : row.name);
    }).join('');
    const lines=main ? [...title,...s.wrap(main,width,10)] : title;
    return {session,lines,titleCount:title.length};
  });
  // Tighten only the index, and only if the entire overview then fits on page one.
  const gap=12, room=bottom-s.y-gap-reserve;
  const lineCount=rows.reduce((n,row)=>n+row.lines.length,0);
  const normal={leading:15,padding:17}, compact={leading:14,padding:6};
  const fits=(style:typeof normal)=>lineCount*style.leading+rows.length*style.padding<=room;
  const canTighten=s.doc.getPageCount()===1 && rows.every(row=>row.lines.length<=2);
  const {leading,padding}=canTighten && !fits(normal) && fits(compact) ? compact : normal;
  rows.forEach(({session,lines,titleCount},index)=>{
    if(lines.length<32)s.ensure(padding+lines.length*leading);
    const row=s.tags.node('TR',table);
    const number=s.tags.node('TH',row,{Scope:'Row'});
    const date=s.tags.node('TD',row);
    const description=s.tags.node('TD',row);
    const duration=s.tags.node('TD',row);
    const destination=s.tags.node('TD',row);
    let start=0;
    while(start<lines.length){
      s.ensure(padding+leading);
      const part=lines.slice(start,start+Math.floor((bottom-s.y-padding)/leading));
      const y=s.y+Math.floor(padding/2);
      s.tags.within(start?'Artifact':number,()=>s.text((index+1)+'회차',9,y,11,teal,true));
      s.tags.within(start?'Artifact':date,()=>s.text(dateLabel(session.date),65,y,11));
      s.tags.within(description,()=>part.forEach((line,i)=>{
        const heading=start+i<titleCount;
        s.text(line,159,y+i*leading,heading?11:10,heading?ink:muted,heading);
      }));
      s.tags.within(start?'Artifact':duration,()=>s.right('약 '+(session.duration??session.minutes+'분'),444,y,11));
      const page=s.page;
      if(!start)s.tags.defer(page,()=>s.tags.within(destination,()=>{
        s.page=page;
        s.right(pages[index]+'쪽',W-12,y,11,teal,true);
      }));
      s.y+=padding+part.length*leading;
      s.line(0,s.y,W,s.y);
      start+=part.length;
    }
  });
  s.onContinue=undefined;s.y+=gap;
}
export function limits(s:Sheet,p:PlanBook){
  for(const entry of p.limits){
    s.heading(entry.title);
    for(const line of entry.lines)s.paragraph(line,11,16);
    s.y+=8;
  }
}
export function drawPlan(s:Sheet,h:Handout,p:PlanBook){
  s.start('전체 일정   /   '+p.weeks+'주','P',p.timeLimit);
  s.paragraph(h.title,27,43,ink,true,'H1');
  s.box(0,s.y,W,59,mint);
  const columns=[
    {x:14,title:'계획 기간',value:p.start+' ~ '+addDays(p.start,p.weeks*7-1)},
    {x:254,title:'전체 회차',value:'총 '+p.sessions.length+'회'},
    {x:377,title:'다음 확인일',value:p.checkpoint},
  ];
  columns.forEach(({x,title,value},i)=>{
    if(i)s.line(x-15,s.y+12,x-15,s.y+47);
    s.tags.within('P',()=>{
      s.text(title,x,s.y+10,10,teal,true);
      s.text(value.replaceAll('-', '.'),x,s.y+28,15,ink,true);
    });
  });
  s.y+=72;
  calendar(s,p);
  const pages:number[]=[];
  const notes=[
    {text:h.meta,size:9.5,leading:15},
    {text:'일정 시간대  '+p.timezone,size:9.5,leading:15},
    {text:p.timing ?? '예상 시간은 반복당 3초, 세트 사이 휴식과 운동 간 전환 30초를 포함합니다.',size:10,leading:16},
  ];
  // Match Sheet.field's label column, vertical padding and 11 pt body text.
  // Leave overviews with extra tables or restrictions on the normal multi-page path.
  const reserve=p.limits.length || p.measurement?.rows.length ? Infinity :
    (p.progression.trim()?18+s.wrap(p.progression,W-122,11).length*16:0)
    +notes.reduce((h,note)=>h+s.wrap(note.text,W,note.size).length*note.leading,12);
  directory(s,p.sessions,pages,reserve);
  s.field('진행·조절 기준',p.progression,'note');
  limits(s,p);
  s.measure(p.measurement);
  s.y+=12;
  for(const note of notes)s.paragraph(note.text,note.size,note.leading,muted);
  p.sessions.forEach((session,i)=>{
    pages.push(s.doc.getPageCount()+1);
    drawSession(s,session,i+1,dayName(session.date),()=>limits(s,p),p.timeLimit);
  });
  s.tags.flush();
}

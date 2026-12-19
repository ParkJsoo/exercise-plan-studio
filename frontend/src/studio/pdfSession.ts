import type { ExerciseRow, SessionSheet } from './handoutDocument';
import { Sheet, W, bottom, fog, ink, mint, muted, rust, teal, white } from './pdfSheet';

type Condition = 'load'|'adjustment';
const fields:Condition[]=['load','adjustment'];
const captions={load:'부하 결정',adjustment:'조절·중단'};
const columns=[38,302,449,W];
const headerHeight=28;


export function sessionConditions(rows:ExerciseRow[]){
  const common: {field:Condition; value:string; scope:string}[]=[];
  const local=rows.map(()=>new Set<Condition>(fields));
  for(const field of fields){
    const groups=new Map<string,number[]>();
    rows.forEach((row,i)=>{
      const list=groups.get(row[field]) ?? [];
      list.push(i);groups.set(row[field],list);
    });
    for(const [value,indexes] of groups){
      if(indexes.length<2 || !value.trim())continue;
      const scope=indexes.length===rows.length?'전체 운동':indexes.map(i=>i+1).join('·')+'번 운동';
      common.push({field,value,scope});
      indexes.forEach(i=>local[i].delete(field));
    }
  }
  return {common,local};
}

type Tag = ReturnType<Sheet['tags']['node']>;
type RowLine = {
  height: number;
  draw?: (y:number,firstOnPage:boolean,cells:Tag[])=>void;
};

function layoutRow(s:Sheet,r:ExerciseRow,i:number,local:Set<Condition>,showSettings:boolean,tight=false){
  // Leave room for the shared load note when equipment adds a second line.
  const rowPadding=tight?4:showSettings?6:8;
  const detailLeading=tight?16:18;
  const number=String(i+1).padStart(2,'0');
  const dose=r.route ? r.dose.replace(/^(지팡이 보행|수중 걷기) /,'') : r.posture ? r.dose.replace(/^양손 (당기기|밀기) /,'양손 ') : r.dose;
  const compact=dose.replace(/왼쪽 발 /g,'왼발 ').replace(/오른쪽 발 /g,'오른발 ').replace('양어깨 동시 ','양어깨 ').replace(/ · 매회 /g,'\n매회 ').replace(/왼쪽 다리 /g,'왼발 ').replace(/오른쪽 다리 /g,'오른발 ')
    .replace(/왼쪽 팔 /g,'왼팔 ').replace(/오른쪽 팔 /g,'오른팔 ')
    .replace(/왼쪽 방향 /g,'좌 ').replace(/오른쪽 방향 /g,'우 ').replace(/왼쪽 /g,'좌 ').replace(/오른쪽 /g,'우 ').replace('양팔 동시 ','동시 ');
  const primary=[r.name,compact,r.singleSet?'없음':r.rest].map((value,col)=>
    s.wrap(value,columns[col+1]-columns[col]-11,15));
  const context=[r.purpose===r.phase?'':r.purpose,r.equipment && '장비 '+r.equipment,r.setup,
    r.singleSet && '세트 간 휴식 없음 (설정 '+r.rest+')'].filter(Boolean).join('  ·  ');
  const contextLines=s.wrap(context,W-columns[0]-12,11);
  const contextX=columns[0]+s.bold.widthOfTextAtSize(primary[0][0] ?? '',15)+12;
  const inline=showSettings && primary[0].length===1 && contextLines.length===1 &&
    contextX+s.regular.widthOfTextAtSize(contextLines[0],11)<=columns[1]-12;
  const primaryHeight=tight?20:21;
  const primaryCount=Math.max(...primary.map(cell=>cell.length));
  const lines:RowLine[]=Array.from({length:primaryCount},()=>({height:primaryHeight}));
  if(!inline)for(const line of contextLines){
    if(line)lines.push({height:tight?15:16,draw:(y,_,cells)=>s.tags.within(cells[0],()=>s.text(line,columns[0],y,11,muted))});
  }
  const details=[
    ...(r.site ? [{label:'현장 조건',value:r.site}] : []),
    ...(r.posture ? [{label:r.route?'구간·이동':'시작 자세',value:r.posture}] : []),
    ...(r.timing ? [{label:'시간',value:r.timing}] : []),
    {label:'방법',value:r.instructions},
    {label:'강도',value:r.intensity},
    ...Array.from(local,field=>({label:captions[field],value:r[field]})),
  ];
  // Lay out several candidates before drawing. Only the selected layout creates tags.
  let detailCount=0;
  for(const {label,value} of details){
    if(!value.trim())continue;
    const color=label==='조절·중단' || label==='현장 조건'?rust:ink;
    const field=3+detailCount++;
    s.wrap(value,W-114,12).forEach((line,index)=>{
      lines.push({height:detailLeading,draw:(y,firstOnPage,cells)=>s.tags.within(cells[field],()=>{
        if(index===0)s.text(label,columns[0],y,11,color,true);
        else if(firstOnPage)s.tags.within('Artifact',()=>s.text(label,columns[0],y,11,color,true));
        s.text(line,102,y,12,color);
      })});
    });
  }
  const height=lines.reduce((sum,line)=>sum+line.height,2*rowPadding);
  const minimum=lines.slice(0,3).reduce((sum,line)=>sum+line.height,2*rowPadding);

  function draw(table:Tag){
    const row=s.tags.node('TR',table);
    const cells=[s.tags.node('TH',row,{Scope:'Row'}),s.tags.node('TD',row),s.tags.node('TD',row)];
    if(detailCount){
      const details=s.tags.node('TD',s.tags.node('TR',table),{ColSpan:3});
      for(let j=0;j<detailCount;j++)cells.push(s.tags.node('P',details));
    }
    let position=0;
    while(position<lines.length){
      const continued=position>0;
      const padding=2*rowPadding+(continued?19:0);
      s.ensure(padding+lines[position].height);
      let end=position;
      let height=padding;
      while(end<lines.length && s.y+height+lines[end].height<=bottom){
        height+=lines[end].height;
        end++;
      }
      // Keep at least two lines together on the last continuation.
      if (end===lines.length-1 && end-position>2) height-=lines[--end].height;
      const top=s.y;
      if(i%2===0)s.box(0,top,W,height,fog);
      const y=top+rowPadding;
      if(continued){
        s.tags.within('Artifact',()=>s.text(number+'번 운동 계속',columns[0],y,11,teal,true));
      }else{
        s.line(11,y,23,y,muted,1.2);
        s.line(23,y,23,y+12,muted,1.2);
        s.line(23,y+12,11,y+12,muted,1.2);
        s.line(11,y+12,11,y,muted,1.2);
        s.tags.within(cells[0],()=>s.text(number,11,y+16,10,muted,true));
      }
      let lineY=y+(continued?19:0);
      // Keep a wrapped dose together before reading the rest column.
      if(position<primaryCount){
        primary.forEach((cell,col)=>s.tags.within(cells[col],()=>{
          for(let j=position;j<end && j<cell.length;j++){
            if(cell[j])s.text(cell[j],columns[col],lineY+(j-position)*primaryHeight,15,ink,true);
          }
          if(inline && col===0 && !continued)s.text(contextLines[0],contextX,lineY+3,11,muted);
        }));
      }
      for(let j=position;j<end;j++){
        lines[j].draw?.(lineY,j===position,cells);
        lineY+=lines[j].height;
      }
      s.y+=height;
      s.line(0,s.y,W,s.y);
      position=end;
    }
  }
  return {height,minimum,draw,phase:r.phase};
}

export function drawSession(s:Sheet,session:SessionSheet,num:number,weekday:string,drawLimits:()=>void,timeLimit?:string){
  const stamp=num+'회차   /   '+session.date+' ('+weekday+')';
  const duration=session.duration??session.minutes+'분';
  const timedStamp=stamp+'   /   예상 '+duration;
  const name=session.title || num+'회차';
  const title=s.wrap(name,W-(session.duration?148:122),20);
  s.start(title.length<=3?stamp:timedStamp,'H2',timeLimit);
  s.label=timedStamp;
  if(title.length<=3){
    s.tags.within('P',()=>s.lines(title,0,s.y+4,20,26,ink,true));
    s.right('예상 시간',W,s.y,9.5,muted);
    s.right('약 '+duration,W,s.y+14,16,teal,true);
    s.y+=Math.max(45,title.length*26+14);
  }else s.paragraph(name,20,27,ink,true);
  const {common,local}=sessionConditions(session.rows);
  const showSettings=session.rows.some(r=>r.setup);
  let rows=session.rows.map((r,i)=>layoutRow(s,r,i,local[i],showSettings));
  const phaseHeight=20;
  const max=bottom-66-headerHeight;
  const changesPhase=(i:number)=>rows[i].phase!==rows[i-1]?.phase;

  // Read shared stop conditions before the table, including on longer sessions.
  for(const {field,value,scope} of common){
    if(field==='adjustment'){
      const text=scope==='전체 운동'?value:scope+'  ·  '+value;
      s.field('공통 조절·중단',text,'stop',11);
      s.y+=6;
    }
  }

  // Account for the shared load fields too. Each uses Sheet.field at 11 pt,
  // with 16 pt leading and 9 pt padding above and below the text.
  const loads=common.filter(c=>c.field==='load').map(({value,scope})=>
    scope==='전체 운동'?value:scope+'  ·  '+value);
  const loadHeight=loads.reduce((h,text)=>h+18+16*s.wrap(text,W-122,11).length,loads.length?8:0);
  const recordHeight=64;
  const tableHeight=(layout:typeof rows)=>layout.reduce((h,row,i)=>h+row.height+(changesPhase(i)?phaseHeight:0),headerHeight);
  // Use the same type sizes. Move short equipment captions beside the name
  // only if they fit, leaving the exercise and its exceptions together.
  if (!showSettings && s.y+tableHeight(rows)+loadHeight+recordHeight>bottom) {
    rows=session.rows.map((r,i)=>layoutRow(s,r,i,local[i],true));
  }

  // Only tighten spacing if it saves a page. Keep all text at the same size.
  const available=bottom-s.y-loadHeight;
  if (tableHeight(rows)>available) {
    const tight=session.rows.map((r,i)=>layoutRow(s,r,i,local[i],true,true));
    if (tableHeight(tight)<=available) rows=tight;
  }

  function reserve(i:number,showPhase:boolean){
    const row=rows[i];
    const phase=showPhase?phaseHeight:0;
    // Keep the final pair together when a short cool-down would be orphaned.
    if(i===rows.length-2){
      const pair=phase+row.height+rows[i+1].height+(changesPhase(i+1)?phaseHeight:0);
      if(i>0 && pair+loadHeight<=max)return pair+loadHeight;
      if(pair<=max)return pair;
    }
    if(i>0 && i===rows.length-1 && phase+row.height+loadHeight<=max)return phase+row.height+loadHeight;
    return phase+(phase+row.height<=max?row.height:row.minimum);
  }
  s.ensure(headerHeight+(rows.length?reserve(0,true):0));
  const table=s.table(['운동','세트 × 횟수 / 시간','휴식'],headerHeight,ink,(title,i)=>{
    s.text(title,columns[i],s.y+8,11,white,true);
  });
  rows.forEach((row,i)=>{
    let showPhase=changesPhase(i);
    if(i>0 && s.y+reserve(i,showPhase)>bottom){
      s.more();
      showPhase=true;
    }
    if(showPhase){
      s.box(0,s.y,W,phaseHeight,mint);
      const label=changesPhase(i)?s.tags.node('TD',s.tags.node('TR',table),{ColSpan:3}):'Artifact';
      s.tags.within(label,()=>s.text(row.phase,8,s.y+5,10,teal,true));
      s.y+=phaseHeight;
    }
    row.draw(table);
  });
  s.onContinue=undefined;
  s.y+=8;
  for(const text of loads)s.field('공통 부하 결정',text,'note',11);
  drawLimits();
  if(bottom-s.y>=recordHeight){
    s.text('현장 기록',0,s.y+18,11,teal,true);
    s.text('실제 수행량과 조절한 내용',60,s.y+19,10,muted);
    s.line(0,s.y+58,W,s.y+58);
  }
}

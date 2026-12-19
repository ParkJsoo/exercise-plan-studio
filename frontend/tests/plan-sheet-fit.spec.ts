import { expect, test } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import * as fontkit from 'fontkit';
import { addDays, blankMember, emptyPlan, finalizePlan, makeExercise, reviewPlan, type Member } from '../src/studio/model';
import { projectPlan } from '../src/studio/handoutDocument';
import { handoutFontOptions } from '../src/studio/handoutRender';
import { drawPlan } from '../src/studio/pdfPlan';
import { drawSession } from '../src/studio/pdfSession';
import { Sheet } from '../src/studio/pdfSheet';

// Keep the confirmed exercise order fixed so changes to ranking do not change the print fixture.
function planBook(firstWeekOnly:boolean) {
  const fact={status:'not_applicable' as const,source:'합성 면담',confirmedAt:'2026-12-12',value:''};
  const m:Member={...blankMember(),age:41,goal:'strength',daysPerWeek:3,minutes:40,
    activity:'합성 주 2회 걷기',experience:'합성 동작 직접 확인',equipment:['맨몸','의자','체스트 프레스 머신'],
    health:fact,restrictions:fact,information:{...fact,status:'confirmed',value:'합성 환경'}};
  const p=emptyPlan(m,'2026-12-14',4);
  for(let i=0;i<12;i++){
    const week=Math.floor(i/3),day=i%3;
    const lower=i===0?{...makeExercise('squat'),sets:1,reps:5,restSeconds:83}:
      {...makeExercise(day===1?'bridge':'chair-squat'),reps:6};
    const upper=firstWeekOnly && week>0 ? {...makeExercise('machine-chest-press'),sets:1,reps:4,restSeconds:119}:
      {...makeExercise('wall-push'),reps:6};
    p.sessions.push({id:String(i),date:addDays(p.startDate,week*7+day*2),title:(week+1)+'주 · '+(day+1)+'회',
      exercises:[{...makeExercise('warm-up'),minutes:3},lower,upper,{...makeExercise('bird-dog'),reps:6},
        {...makeExercise('cool-down'),minutes:2}]});
  }
  return projectPlan(finalizePlan(m,p,reviewPlan(m,p),'합성 검토자'),null,1);
}

async function capture() {
  const doc=await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font=async(weight:string)=>doc.embedFont(await readFile(new URL('../src/studio/fonts/Pretendard-'+weight+'.ttf',import.meta.url)),handoutFontOptions);
  const sheet=new Sheet(doc,await font('Regular'),await font('Bold'),'기간 계획서 1판');
  const pages=new Map<number,string[]>();
  const text=sheet.text.bind(sheet);
  sheet.text=(value,x,y,...format)=>{
    const page=doc.getPages().indexOf(sheet.page)+1;
    if(!pages.has(page))pages.set(page,[]);
    pages.get(page)!.push(value);
    text(value,x,y,...format);
  };
  return {sheet,doc,pages};
}

for(const timed of [true,false])test('4주 실행표 · '+(timed?'첫 주만':'기간 전체')+' 교체해도 공통 부하와 한 세트 휴식 표기를 본문에 둔다',async({},info)=>{
  const h=planBook(timed);
  const {sheet,doc,pages}=await capture();
  drawPlan(sheet,h,h.plan!);
  sheet.finish();
  await writeFile(info.outputPath(timed?'week.pdf':'all.pdf'),await doc.save());
  expect(doc.getPageCount()).toBe(14);
  for(const rows of pages.values())expect(rows[0]).toContain('회당 상한 40분 이내');
  for(let i=0;i<12;i++){
    const rows=pages.get(i+3)!;
    expect(rows[0]).toContain((i+1)+'회차');
    expect(rows).toEqual(expect.arrayContaining(['세트 × 횟수 / 시간','준비','본운동','정리','공통 부하 결정','현장 기록','60초']));
    expect([...pages.get(1)!,...pages.get(2)!]).toContain((i+3)+'쪽');
    const rest=i===0?'83초':timed && i>=3?'119초':null;
    if(rest){
      expect(rows).toContain('없음');
      expect(rows).not.toContain(rest);
      expect(rows.join(' ')).toContain('세트 간 휴식 없음 (설정 '+rest+')');
      expect(h.sections.some(section=>section.lines[0]?.includes('세트 간 휴식 없음 (설정 휴식: '+rest+')'))).toBe(true);
    }
  }
});

test('긴 회차의 개별 조건과 시간 상한은 이어지는 쪽에서도 누락되지 않는다',async({},info)=>{
  const {sheet,pages,doc}=await capture();
  const session=planBook(true).plan!.sessions[3];
  const chair=session.rows[1];
  chair.load='의자 동작 별도 부하';
  chair.adjustment='의자 동작 별도 중단 기준';
  chair.instructions=Array(9).fill('자세를 대조합니다.').join('\n');
  session.duration='40분 12초';
  const limit='회당 상한 45.123456분 이내 · 희망 시간 40.234567분 이내';
  drawSession(sheet,session,4,'월',()=>{},limit);
  sheet.finish();
  await writeFile(info.outputPath('split.pdf'),await doc.save());
  expect(pages.get(1)![0]).toContain(limit);
  expect(pages.get(2)![1]).toBe(limit);
  expect(pages.get(2)![0]).toContain('예상 40분 12초');
  expect(pages.size).toBe(2);
  expect(pages.get(1)).toEqual(expect.arrayContaining([chair.name,chair.load,chair.adjustment]));
  expect(pages.get(2)).toEqual(expect.arrayContaining(['세트 × 횟수 / 시간','정리 움직임','공통 부하 결정']));
  expect(pages.get(2)).not.toContain(chair.load);
});

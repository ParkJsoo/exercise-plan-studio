import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRef, PDFStream } from 'pdf-lib';
import { renderHandout } from '../src/studio/handoutRender';
import type { Handout, SessionSheet } from '../src/studio/handoutDocument';

const key = PDFName.of;
type Tag = {role:string; text:string; children:Tag[]};

// Read back the serialized PDF, independently following both the structure
// tree and the page-local MCIDs. This fixture uses one embedded Korean font.
async function readTags(data: Handout) {
  const font = await readFile(new URL('../src/studio/fonts/Pretendard-Regular.ttf',import.meta.url));
  const doc = await PDFDocument.load(await renderHandout(data,font));
  const treeRef = doc.catalog.get(key('StructTreeRoot'))!;
  const tree = doc.context.lookup(treeRef, PDFDict);
  const nums = tree.lookup(key('ParentTree'),PDFDict).lookup(key('Nums'),PDFArray);
  expect(String(doc.catalog.lookup(key('MarkInfo'),PDFDict).get(key('Marked')))).toBe('true');
  expect(nums.size()).toBe(doc.getPageCount()*2);

  const face = doc.context.enumerateIndirectObjects().map(([,obj])=>obj)
    .find((obj):obj is PDFDict=>obj instanceof PDFDict && obj.get(key('Subtype'))===key('Type0'))!;
  const cmap = inflateSync(face.lookup(key('ToUnicode'),PDFStream).getContents()).toString();
  const chars = new Map(Array.from(cmap.matchAll(/<([A-F0-9]{4})> <([A-F0-9]{4})>/g),
    ([,id,code])=>[id,String.fromCharCode(parseInt(code,16))]));
  const marked = new Map<string,{owner:PDFRef; text:string}>();
  const streamOrder:string[]=[];
  for(const [index,page] of doc.getPages().entries()) {
    expect(page.node.get(key('StructParents'))).toEqual(nums.get(index*2));
    const parents=nums.lookup(index*2+1,PDFArray);
    const streams=page.node.lookup(key('Contents'),PDFArray);
    const raw=streams.asArray().map((_,i)=>inflateSync(streams.lookup(i,PDFStream).getContents()).toString()).join('\n');
    const blocks=[...raw.matchAll(/\/(\w+) << \/MCID (\d+) >> BDC([\s\S]*?)EMC/g)];
    expect(blocks).toHaveLength(parents.size());
    expect(raw.replace(/\/Artifact BMC[\s\S]*?EMC/g,'').match(/ Tj/g)).toHaveLength(blocks.length);
    for(const [,role,id,body] of blocks) {
      const owner=parents.get(+id) as PDFRef;
      expect(doc.context.lookup(owner,PDFDict).get(key('S'))).toBe(key(role));
      const encoded=body.match(/<([A-F0-9]*)> Tj/)![1];
      const text=(encoded.match(/.{4}/g)??[]).map(code=>chars.get(code)).join('');
      marked.set(page.ref+'/'+id,{owner,text});
      streamOrder.push(text);
    }
  }

  function visit(ref:PDFRef,parent:PDFRef):Tag {
    const node=doc.context.lookup(ref,PDFDict);
    expect(node.get(key('P'))).toBe(parent);
    const role=node.lookup(key('S'),PDFName).decodeText();
    if(role==='TH')expect(String(node.lookup(key('A'),PDFDict).get(key('Scope')))).toMatch(/^\/(Column|Row)$/);
    const children:Tag[]=[];
    const pieces=node.lookup(key('K'),PDFArray).asArray().map(kid=>{
      if(kid instanceof PDFRef){
        const child=visit(kid,ref);
        children.push(child);
        return child.text;
      }
      const mcr=kid as PDFDict;
      const id=mcr.get(key('Pg'))+'/'+mcr.lookup(key('MCID'),PDFNumber).asNumber();
      const item=marked.get(id)!;
      expect(item.owner).toBe(ref);
      marked.delete(id);
      return item.text;
    });
    return {role,text:pieces.join(' '),children};
  }
  const root=visit(tree.get(key('K')) as PDFRef,treeRef as PDFRef);
  expect(marked.size).toBe(0);
  expect(root.role).toBe('Document');
  expect(root.children.filter(tag=>tag.role==='H1')).toHaveLength(1);
  expect(root.text).not.toContain('운동계획 스튜디오');
  return {blocks:root.children,stream:streamOrder.join(' '),count:doc.getPageCount()};
}

test('계획서의 달력과 찾아보기는 날짜·회차·쪽수를 연결하고 긴 운동의 방법과 강도를 구분한다',async()=>{
  const session:SessionSheet={date:'2026-12-14',title:'첫날',minutes:20,rows:[{
    phase:'본운동',name:'걷기',dose:'2세트 × 3회 · 매회 8초 유지',rest:'1분',purpose:'유산소',equipment:'맨몸',
    instructions:'평지에서 천천히 걷습니다. '.repeat(200)+'마지막 안내',intensity:'대화 가능',
    load:'추가 부하 없음',adjustment:'불편하면 중단',
  }]};
  const {blocks,stream,count}=await readTags({title:'운동계획',meta:'합성',sections:[],plan:{
    start:session.date,weeks:1,timezone:'Asia/Seoul',checkpoint:'2026-12-20',progression:'다음 확인',limits:[],
    sessions:[session,{...session,date:'2026-12-17',title:'둘째 날',rows:[{...session.rows[0],instructions:'평지'}]}],
  }});
  expect(count).toBeGreaterThan(3);
  const tables=blocks.filter(b=>b.role==='Table');
  expect(tables).toHaveLength(4);
  const [calendar,directory,exercise]=tables.map(t=>t.children.map(row=>row.children.map(cell=>cell.text)));
  expect(calendar[1]).toEqual(['1주','12/14 1회차','12/15','12/16','12/17 2회차','12/18','12/19','12/20']);
  expect(directory[1]).toEqual(['1회차','12/14 (월)','첫날 걷기','약 20분','2쪽']);
  expect(directory[2].at(-1)).toBe(count+'쪽');
  expect(stream).toContain('약 20분 2쪽 2회차 12/17 (목)');
  expect(exercise[2]).toEqual(['01 걷기 유산소  ·  장비 맨몸','2세트 × 3회 매회 8초 유지','1분']);
  expect(stream).toContain('2세트 × 3회 매회 8초 유지 1분');
  expect(exercise[3][0]).toContain('마지막 안내 강도 대화 가능 부하 결정 추가 부하 없음 조절·중단 불편하면 중단');
  expect(tables[2].text.match(/방법/g)).toHaveLength(1);
});

test('3주 6회차의 진행 기준과 확정 정보를 첫 장에 담고 실제 운동표 쪽수를 가리킨다',async()=>{
  const sessions:SessionSheet[]=['02','05','09','12','16','19'].map((day,i)=>({
    date:'2027-03-'+day,title:(i+1)+'번째 수업',minutes:30,rows:[{
      phase:'본운동',name:'평지 걷기',dose:'10분',rest:'필요할 때',purpose:'유산소',equipment:'맨몸',
      instructions:'천천히 걷기',intensity:'대화 가능',load:'추가 부하 없음',adjustment:'불편하면 중단',
    }],
  }));
  const progression='주별 시간 확인\n회복 여부 확인\n다음 운동 전 상의';
  const plan={start:sessions[0].date,weeks:3,timezone:'Asia/Seoul',checkpoint:'2027-03-08',progression,limits:[],sessions};
  const data={title:'체력 증진 운동계획',meta:'전문가 확정 · 합성 · 계획서 1판',sections:[]};
  const {blocks,stream,count}=await readTags({...data,plan});
  expect(count).toBe(7);
  expect(stream).toContain('진행·조절 기준 주별 시간 확인 회복 여부 확인 다음 운동 전 상의 '+data.meta+' 일정 시간대  Asia/Seoul 예상 시간은');
  const directory=blocks.filter(block=>block.role==='Table')[1];
  expect(directory.children.slice(1).map(row=>row.children.at(-1)?.text)).toEqual(['2쪽','3쪽','4쪽','5쪽','6쪽','7쪽']);

  const longer=await readTags({...data,plan:{...plan,progression:progression+'\n추가 확인 사항'}});
  expect(longer.count).toBe(8);
  expect(longer.stream).toContain('다음 운동 전 상의 추가 확인 사항 '+data.meta);
  expect(longer.blocks.filter(block=>block.role==='Table')[1].children.at(-1)?.text).toContain('8쪽');
});

test('상담지의 부정문과 보류 사유, 측정값 및 행동별 시간·장소를 순서대로 읽는다',async()=>{
  const guide={date:'2026-12-14',summary:'합성',question:'질문',next:'여건 확인',held:['달리기 보류'],
    measurement:{date:'2026-12-13',context:'같은 조건',rows:[{name:'키',value:'170 cm'},{name:'체중',value:'64 kg'}]}};
  const data={title:'안내문',meta:'합성',sections:[]};
  const {blocks}=await readTags({...data,guide:{...guide,actions:[]}});
  const paragraphs=blocks.filter(b=>b.role==='P').map(b=>b.text);
  expect(paragraphs).toContain('오늘 합의한 실행 행동은 없습니다. 이 안내는 구체 운동을 시작해도 된다는 승인이 아닙니다.');
  expect(paragraphs).toContain('실행 보류 달리기 보류');
  expect(blocks.find(b=>b.role==='Table')!.children.map(row=>row.text)).toEqual(['키 체중','170 cm 64 kg']);
  const practice=await readTags({...data,guide:{...guide,actions:[{
    kind:'exercise',title:'걷기',equipment:'맨몸',recurrence:'repeat',amount:'8분',minutes:8,when:'점심 뒤',where:'복도',
    method:'천천히',intensity:'가볍게',rest:'필요한 만큼',alternative:'장소 확인',adjustment:'불편하면 중단',
  }]}});
  expect(practice.blocks.map(b=>b.text)).toEqual(expect.arrayContaining(['언제 점심 뒤','어디서 복도']));
  expect(practice.stream).toContain('언제 점심 뒤 어디서 복도');
  expect(practice.stream).toContain('키 170 cm 체중 64 kg');
});

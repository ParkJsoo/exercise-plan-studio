import { PageSizes, rgb, type PDFDocument, type PDFFont, type PDFPage } from 'pdf-lib';
import { PdfStructure } from './pdfStructure';

export const ink = rgb(.075,.15,.21), teal = rgb(.02,.36,.35), muted = rgb(.28,.36,.41);
export const mint = rgb(.89,.96,.94), fog = rgb(.944,.958,.966), rule = rgb(.73,.79,.81);
export const rust = rgb(.58,.23,.09), sand = rgb(1,.955,.9), white = rgb(1,1,1);
const [width,height] = PageSizes.A4;
const margin = 36;
export const W = width - margin * 2;
export const bottom = 784;

// Coordinates are measured down from the top edge and across from the left print margin.
export class Sheet {
  page!: PDFPage;
  readonly tags: PdfStructure;
  y = 0;
  label = '';
  private supplement?: string;
  onContinue?: () => void;
  private chars: Set<number>;
  private advances = new Map<string,number>();
  constructor(readonly doc: PDFDocument, readonly regular: PDFFont, readonly bold: PDFFont,
    readonly edition: string, readonly signal?: AbortSignal) {
    this.tags = new PdfStructure(doc);
    this.chars = new Set(regular.getCharacterSet());
  }

  start(label: string, role: 'H1' | 'H2' | 'P' | 'Artifact' = 'P', supplement?: string) {
    this.signal?.throwIfAborted();
    this.label = label;
    this.supplement = supplement;
    this.page = this.doc.addPage(PageSizes.A4);
    this.tags.addPage(this.page);
    // Keep long limits on the page, including continuations, without
    // changing the available height of the exercise table.
    const heading = supplement ? label+'   /   '+supplement : label;
    const split = supplement && this.bold.widthOfTextAtSize(heading,10)+this.regular.widthOfTextAtSize(this.edition,10)+24 > W;
    const top = split ? 20 : 30;
    this.box(0,top-1,5,split ? 27 : 13,teal);
    this.tags.within(role,()=>{
      this.text(split ? label : heading,12,top,10,teal,true);
      if(split && supplement)this.text(supplement,12,top+14,10,teal,true);
    });
    this.tags.within(this.doc.getPageCount()===1?'P':'Artifact',()=>this.right(this.edition,W,top,10,muted));
    this.line(0,52,W,52,ink,1);
    this.y = 66;
  }
  more() {
    this.start(this.label,'Artifact',this.supplement);
    this.onContinue?.();
  }
  ensure(h: number) { if (this.y + h > bottom) this.more(); }
  box(x:number,y:number,w:number,h:number,color=fog) {
    this.tags.artifact(this.page,page=>page.drawRectangle({x:margin+x,y:height-y-h,width:w,height:h,color}));
  }
  line(x:number,y:number,endX:number,endY:number,color=rule,thickness=.65) {
    this.tags.artifact(this.page,page=>page.drawLine({start:{x:margin+x,y:height-y},end:{x:margin+endX,y:height-endY},color,thickness}));
  }
  circle(x:number,y:number,r:number,color=teal,fill=white) {
    this.tags.artifact(this.page,page=>page.drawCircle({x:margin+x,y:height-y,size:r,borderColor:color,borderWidth:1.35,color:fill}));
  }
  text(value:string,x:number,y:number,size=11,color=ink,strong=false) {
    const font = strong ? this.bold : this.regular;
    this.tags.text(this.page,page=>page.drawText(value,{font,size,color,x:margin+x,y:height-y-size*.86}));
  }
  center(value:string,x:number,y:number,size=11,color=ink,strong=false) {
    this.text(value,x-(strong?this.bold:this.regular).widthOfTextAtSize(value,size)/2,y,size,color,strong);
  }
  right(value:string,x:number,y:number,size=11,color=ink,strong=false) {
    this.text(value,x-(strong?this.bold:this.regular).widthOfTextAtSize(value,size),y,size,color,strong);
  }
  wrap(raw:string,w:number,size=11):string[] {
    const out:string[]=[];
    for(const source of raw.normalize('NFC').replace(/\r\n?/g,'\n').replace(/\t/g,'    ').split('\n')){
      let line='',span=0,last=-1;
      for(const c of source){
        if(!this.chars.has(c.codePointAt(0)!)) throw new Error('PDF 글꼴이 지원하지 않는 문자('+c+')가 있습니다. 계획 화면에서 확인해 주세요.');
        if(!this.advances.has(c)) this.advances.set(c,Math.max(this.regular.widthOfTextAtSize(c,1),this.bold.widthOfTextAtSize(c,1)));
        const delta=this.advances.get(c)!*size;
        if(line && span+delta>w-1){
          const cut=last>line.length*.48 ? last : line.length;
          out.push(line.slice(0,cut));
          line=line.slice(cut+1);
          span=Array.from(line).reduce((n,ch)=>n+this.advances.get(ch)!*size,0);
          last=-1;
        }
        if(c===' ') last=line.length;
        line+=c;span+=delta;
      }
      out.push(line);
    }
    return out;
  }
  lines(lines:string[],x:number,y:number,size=11,leading=16,color=ink,strong=false) {
    lines.forEach((s,i)=>this.text(s,x,y+i*leading,size,color,strong));
  }
  paragraph(value:string,size=11,leading=16,color=ink,strong=false,role:'P'|'H1'|'H2'|'H3'='P') {
    this.tags.within(role,()=>{
      for(const line of this.wrap(value,W,size)){
        this.ensure(leading);
        this.text(line,0,this.y,size,color,strong);
        this.y+=leading;
      }
    });
  }
  finish() {
    const pages=this.doc.getPages();
    pages.forEach((p,i)=>{
      this.page=p;
      this.line(0,800,W,800);
      this.tags.within('Artifact',()=>{
        this.text('운동상담 스튜디오',0,810,9,muted,true);
        this.right((i+1)+' / '+pages.length,W,809,10,ink,true);
      });
    });
  }
}

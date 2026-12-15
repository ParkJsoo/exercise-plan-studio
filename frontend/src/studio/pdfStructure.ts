import {
  PDFName, PDFOperator, PDFOperatorNames as Op,
  type PDFArray, type PDFDocument, type PDFPage, type PDFRef,
} from 'pdf-lib';

type Block = 'H1' | 'H2' | 'H3' | 'P';
type Role = Block | 'Document' | 'Table' | 'TR' | 'TH' | 'TD';
type Element = { role: Role; ref: PDFRef; kids: PDFArray };
type Attributes = { Scope?: 'Column' | 'Row'; ColSpan?: number };

// Reading order is the order in which elements are created. Painting may happen
// later (directory page numbers), on another page, or interleaved across cells.
export class PdfStructure {
  private readonly root: Element;
  private readonly parents = new Map<PDFPage, PDFArray>();
  private readonly numbers: PDFArray;
  private pending = new Map<PDFPage, (()=>void)[]>();
  private current?: Element | 'Artifact';

  constructor(private readonly doc: PDFDocument) {
    const {context, catalog} = doc;
    this.numbers = context.obj([]);
    const tree = context.obj({
      Type: 'StructTreeRoot',
      ParentTree: context.register(context.obj({Nums: this.numbers})),
    });
    const ref = context.register(tree);
    const kids = context.obj([]);
    this.root = {role:'Document', kids, ref:context.register(context.obj({
      Type:'StructElem', S:'Document', P:ref, K:kids,
    }))};
    tree.set(PDFName.of('K'), this.root.ref);
    catalog.set(PDFName.of('StructTreeRoot'), ref);
    catalog.set(PDFName.of('MarkInfo'), context.obj({Marked:true}));
  }

  addPage(page: PDFPage) {
    const {context} = this.doc;
    const key = context.obj(this.parents.size);
    const owners = context.obj([]);
    this.parents.set(page, owners);
    this.numbers.push(key);
    this.numbers.push(context.register(owners));
    page.node.set(PDFName.of('StructParents'), key);
    page.node.set(PDFName.of('Tabs'), PDFName.of('S'));
  }

  node(role: Role, parent = this.root, attributes?: Attributes): Element {
    const {context} = this.doc;
    const kids = context.obj([]);
    const ref = context.register(context.obj({
      Type:'StructElem', S:role, P:parent.ref, K:kids,
      A:attributes && {O:'Table', ...attributes},
    }));
    parent.kids.push(ref);
    return {role, ref, kids};
  }

  within(target: Element | Block | 'Artifact', draw: () => void) {
    const previous = this.current;
    this.current = typeof target === 'string' && target !== 'Artifact' ? this.node(target) : target;
    try { draw(); } finally { this.current = previous; }
  }

  // Draw column headers again on continuation pages without creating extra rows.
  header(table: Element, titles: string[], draw: (title:string, index:number) => void) {
    const row = this.node('TR',table);
    titles.forEach((title,i) => this.within(this.node('TH',row,{Scope:'Column'}), () => draw(title,i)));
    return () => this.within('Artifact', () => titles.forEach(draw));
  }

  // Some readers use stream order even in tagged files. Keep the rest of a
  // directory page behind its first as-yet unknown destination, including fills.
  defer(page: PDFPage, draw: () => void) {
    if (!this.pending.has(page)) this.pending.set(page, []);
    this.pending.get(page)!.push(draw);
  }

  flush() {
    const pages = this.pending;
    this.pending = new Map();
    for (const operations of pages.values()) for (const paint of operations) paint();
  }

  artifact(page: PDFPage, draw: (page: PDFPage) => void) {
    this.paint(page, 'Artifact', draw);
  }

  text(page: PDFPage, draw: (page: PDFPage) => void) {
    this.paint(page, this.current ?? this.node('P'), draw);
  }

  private paint(page: PDFPage, element: Element | 'Artifact', draw: (page: PDFPage) => void) {
    if (this.pending.has(page)) {
      this.defer(page, () => this.paint(page, element, draw));
      return;
    }
    if (element === 'Artifact') {
      page.pushOperators(PDFOperator.of(Op.BeginMarkedContent, [PDFName.of('Artifact')]));
      draw(page);
      page.pushOperators(PDFOperator.of(Op.EndMarkedContent));
      return;
    }
    const owners = this.parents.get(page)!;
    const id = owners.size();
    owners.push(element.ref);
    element.kids.push(this.doc.context.obj({Type:'MCR', Pg:page.ref, MCID:id}));
    // pdf-lib accepts a literal operand for the inline property dictionary.
    page.pushOperators(PDFOperator.of(Op.BeginMarkedContentSequence, [PDFName.of(element.role), '<< /MCID '+id+' >>']));
    draw(page);
    page.pushOperators(PDFOperator.of(Op.EndMarkedContent));
  }
}

// The PDF renderer only opens the two bundled single-face TrueType fonts.
declare module 'fontkit' {
  import type { PDFDocument } from 'pdf-lib';
  export const create: Parameters<PDFDocument['registerFontkit']>[0]['create'];
}

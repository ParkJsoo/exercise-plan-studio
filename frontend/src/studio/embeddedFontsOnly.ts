// pdf-lib checks standard names even when given an embedded TTF. Keep that
// check, but never load the optional Core 14 metrics or fall back to Helvetica.
export { StandardFonts as FontNames } from 'pdf-lib/es/api/StandardFonts';

export const Encodings = {};
export const Font = {
  load(): never {
    throw new Error('PDF에 포함할 한글 글꼴을 지정하세요.');
  },
};

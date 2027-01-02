// Recognize external labels only to defer review. Never infer a new target
// from a named scale or from an old record.
const normalizeIntensity=(value:string)=>value.normalize('NFKC')
  .replace(/[‐‑‒–—―−﹘﹣]/g,'-').replace(/[∼〜⁓]/g,'~');

const namedScale=/borg|보르?그|c[.\s]*r[\s._~-]*10(?!\d)/i;
export function externalIntensity(value:string) {
  const text=normalizeIntensity(value);
  if (namedScale.test(text)) return true;
  const bounds=/(?<![\d.])6\s*점?\s*[~-]\s*20(?!\d|\.\d|\s*(?:%|RM|회|세트|분|초|kg|bpm|km|m|시간))/i;
  // Recorded text can contain both a score and a scale. Inspect bounds alone.
  return bounds.test(text);
}
export const externalIntensityNotice='외부 척도의 점수를 자동으로 적용하지 않습니다. 원래 기록을 보존하고 운동 강도의 기준을 다시 확인하세요. 점수를 다른 척도로 환산하지 마세요.';

// Keep the stated scale. Scores are never converted from one scale to another.
export function invalidRpeIntensity(value: string): boolean {
  if (externalIntensity(value)) return true;
  const text = normalizeIntensity(value);
  if (/^\s*\d+(?:\.\d+)?\s*점\s*$/.test(text)) return true;
  const scale = /(?<![\d.])0\s*[~–—-]\s*10(?!\d|\.\d)/g;
  const ranges = [...text.matchAll(scale)];
  if (!/RPE/i.test(text) && !(/\d/.test(text) && /자각적?\s*노력|노력\s*척도|노력도|노력\s*[-.\d]/.test(text)) &&
      !(ranges.length && (/노력|척도|중\s*-?\s*\.?\d/.test(text) || /^[\d.\s·~–—-]+$/.test(text)))) return false;
  if (ranges.length !== 1) return true;
  // A percentage, duration or repetition count cannot supply a missing score.
  const target = text.replace(scale,' ')
    .replace(/(?:\d+(?:\.\d+)?|\.\d+)(?:\s*[-–—~]\s*(?:\d+(?:\.\d+)?|\.\d+))?\s*(?:%|RM|회|세트|분|초|kg|bpm|sec|분당|박|km|시간|m(?:in)?\b|s\b)/gi,' ')
    .replace(/(\d)\s*[-–—~]\s*(?=\d)/g,'$1~')
    .replace(/-\s+(?=\.?\d)/g,'-');
  const scores = target.match(/-?(?:\d+(?:\.\d+)?|\.\d+)/g) ?? [];
  return !scores.length || scores.some(score => Number(score)<0 || Number(score)>10);
}

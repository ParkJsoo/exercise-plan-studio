// Keep the stated scale. Scores are never converted from one scale to another.
export function invalidRpeIntensity(value: string): boolean {
  const text = value.normalize('NFKC').replace(/−/g,'-');
  const scale = /(?<![\d.])(0\s*[~–—-]\s*10|6\s*[~–—-]\s*20)(?!\d|\.\d)/g;
  const ranges = [...text.matchAll(scale)];
  if (!/RPE/i.test(text) && !(/\d/.test(text) && /자각적?\s*노력|노력\s*척도/.test(text)) &&
      !(ranges.length && (/노력|척도|중\s*-?\s*\.?\d/.test(text) || /^[\d.\s·~–—-]+$/.test(text)))) return false;
  if (ranges.length !== 1) return true;
  const [min,max] = ranges[0][0].startsWith('0') ? [0,10] : [6,20];
  // A percentage, duration or repetition count cannot supply a missing score.
  const target = text.replace(scale,' ')
    .replace(/(?:\d+(?:\.\d+)?|\.\d+)(?:\s*[-–—~]\s*(?:\d+(?:\.\d+)?|\.\d+))?\s*(?:%|RM|회|세트|분|초|kg)/gi,' ')
    .replace(/(\d)\s*[-–—~]\s*(?=\d)/g,'$1~')
    .replace(/-\s+(?=\.?\d)/g,'-');
  const scores = target.match(/-?(?:\d+(?:\.\d+)?|\.\d+)/g) ?? [];
  return !scores.length || scores.some(score => Number(score)<min || Number(score)>max);
}

// Preserve both fields in source order. A repeated label can describe
// conflicting targets, so the operator must select the intended value.
export function readIntensity(line: string) {
  const fields = [...line.matchAll(/(강도|척도)\s*[:：]\s*([^;|]*?)(?=강도\s*[:：]|척도\s*[:：]|[;|]|$)/g)];
  const value = fields.map(field=>field[2].trim()).join(' · ');
  const ambiguous = fields.some(field=>!field[2].trim()) ||
    new Set(fields.map(field=>field[1])).size !== fields.length || invalidRpeIntensity(value);
  return {value:ambiguous ? '' : value, ambiguous};
}

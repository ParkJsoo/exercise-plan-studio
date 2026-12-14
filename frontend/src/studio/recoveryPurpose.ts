import { CARDS } from './plan/catalog';
import type { Exercise } from './plan/types';
import { matchesMovementRestriction } from './resistanceDose';
import { unresolved } from './tools';

const compact=(value:string)=>value.normalize('NFKC').replace(/\s/g,'');

// Recovery compares movement purposes, not loads. Editing the displayed
// purpose does not remove a known movement's original purpose.
function cardPurpose(ex:Exercise) {
  if(ex.kind!=='resistance' || ex.sideDose)return;
  const custom=!ex.cardId || ex.cardId==='custom';
  return CARDS.find(c=>c.kind==='resistance' && (custom
    ? c.equipment===ex.equipment && matchesMovementRestriction(ex.name,c,ex.equipment)
    : c.id===ex.cardId))?.purpose;
}

export function sharedPurpose(a:Exercise,b:Exercise):string|undefined {
  const left=compact(a.purpose),right=compact(b.purpose);
  if (left===right && !unresolved(a.purpose)) return a.purpose.trim().normalize('NFKC');
  const first=cardPurpose(a),second=cardPurpose(b);
  if (first && (first===second || compact(first)===right)) return first;
  if (second && compact(second)===left) return second;
}

import { domeMentions } from './facility';
import type { Card } from './plan/types';

export const compactChoice=(s:string)=>domeMentions(s.normalize('NFKC').toLowerCase().replace(/[\s·_()\[\]–-]/g,''));
export function exerciseAliases(c:Card) {
  const names=[compactChoice(c.name)];
  if(c.id.startsWith('machine-'))names.push(compactChoice(c.equipment));
  if(['machine-leg-press','machine-chest-press'].includes(c.id))names.push(compactChoice(c.name).slice(2));
  if(c.id==='cycle')names.push('자전거','사이클');
  if(c.id==='push-up')names.push('푸시업','팔굽혀펴기');
  if(c.id==='goblet-squat')names.push('고블릿스쿼트');
  if(c.id==='chair-squat')names.push('의자스쿼트');
  return names;
}

import type { Member } from '../src/studio/model';
import type { ResistanceRecord } from '../src/studio/resistanceDose';
import { priorMatch } from '../src/studio/priorPerformance';

// Isolated dose tests begin after selection. The history and browser suites
// exercise the actual grant, lookup and selection path.
export function historyFixture(member:Member,row:ResistanceRecord,{performedOn,checkedOn}:{performedOn:string;checkedOn:string}) {
  return {priorOn:performedOn,priorCheckedOn:checkedOn,
    priorMatch:priorMatch(member,row,performedOn,checkedOn,'fixture-previous')};
}

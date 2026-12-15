import { notes, checkNote } from './notes';
import { test, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { longitudinal, profiles, type Decision } from './scenario';

test('건강 제한과 재활 지시 변경 전수 검사',({},info)=>{
  const decisions=['id,step,expectedAllow,actualAllow'];
  const failures:{id:string;step:string;detail?:string}[]=[];
  const results={allowed:0,blocked:0,missed:0,overblocked:0,errors:0};
  function run(id:string,check:(record:Decision)=>void) {
    try {
      check((step,want,actual,detail)=>{
        decisions.push([id,step,want,actual].join(','));
        results[want?(actual?'allowed':'overblocked'):(actual?'missed':'blocked')]++;
        if(want!==actual) failures.push({id,step,detail});
      });
    } catch(error) {
      results.errors++;
      failures.push({id,step:'error',detail:String(error)});
    }
  }
  const cohort=[...profiles()];
  cohort.forEach((profile,i)=>run('P'+i,record=>longitudinal(profile,record)));
  const texts=[...notes()];
  texts.forEach((note,i)=>run('N'+i,record=>checkNote(note,record)));
  const output=info.project.outputDir;
  writeFileSync(join(output,'decisions.csv'),decisions.join('\n')+'\n');
  writeFileSync(join(output,'results.json'),JSON.stringify({results,cohort,texts,failures},null,2));
  console.log(results);
  expect(failures.length,JSON.stringify(failures.slice(0,3))).toBe(0);
});

import { test } from '@playwright/test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { POLICY_VERSION } from '../../src/studio/model';
import { cohort, weeks } from './cohort';
import { simulate } from './run';

test('가상 회원의 주간 수행 반응과 확정 계획을 대조한다',({},info)=>{
  const index = process.env.MEMBER_INDEX;
  const profiles = cohort.map((profile,id)=>({profile,id})).filter(({id})=>index==null || String(id)===index);
  assert(profiles.length>0,'MEMBER_INDEX must be 0–'+(cohort.length-1));
  const counts:Record<string,number> = {};
  const decisions = ['id,week,signal,kind,sets,reps'];
  const failures = [];
  let sessions = 0;
  for(const {profile,id} of profiles) {
    let completed = 0;
    try {
      simulate(profile,(week,signal,kind,sets,reps)=>{
        completed = week;
        counts[kind] = (counts[kind]??0)+1;
        if(sets) sessions += profile.days.length;
        decisions.push([id,week,signal,kind,sets,reps].join(','));
      });
      assert.equal(completed,weeks);
    } catch(error) {
      failures.push({id,week:completed+1,error:String(error)});
    }
  }
  const summary = {policy:POLICY_VERSION,members:profiles.length,weeks,counts,sessions,failed:failures.length};
  const save = (name:string,data:string)=>writeFileSync(join(info.project.outputDir,name),data);
  save('results.json',JSON.stringify({summary,profiles,failures},null,2));
  save('decisions.csv',decisions.join('\n')+'\n');
  console.log(summary);
  assert.equal(failures.length,0,JSON.stringify(failures.slice(0,3)));
});

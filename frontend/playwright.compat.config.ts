import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import { defineConfig } from '@playwright/test';

const port=process.env.STUDIO_COMPAT_PORT??'5205';
const baseURL='http://127.0.0.1:'+port;
const chrome=process.env.AUDITOR_CHROME_PATH;

// Keep the macOS browser support directory separate from the user's browser profiles.
if(process.platform==='darwin'&&!process.env.CFFIXED_USER_HOME) {
  const home=fileURLToPath(new URL('../.cache/compat-home/',import.meta.url));
  mkdirSync(home,{recursive:true,mode:0o700});
  process.env.CFFIXED_USER_HOME=home;
}

export default defineConfig({
  testDir:'./tests',
  testMatch:['**/priority-chat.spec.ts','**/retry-chat.spec.ts','**/comparison-chat.spec.ts','**/plan-change.spec.ts','**/personal-questions.spec.ts','**/personal-week.spec.ts','**/personal-plan.spec.ts','**/personal-home.spec.ts','**/period-preview.spec.ts','**/keyboard-navigation.spec.ts','**/plan-touch.spec.ts','**/visit-browser.spec.ts','**/backup.spec.ts','**/vault.spec.ts','**/recovery.spec.ts'],
  outputDir:'../.cache/compat',
  use:{baseURL,locale:'ko-KR',timezoneId:'Asia/Seoul'},
  workers:3,
  timeout:60_000,
  projects:[
    {name:'chromium',use:{browserName:'chromium',launchOptions:chrome?{executablePath:chrome}:undefined}},
    {name:'firefox',use:{browserName:'firefox'}},
    {name:'webkit',use:{browserName:'webkit'}},
  ],
  webServer:{command:'npm run preview -- --port '+port,url:baseURL},
});

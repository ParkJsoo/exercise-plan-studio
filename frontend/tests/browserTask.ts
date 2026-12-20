import {expect,type Locator,type Page,type TestInfo} from '@playwright/test';
import {PDFDocument} from 'pdf-lib';
import {readFile} from 'node:fs/promises';

export function actions(page:Page) {
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const hit=(name:string)=>page.viewportSize()!.width<1000?button(name).tap():button(name).click();
  const fill=(name:string,value:string)=>field(name).fill(value);
  const fits=async()=>expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  return {button,field,hit,fill,fits};
}

export async function expectRevisedWalk(guide:Locator,previous:number,current:number) {
  const action=guide.locator('.guide-action');
  await expect(action).toContainText(`실행량: 휴식 포함 총 ${current}분`);
  await expect(action).toContainText(`소요 시간: ${current}분`);
  // 확정 시각에도 같은 분 값이 있을 수 있으므로 이전 운동 시간은 본문 전체에서 검사한다.
  await expect(guide.locator('section').filter({hasText:`${previous}분`})).toHaveCount(0);
}

export async function output(page:Page,info:TestInfo,name:string,pages:number) {
  const {hit,fits}=actions(page);
  await fits();
  await page.screenshot({path:info.outputPath(name+'.png')});
  const [download]=await Promise.all([page.waitForEvent('download'),hit('PDF 파일 받기')]);
  const file=info.outputPath(name+'.pdf');
  await download.saveAs(file);
  expect(await download.failure()).toBeNull();
  if(name==='plan')expect(download.suggestedFilename()).toContain('2026-12-14');
  expect((await PDFDocument.load(await readFile(file))).getPageCount()).toBe(pages);
}

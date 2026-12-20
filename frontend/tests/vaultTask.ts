import {expect,type Page} from '@playwright/test';
import {unlock,vaultAccess,vaultKey} from '../src/studio/vault';

export const vaultPassword='합성 사례 전용 비밀번호 123';
export async function submitPassword(page:Page,password=vaultPassword) {
  const dialog=page.locator('.vault-dialog');
  await dialog.getByLabel('저장소 비밀번호',{exact:true}).fill(password);
  if(await dialog.locator('[name=repeat]').count())await dialog.locator('[name=repeat]').fill(password);
  await dialog.getByRole('button',{name:/설정하고 계속|잠금 해제/}).click();
}
export async function openStorage(page:Page) {
  const toggle=page.getByRole('button',{name:'저장본·백업',exact:true});
  if(await toggle.isVisible() && await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
}
export async function storageAction(page:Page,name:string) {
  if(name==='저장한 작업 불러오기'||name==='보관한 상담 열기')await openStorage(page);
  const locked=await page.locator('.vault-lock').count()===0;
  await page.getByRole('button',{name,exact:true}).click();
  if(locked)await submitPassword(page);
  await expect(page.locator('.vault-dialog')).toHaveCount(0);
}

// Simulate a plaintext working copy from an older release, without adding a test API to the app.
export async function olderWorkspace(page:Page) {
  const {id,raw,header}=await page.evaluate(key=>{
    const id=Object.keys(localStorage).find(k=>k.startsWith('exercise-plan-studio.workspace.v1.'))!;
    return {id,raw:localStorage.getItem(id)!,header:localStorage.getItem(key)!};
  },vaultKey);
  const storage={length:1,key:()=>id,getItem:(k:string)=>k===id?raw:header} as unknown as Storage;
  const db=vaultAccess(storage,await unlock(storage,vaultPassword,header));
  return {id,saved:JSON.parse((await db.read(id)).raw!)};
}

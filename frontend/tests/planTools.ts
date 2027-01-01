import type {Page,Locator} from '@playwright/test';

export async function openSchedule(page:Page) {
  const toggle=page.getByRole('button',{name:'운동 일정',exact:true});
  if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
}

export async function openAlternatives(page:Page) {
  const options=page.locator('.session-plan .round-options');
  if(await options.getAttribute('open')===null)await options.locator('summary').click();
}

function walking(page:Page) {
  return page.locator('.exercise-card').filter({has:page.getByText('걷기',{exact:true})}).first();
}

export function walkTime(page:Page) {
  return walking(page).getByLabel('운동 시간 (분)',{exact:true});
}

export async function setWalkTime(page:Page,value:string) {
  const card=walking(page);
  if(await card.getAttribute('open')===null)await card.locator('summary').first().click();
  await openRecord(card);
  await walkTime(page).fill(value);
}

export async function openSessionInfo(page:Page) {
  const info=page.locator('.session-settings');
  if(await info.getAttribute('open')===null)await info.locator(':scope > summary').click();
}

export async function openRecord(card:Locator) {
  const check=card.locator('.record-check');
  if(await check.count() && await check.getAttribute('aria-expanded')==='false')await check.click();
}

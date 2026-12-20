import type {Page} from '@playwright/test';

export async function openSchedule(page:Page) {
  const toggle=page.getByRole('button',{name:'운동 일정',exact:true});
  if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
}

export async function openAlternatives(page:Page) {
  const options=page.locator('.session-editor .round-options');
  if(await options.getAttribute('open')===null)await options.locator('summary').click();
}

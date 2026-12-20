import type { Page } from '@playwright/test';

export async function openMemberSections(page:Page, ...sections:('training'|'check')[]) {
  for (const section of sections) {
    const details=page.locator('#setup-member details.member-'+section);
    if ((await details.getAttribute('open'))===null) await details.locator(':scope > summary').click();
  }
}

export async function openDraftOptions(page:Page) {
  const menu=page.locator('#setup-prepare .draft-options');
  if(await menu.getAttribute('open')===null)await menu.locator('summary').click();
}

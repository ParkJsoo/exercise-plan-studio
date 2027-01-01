import { expect, type Locator } from '@playwright/test';

export async function checkQuestionRecovery(chat: Locator, input: Locator, sendLabel: string) {
  const send = chat.getByRole('button', {name: sendLabel, exact: true});
  const before = await chat.getByRole('log', {includeHidden: true}).textContent();
  for (const [text, reason] of [['   ', '공백'], ['가'.repeat(161), '160자']]) {
    await input.fill(text);
    await input.press('Enter');
    await expect(input).toHaveValue(text);
    await expect(send).toBeDisabled();
    await expect(input).toHaveAccessibleDescription(new RegExp(reason));
    await expect(chat.getByRole('log', {includeHidden: true})).toHaveText(before ?? '');
    await chat.getByRole('button', {name: '입력 지우기'}).click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('');
  }
  await input.fill('가'.repeat(160));
  await expect(send).toBeEnabled();
  await expect(input).not.toHaveAttribute('aria-invalid', 'true');
  await input.fill('');
}

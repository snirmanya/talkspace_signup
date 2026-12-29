import type { Locator } from '@playwright/test';
import { expect } from '../../fixtures/test.fixture.js';

export class OtpInputs {
  constructor(private readonly fields: readonly Locator[]) {}

  async clear(): Promise<void> {
    await this.waitForFields('clear');
    for (const field of [...this.fields].reverse()) {
      if (await field.inputValue()) await field.clear();
    }
    await this.waitForFields('enter');
  }

  private async waitForFields(action: 'clear' | 'enter'): Promise<void> {
    if (this.fields.length !== 6) throw new Error('Expected six verification code fields.');
    // Poll only readiness so a failure never includes the contents of a code field.
    await expect.poll(async () => {
      const ready = await Promise.all(this.fields.map(async field =>
        await field.count() === 1 && await field.isVisible() && await field.isEditable()
        && (action === 'clear' || await field.inputValue() === '')));
      return ready.every(Boolean);
    }, {
      timeout: 5_000,
      message: action === 'clear'
        ? 'All six verification fields must be visible and editable before clearing.'
        : 'All six verification fields must be visible, editable and empty before entry.',
    }).toBe(true);
  }

  async enter(code: string, mode: 'auto-submit' | 'continue'): Promise<void> {
    if (!/^\d{6}$/.test(code)) throw new Error('Expected a six-digit verification code.');
    await this.waitForFields('enter');
    for (const [index, field] of this.fields.entries()) {
      try {
        await field.press(code[index]);
      } catch {
        throw new Error(`Could not enter verification digit ${index + 1}.`);
      }
      // Signup can unmount the form as soon as the final digit is entered.
      if (mode === 'auto-submit' && index === 5) return;
      if (await field.inputValue() !== code[index]) {
        throw new Error(`Verification field ${index + 1} did not retain the entered digit.`);
      }
    }
  }
}

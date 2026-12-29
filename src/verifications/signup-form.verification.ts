import { SignupPageText } from '../../const-data/pages/signup.page.js';
import { expect, softExpect, test } from '../fixtures/test.fixture.js';
import type { SignupPage } from '../pages/signup.page.js';

const fields = ['email', 'nickname', 'password', 'state'] as const;
type Field = typeof fields[number];
type FormErrors = Partial<Record<Field, string>>;

export class SignupFormVerification {
  constructor(private readonly signup: SignupPage) {}

  async verifyCountry(code: keyof typeof SignupPageText.countries): Promise<void> {
    const country = SignupPageText.countries[code];
    await expect(this.signup.selectedCountry, `Selected country is ${country}`).toHaveText(country);
    if (code === 'US') {
      await softExpect(this.signup.stateInput, 'State is visible for the US').toBeVisible();
    } else {
      await softExpect(this.signup.stateInput, 'State is hidden for the UK').toBeHidden();
      await softExpect(this.signup.stateError, 'State error is hidden for the UK').toBeHidden();
    }
  }

  // Omitted errors must be hidden, including after individual corrections.
  async verifyErrors(expected: FormErrors): Promise<void> {
    for (const field of fields) await this.verifyFieldError(field, expected[field]);
  }

  private async verifyFieldError(field: Field, message?: string): Promise<void> {
    const error = this.signup[`${field}Error`];
    if (message === undefined) {
      await softExpect(error, `${field} error cleared`).toBeHidden();
      return;
    }
    await softExpect(error, `${field} error visible`).toBeVisible();
    await softExpect(error, `${field} error message`).toHaveText(message);
  }

  async verifyPassword(value: string, strength: string, error?: string): Promise<void> {
    // Keep the input out of assertion diffs, including the over-limit sample.
    const previousErrors = test.info().errors.length;
    await softExpect.poll(async () => await this.signup.passwordInput.inputValue() === value,
      'The password field contains the full sample').toBe(true);
    // Feedback for a truncated or changed sample cannot verify the intended password.
    if (test.info().errors.length > previousErrors) return;

    await softExpect(this.signup.passwordStrength, 'Strength feedback is visible').toBeVisible();
    await softExpect(this.signup.passwordStrength, 'Strength rating matches the sample').toHaveText(strength);
    await this.verifyFieldError('password', error);
  }
}

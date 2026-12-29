import { SignupPageText } from '../../const-data/pages/signup.page.js';
import type { Page } from '@playwright/test';
import { BasePage } from '../core/base-page.js';
import type { TestLogger } from '../core/logger.js';

const actions = [
  'navigate', 'enterEmail', 'enterPassword', 'togglePasswordVisibility',
  'enterNickname', 'selectCountry', 'selectState', 'submit',
] as const;

export class SignupPage extends BasePage<typeof actions[number]> {
  constructor(page: Page, logger: TestLogger) {
    super(page, logger, actions);
  }

  readonly heading = this.page.getByRole('heading', { name: SignupPageText.heading, exact: true });
  readonly emailInput = this.page.getByTestId('emailInput');
  readonly passwordInput = this.page.getByTestId('createAccountPasswordInput');
  readonly passwordStrength = this.page.getByText(SignupPageText.strength.label);
  readonly passwordToggle = this.page.getByRole('button', { name: SignupPageText.passwordToggle });
  readonly nicknameInput = this.page.getByTestId('nicknameInput');
  readonly countryInput = this.page.getByTestId('countryDropdownInput');
  readonly selectedCountry = this.page.getByTestId('countryDropdownSelectedValue');
  readonly stateInput = this.page.getByTestId('stateDropdownInput');
  readonly selectedState = this.page.getByTestId('stateDropdownSelectedValue');
  readonly submitButton = this.page.getByTestId('createAccountSubmitButton');

  readonly emailError = this.page.getByTestId('emailInput-error');
  readonly passwordError = this.page.getByTestId('createAccountPasswordInput-error');
  readonly nicknameError = this.page.getByTestId('nicknameInput-error');
  readonly stateError = this.page.getByTestId('stateDropdown-error');

  readonly loginLink = this.page.getByTestId('loginLink');
  readonly telemedicineLink = this.page.getByTestId('telemedicineLink');
  readonly cancellationLink = this.page.getByTestId('createAccountCancellationLink');
  readonly termsLink = this.page.getByTestId('createAccountTermsLink');
  readonly privacyLink = this.page.getByTestId('createAccountPrivacyLink');
  readonly statePrivacyLink = this.page.getByTestId('createAccountNoticeOfUSStatePrivacyRightsLink');

  async navigate(): Promise<void> {
    await this.step('navigate', 'Open the signup page', () => this.page.goto('/signup/autoswitchpt'));
  }

  async enterEmail(email: string): Promise<void> {
    this.maskValue(email);
    await this.step('enterEmail', 'Enter email address', () => this.emailInput.fill(email));
  }

  async emailHasTypeMismatch(): Promise<boolean> {
    return this.emailInput.evaluate((input: HTMLInputElement) => input.validity.typeMismatch);
  }

  async enterPassword(password: string): Promise<void> {
    this.maskValue(password);
    await this.step('enterPassword', 'Enter password', () => this.passwordInput.fill(password));
  }

  async togglePasswordVisibility(): Promise<void> {
    await this.step('togglePasswordVisibility', 'Toggle password visibility', () => this.passwordToggle.click());
  }

  async enterNickname(nickname: string): Promise<void> {
    await this.step('enterNickname', 'Enter nickname', () => this.nicknameInput.fill(nickname));
  }

  async selectCountry(code: string): Promise<void> {
    await this.step('selectCountry', 'Select country', async () => {
      await this.countryInput.press('ArrowDown');
      await this.page.getByTestId(`countryDropdownOption-${code}`).click();
    });
  }

  async selectState(code: string): Promise<void> {
    await this.step('selectState', 'Select state', async () => {
      await this.stateInput.press('ArrowDown');
      await this.page.getByTestId(`stateDropdownOption-${code}`).click();
    });
  }

  async submit(): Promise<void> {
    await this.step('submit', 'Submit the signup form', () => this.submitButton.click());
  }
}

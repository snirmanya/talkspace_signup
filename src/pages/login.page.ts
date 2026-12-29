import { LoginPageText } from '../../const-data/pages/login.page.js';
import type { Page } from '@playwright/test';
import { BasePage } from '../core/base-page.js';
import type { TestLogger } from '../core/logger.js';
import { OtpInputs } from './components/otp-inputs.js';

const actions = ['navigate', 'openSignInLink', 'enterCredentials', 'submit', 'verifyCode', 'clearRejectedCode'] as const;

export class LoginPage extends BasePage<typeof actions[number]> {
  constructor(page: Page, logger: TestLogger) {
    super(page, logger, actions);
  }

  readonly heading = this.page.getByText(LoginPageText.heading, { exact: true });
  readonly emailInput = this.page.getByTestId('emailInput');
  readonly passwordInput = this.page.getByTestId('loginPasswordInput');
  readonly signInButton = this.page.getByTestId('signInButton');

  readonly challenge = this.page.getByRole('heading', { name: LoginPageText.challenge, exact: true });
  readonly codeInputs = this.page.getByRole('textbox', { name: LoginPageText.codeInput });
  private readonly digits = new OtpInputs(Array.from({ length: 6 }, (_, i) => this.codeInputs.nth(i)));
  readonly codeError = this.page.getByText(LoginPageText.invalidCode, { exact: true });
  readonly continueButton = this.page.getByRole('button', { name: LoginPageText.continueButton, exact: true });

  async navigate(): Promise<void> {
    await this.step('navigate', 'Open the login page', () => this.page.goto('/login'));
  }

  async openSignInLink(href: string): Promise<void> {
    await this.step('openSignInLink', 'Follow the Sign in button from the email', async () => {
      if (href !== new URL('/', this.page.url()).href) {
        throw new Error('Unexpected sign-in destination for this environment.');
      }
      await this.page.goto(href);
    });
  }

  async enterCredentials(email: string, password: string): Promise<void> {
    this.maskValue(email);
    this.maskValue(password);
    await this.step('enterCredentials', 'Enter the registered credentials', async () => {
      await this.emailInput.fill(email);
      await this.passwordInput.fill(password);
    });
  }

  async submit(): Promise<void> {
    await this.step('submit', 'Submit login credentials', () => this.signInButton.click());
  }

  async clearRejectedCode(): Promise<void> {
    await this.step('clearRejectedCode', 'Clear any remaining sign-in digits', () => this.digits.clear());
  }

  async verifyCode(code: string): Promise<void> {
    this.maskValue(code);
    await this.step('verifyCode', 'Confirm the sign-in code', async () => {
      await this.digits.enter(code, 'continue');
      await this.continueButton.click();
    });
  }
}

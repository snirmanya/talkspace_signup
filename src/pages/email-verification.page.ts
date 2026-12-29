import { EmailVerificationPageText, resendCodePath, signupCodePath } from '../../const-data/pages/email-verification.page.js';
import type { Page, Request } from '@playwright/test';
import { BasePage } from '../core/base-page.js';
import { networkFailureReason } from '../core/browser-events.js';
import { DiagnosticError } from '../core/diagnostics.js';
import type { TestLogger } from '../core/logger.js';
import { OtpInputs } from './components/otp-inputs.js';

const actions = ['resendCode', 'openUpdateEmail', 'openVerificationLink', 'clearRejectedCode', 'enterCode'] as const;
type CodePath = typeof signupCodePath | typeof resendCodePath;

function requestCategory(path: string) {
  if (path === signupCodePath) return 'signup-code';
  if (path === resendCodePath) return 'resend-code';
  if (path === '/email-verification' || path.startsWith('/v2/auth/email-verification/')) return 'email-verification';
  if (/\/(providers?|matching|matches)(\/|$)/i.test(path)) return 'provider';
  if (/\/rooms?(\/|$)/i.test(path)) return 'room';
  return 'other';
}

export class EmailVerificationPage extends BasePage<typeof actions[number]> {
  constructor(page: Page, logger: TestLogger) {
    super(page, logger, actions);
    logger.setNetworkClassifier(page.context(), requestCategory);
  }

  readonly verified = this.page.getByText(EmailVerificationPageText.verified, { exact: true });
  readonly invalidEmail = this.page.getByText(EmailVerificationPageText.invalidEmail, { exact: true });
  readonly codeError = this.page.getByText(EmailVerificationPageText.invalidCode, { exact: true });
  readonly prompt = this.page.getByText(EmailVerificationPageText.prompt, { exact: true });
  readonly linkNotice = this.page.getByText(EmailVerificationPageText.linkNotice);
  readonly resendEmailButton = this.page.getByRole('button', {
    name: EmailVerificationPageText.resendEmailButton, exact: true,
  });
  readonly linkSupport = this.page.getByText(EmailVerificationPageText.contactSupportLink, { exact: true });
  readonly codeInputs = Array.from({ length: 6 }, (_, index) =>
    this.page.getByTestId(`verificationCodeInput${index}`));
  private readonly digits = new OtpInputs(this.codeInputs);
  readonly resendCodeButton = this.page.getByTestId('otpEmailVerificationResendCodeButton');
  readonly updateEmailButton = this.page.getByTestId('update-email-link');
  readonly contactSupportLink = this.page.getByTestId('otpEmailVerificationContactSupportLink');

  async isVerificationActive(): Promise<boolean> {
    const controls = [this.prompt, this.codeError, this.invalidEmail, this.verified, this.resendCodeButton, this.updateEmailButton,
      this.linkNotice, this.resendEmailButton, ...this.codeInputs];
    return (await Promise.all(controls.map(control => control.isVisible()))).some(Boolean);
  }

  async showsRecipient(address: string): Promise<boolean> {
    const text = await this.page.locator('body').innerText();
    return text.toLowerCase().split(/\s+/).includes(address.toLowerCase());
  }

  async resendCode(): Promise<void> {
    await this.step('resendCode', 'Request another code and verify resend acceptance', async () => {
      const status = await this.observeCodeRequest(resendCodePath, () => this.resendCodeButton.click());
      if (status !== 200) throw new DiagnosticError('Validation Error', `Signup code resend returned HTTP ${status}.`);
    });
  }

  async openUpdateEmail(): Promise<void> {
    await this.step('openUpdateEmail', 'Open the email update form', () => this.updateEmailButton.click());
  }

  async openVerificationLink(href: string): Promise<void> {
    this.maskValue(href);
    await this.step('openVerificationLink', 'Follow the email verification link', async () => {
      try {
        await this.page.goto(href, { waitUntil: 'domcontentloaded' });
      } catch {
        throw new Error('Could not open the email verification link.');
      }
    });
  }

  async clearRejectedCode(): Promise<void> {
    await this.step('clearRejectedCode', 'Clear any remaining digits after rejection', () => this.digits.clear());
  }

  async submitCodeAndWait(code: string): Promise<number> {
    this.maskValue(code);
    return this.step('enterCode', 'Enter the code and wait for signup verification', () =>
      this.observeCodeRequest(signupCodePath, () => this.digits.enter(code, 'auto-submit')));
  }

  private async observeCodeRequest(path: CodePath, action: () => Promise<void>): Promise<number> {
    const operation = path === resendCodePath ? 'Signup code resend' : 'Signup code verification';
    const controller = new AbortController();
    let submission: Request | undefined;
    const observe = (request: Request) => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === path) {
        submission ??= request;
      }
    };
    const options = {
      predicate: (request: Request) => request === submission,
      signal: controller.signal,
      timeout: 15_000,
    };
    this.page.on('request', observe);
    const outcome = Promise.race([
      this.page.waitForEvent('requestfinished', options).then(request => ({ request, failed: false })),
      this.page.waitForEvent('requestfailed', options).then(request => ({ request, failed: true })),
    ]).catch(() => undefined);
    try {
      await action();
      const result = await outcome;
      if (!result) {
        if (this.page.isClosed()) throw new DiagnosticError('Network Error', `${operation} page closed.`);
        const reason = submission ? 'did not finish' : 'was not observed';
        throw new DiagnosticError('Network Error', `${operation} request ${reason} within 15 seconds.`);
      }
      const { request, failed } = result;
      if (failed) {
        throw new DiagnosticError('Network Error', `${operation} request failed (${networkFailureReason(request)}).`);
      }
      const status = (await request.response().catch(() => null))?.status();
      if (!status) throw new DiagnosticError('Network Error', `${operation} completed without a response status.`);
      if (status === 429 || status >= 500) {
        throw new DiagnosticError('Network Error', `${operation} returned HTTP ${status}.`);
      }
      return status;
    } finally {
      this.page.off('request', observe);
      controller.abort();
    }
  }

  async enterCode(code: string): Promise<void> {
    this.maskValue(code);
    await this.step('enterCode', 'Enter the email verification code', () => this.digits.enter(code, 'auto-submit'));
  }
}

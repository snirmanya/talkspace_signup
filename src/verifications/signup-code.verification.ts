import { SignupEmailText } from '../../const-data/emails/signup.email.js';
import { EmailVerificationPageText } from '../../const-data/pages/email-verification.page.js';
import { DataAssertions } from '../core/assertions/data-assertions.js';
import { UiAssertions } from '../core/assertions/ui-assertions.js';
import { DiagnosticError } from '../core/diagnostics.js';
import { SignupEmail } from '../emails/signup.email.js';
import { expect, softExpect } from '../fixtures/test.fixture.js';
import type { EmailMessage, MailboxCheckpoint } from '../integrations/gmail/email.model.js';
import type { EmailVerificationPage } from '../pages/email-verification.page.js';
import type { ProviderIntroductionPage } from '../pages/provider-introduction.page.js';
import { SignupEmailVerification } from './signup-email.verification.js';

type Delivery = {
  code: string;
  uid: number;
  uidValidity: bigint;
  messageId?: string;
};

export class SignupCodeVerification {
  constructor(
    private readonly verification: EmailVerificationPage,
    private readonly provider: ProviderIntroductionPage,
  ) {}

  async verifyPending(recipient: string, phase: 'signup' | 'after-cancel' = 'signup'): Promise<void> {
    await expect.poll(async () => {
      if (phase === 'after-cancel' && await this.verification.invalidEmail.isVisible()) {
        return EmailVerificationPageText.invalidEmail;
      }
      return await this.verification.showsRecipient(recipient) ? 'original address' : 'address missing';
    }, {
      message: phase === 'after-cancel'
        ? 'Cancel must restore the original email address on the verification screen'
        : 'The verification screen shows the original signup address',
      timeout: 30_000,
    }).toBe('original address');
    await UiAssertions.verifyVisible(this.verification.prompt, 'verification prompt', { soft: true });
    await UiAssertions.verifyHidden(this.provider.introduction, 'provider introduction');
    for (const [index, input] of this.verification.codeInputs.entries()) {
      await expect(input, `Code input ${index + 1} is visible`).toBeVisible();
      await expect(input, `Code input ${index + 1} accepts a digit`).toBeEditable();
    }
  }

  async verifyDelivery(message: EmailMessage, checkpoint: MailboxCheckpoint, previous?: Delivery): Promise<Delivery> {
    const email = new SignupEmail(message);
    const checks = new SignupEmailVerification(email);
    await checks.verifySender();
    await checks.verifyDelivery();
    await checks.verifySubject();
    await DataAssertions.verifyEquals(email.expirationMinutes, SignupEmailText.expirationMinutes,
      'stated signup code lifetime');
    await DataAssertions.verifyTrue(message.uid > checkpoint.lastUid, 'delivery after the inbox checkpoint');
    if (previous) {
      await DataAssertions.verifyTrue(
        checkpoint.uidValidity === previous.uidValidity && message.uid > previous.uid,
        'a newer delivery in the same inbox',
      );
      await DataAssertions.verifyTrue(
        Boolean(previous.messageId?.trim() && message.messageId?.trim()) && message.messageId !== previous.messageId,
        'distinct original and resent Message-IDs',
      );
    }
    return { code: email.verificationCode, uid: message.uid, uidValidity: checkpoint.uidValidity, messageId: message.messageId };
  }

  async verifyRejection(recipient: string, code: string): Promise<void> {
    const status = await this.verification.submitCodeAndWait(code);
    expect(status, 'The signup verification request completed with a rejection').toBe(401);
    await UiAssertions.verifyVisible(this.verification.codeError, 'code rejection message', { timeout: 15_000 });
    await this.verifyPending(recipient);
  }

  async submitCorrection(code: string): Promise<boolean> {
    await this.verification.clearRejectedCode();
    return this.submitValidCode(code);
  }

  async submitValidCode(code: string): Promise<boolean> {
    try {
      const status = await this.verification.submitCodeAndWait(code);
      softExpect(status, 'The signup verification request succeeded').toBe(200);
      return status === 200;
    } catch (error) {
      // Continue through the UI checks even if the verification POST failed.
      if (!(error instanceof DiagnosticError)) throw error;
      softExpect(false, error.message).toBe(true);
      return false;
    }
  }
}

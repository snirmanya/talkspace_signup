import { SignupEmailText } from '../../const-data/emails/signup.email.js';
import { IntakeWelcomePageText } from '../../const-data/pages/intake-welcome.page.js';
import { ProviderIntroductionPageText } from '../../const-data/pages/provider-introduction.page.js';
import { SignupPageText } from '../../const-data/pages/signup.page.js';
import { DataAssertions } from '../../src/core/assertions/data-assertions.js';
import { UiAssertions } from '../../src/core/assertions/ui-assertions.js';
import { createSignupData } from '../../src/data/signup-data.factory.js';
import { LeadEmail } from '../../src/emails/lead.email.js';
import { test, TestTags } from '../../src/fixtures/test.fixture.js';
import { EmailVerificationPage } from '../../src/pages/email-verification.page.js';
import { IntakeWelcomePage } from '../../src/pages/intake-welcome.page.js';
import { ProviderIntroductionPage } from '../../src/pages/provider-introduction.page.js';
import { LeadEmailVerification } from '../../src/verifications/lead-email.verification.js';
import { SignupCodeVerification } from '../../src/verifications/signup-code.verification.js';
import { SignupWorkflow } from '../../src/workflows/signup.workflow.js';

const leadEmailTimeoutMs = 6 * 60_000;
const intervalMs = 10_000;

/**
 * Lead Email After Signup
 *
 * 1. Register and retrieve the signup code.
 * 2. Verify the code and close the provider introduction.
 * 3. Confirm the first lead email arrived within six minutes after Start intake became available.
 * 4. Validate the lead email and both action links.
 */
test('signup_lead_email', { tag: TestTags.REGRESSION }, async ({ page, logger, mailbox }) => {
  test.setTimeout(leadEmailTimeoutMs + 210_000);
  const verification = new EmailVerificationPage(page, logger);
  const provider = new ProviderIntroductionPage(page, logger);
  const intake = new IntakeWelcomePage(page, logger);
  const checks = new SignupCodeVerification(verification, provider);
  const recipient = mailbox.generateAddress();

  const { checkpoint, code } = await test.step('Register and retrieve the signup code', async () => {
    const signup = await new SignupWorkflow(page, logger).prepareRegistration(createSignupData({ email: recipient }));
    await UiAssertions.verifyEnabled(signup.submitButton, `${SignupPageText.submitButton} button`);
    const checkpoint = await mailbox.createCheckpoint();
    await signup.submit();
    await checks.verifyPending(recipient);
    const message = await mailbox.waitForMessage({
      recipient, checkpoint, sender: SignupEmailText.senderAddress, subject: SignupEmailText.subject,
    });
    const { code } = await checks.verifyDelivery(message, checkpoint);
    return { checkpoint, code };
  });

  const completedAt = await test.step('Complete signup and confirm Start intake is available', async () => {
    await checks.verifyPending(recipient);
    await verification.enterCode(code);
    await UiAssertions.verifyVisible(provider.introduction, 'provider introduction', { timeout: 30_000 });
    await UiAssertions.verifyVisibleAndEnabled(provider.closeButton, ProviderIntroductionPageText.closeButton);
    await provider.closeIntroduction();
    await UiAssertions.verifyVisible(intake.heading, 'first-session heading', { timeout: 15_000 });
    await UiAssertions.verifyHidden(provider.introduction, 'provider introduction');
    await UiAssertions.verifyVisibleAndEnabled(intake.startIntakeButton, IntakeWelcomePageText.startIntakeButton);
    return Date.now();
  });

  await test.step('Verify the first lead delivery and validate its content', async () => {
    // Keep the pre-submit boundary so a late inbox refresh cannot hide an early delivery.
    const first = await mailbox.waitForMessage({
      recipient, checkpoint, subject: LeadEmail.expectedSubject, order: 'earliest',
    }, { timeoutMs: leadEmailTimeoutMs, intervalMs });
    const receivedAt = first.receivedAt.getTime();
    const delayMs = receivedAt - completedAt;
    test.info().annotations.push({
      type: 'Lead delivery',
      description: `${Math.round((receivedAt - checkpoint.createdAt.getTime()) / 1_000)}s from submission, `
        + `${Math.round(delayMs / 1_000)}s relative to signup completion`,
    });
    await DataAssertions.verifyTrue(first.recipients.some(address => address.toLowerCase() === recipient.toLowerCase()),
      'exact tagged lead recipient');
    // Gmail timestamps have second precision. A same-second delivery cannot prove the required order.
    await DataAssertions.verifyTrue(delayMs > 0 && delayMs <= leadEmailTimeoutMs,
      'first lead email arrived within six minutes after signup completion', { soft: true });
    await new LeadEmailVerification(new LeadEmail(first)).verifyAll();
  });
});

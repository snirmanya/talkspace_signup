import { SignupEmailText } from '../../const-data/emails/signup.email.js';
import { EmailVerificationPageText } from '../../const-data/pages/email-verification.page.js';
import { SignupPageText } from '../../const-data/pages/signup.page.js';
import { UiAssertions } from '../../src/core/assertions/ui-assertions.js';
import { createSignupData } from '../../src/data/signup-data.factory.js';
import { expect, test, TestTags } from '../../src/fixtures/test.fixture.js';
import { EmailVerificationPage } from '../../src/pages/email-verification.page.js';
import { ProviderIntroductionPage } from '../../src/pages/provider-introduction.page.js';
import { SignupCodeVerification } from '../../src/verifications/signup-code.verification.js';
import { SignupWorkflow } from '../../src/workflows/signup.workflow.js';

const expiryBufferMs = 5_000;
const expiryWaitMs = SignupEmailText.expirationMinutes * 60_000 + expiryBufferMs;

/**
 * Expired Verification Code
 *
 * 1. Register and retrieve the signup code.
 * 2. Wait for the code to expire.
 * 3. Verify rejection and confirm that Resend code is available.
 */
test('signup_expired_code', { tag: TestTags.REGRESSION }, async ({ page, logger, mailbox }) => {
  test.setTimeout(expiryWaitMs + 240_000);
  const verification = new EmailVerificationPage(page, logger);
  const checks = new SignupCodeVerification(verification, new ProviderIntroductionPage(page, logger));
  const recipient = mailbox.generateAddress();

  const code = await test.step('Register and validate the signup email', async () => {
    const signup = await new SignupWorkflow(page, logger).prepareRegistration(createSignupData({ email: recipient }));
    await UiAssertions.verifyEnabled(signup.submitButton, `${SignupPageText.submitButton} button`);
    const checkpoint = await mailbox.createCheckpoint();
    await signup.submit();
    await checks.verifyPending(recipient);
    const message = await mailbox.waitForMessage({ recipient, sender: SignupEmailText.senderAddress, checkpoint });
    return (await checks.verifyDelivery(message, checkpoint)).code;
  });

  await test.step('Wait for the stated lifetime to pass before using the code', async () => {
    await mailbox.disconnect();
    // Start the expiry wait after email validation and mailbox disconnection.
    const start = performance.now();
    await expect.poll(() => performance.now() - start, {
      intervals: [expiryWaitMs, 250], timeout: expiryWaitMs + 30_000,
      message: 'The full signup code lifetime and safety margin have elapsed',
    }).toBeGreaterThanOrEqual(expiryWaitMs);
  });

  await test.step('Verify the expired code is rejected and Resend code is available', async () => {
    await checks.verifyPending(recipient);
    await UiAssertions.verifyHidden(verification.codeError, 'initial code error');
    await checks.verifyRejection(recipient, code);
    await UiAssertions.verifyVisibleAndEnabled(verification.resendCodeButton, EmailVerificationPageText.resendCodeButton);
  });
});

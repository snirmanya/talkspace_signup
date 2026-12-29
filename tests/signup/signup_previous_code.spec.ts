import { SignupEmailText } from '../../const-data/emails/signup.email.js';
import { EmailVerificationPageText } from '../../const-data/pages/email-verification.page.js';
import { SignupPageText } from '../../const-data/pages/signup.page.js';
import { DataAssertions } from '../../src/core/assertions/data-assertions.js';
import { UiAssertions } from '../../src/core/assertions/ui-assertions.js';
import { createSignupData } from '../../src/data/signup-data.factory.js';
import { test, TestTags } from '../../src/fixtures/test.fixture.js';
import { EmailVerificationPage } from '../../src/pages/email-verification.page.js';
import { ProviderIntroductionPage } from '../../src/pages/provider-introduction.page.js';
import { verifyProviderTransition } from '../../src/verifications/provider-transition.verification.js';
import { SignupCodeVerification } from '../../src/verifications/signup-code.verification.js';
import { SignupWorkflow } from '../../src/workflows/signup.workflow.js';

/**
 * Previous Verification Code After Resend
 *
 * 1. Register and retrieve the original signup code.
 * 2. Request another code and confirm the two codes differ.
 * 3. Verify the original code is rejected before its scheduled expiry.
 * 4. Complete verification using the latest code.
 * 5. Diagnose a missing provider introduction with one guarded reload.
 */
test('signup_previous_code', { tag: TestTags.REGRESSION }, async ({ page, logger, mailbox, artifacts }) => {
  test.setTimeout(450_000);
  const verification = new EmailVerificationPage(page, logger);
  const provider = new ProviderIntroductionPage(page, logger);
  const checks = new SignupCodeVerification(verification, provider);
  const recipient = mailbox.generateAddress();
  const criteria = { recipient, sender: SignupEmailText.senderAddress };

  const { original, earliestExpiry } = await test.step('Register and retrieve the original verification code', async () => {
    const signup = await new SignupWorkflow(page, logger).prepareRegistration(createSignupData({ email: recipient }));
    await UiAssertions.verifyEnabled(signup.submitButton, `${SignupPageText.submitButton} button`);
    const checkpoint = await mailbox.createCheckpoint();
    const earliestExpiry = performance.now() + SignupEmailText.expirationMinutes * 60_000;
    await signup.submit();
    await checks.verifyPending(recipient);
    const message = await mailbox.waitForMessage({ ...criteria, checkpoint });
    return { original: await checks.verifyDelivery(message, checkpoint), earliestExpiry };
  });

  const resent = await test.step('Request a second delivery and confirm the code changed', async () => {
    await UiAssertions.verifyVisibleAndEnabled(verification.resendCodeButton, EmailVerificationPageText.resendCodeButton);
    const checkpoint = await mailbox.createCheckpoint();
    await verification.resendCode();
    await checks.verifyPending(recipient);
    const message = await mailbox.waitForMessage({ ...criteria, checkpoint });
    const latest = await checks.verifyDelivery(message, checkpoint, original);
    await DataAssertions.verifyTrue(latest.code !== original.code, 'distinct codes for testing invalidation');
    return latest;
  });

  await test.step('Verify resend invalidates the first code before its natural expiry', async () => {
    await UiAssertions.verifyHidden(verification.codeError, 'initial code error');
    await DataAssertions.verifyTrue(performance.now() < earliestExpiry, 'original code is within its stated lifetime');
    await checks.verifyRejection(recipient, original.code);
    await DataAssertions.verifyTrue(performance.now() < earliestExpiry, 'rejection occurred before expiry');
  });

  await test.step('Complete verification with the latest code', async () => {
    const accepted = await checks.submitCorrection(resent.code);
    await verifyProviderTransition({ page, verification, provider, logger, artifacts, method: 'code', accepted });
  });
});

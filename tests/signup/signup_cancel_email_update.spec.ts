import { SignupEmailText } from '../../const-data/emails/signup.email.js';
import { EmailVerificationPageText } from '../../const-data/pages/email-verification.page.js';
import { SignupPageText } from '../../const-data/pages/signup.page.js';
import { UpdateEmailPageText } from '../../const-data/pages/update-email.page.js';
import { UiAssertions } from '../../src/core/assertions/ui-assertions.js';
import { createSignupData } from '../../src/data/signup-data.factory.js';
import { expect, softExpect, test, TestTags } from '../../src/fixtures/test.fixture.js';
import { EmailVerificationPage } from '../../src/pages/email-verification.page.js';
import { ProviderIntroductionPage } from '../../src/pages/provider-introduction.page.js';
import { UpdateEmailPage } from '../../src/pages/update-email.page.js';
import { verifyProviderTransition } from '../../src/verifications/provider-transition.verification.js';
import { SignupCodeVerification } from '../../src/verifications/signup-code.verification.js';
import { SignupWorkflow } from '../../src/workflows/signup.workflow.js';

const cancelIssue = 'Known issue (XFAIL) - Cancel shows Invalid Email and hides the original address and all six code fields.';

/**
 * Cancel Email Update
 *
 * 1. Register and retrieve the original signup code.
 * 2. Enter a different address in both email fields and cancel.
 * 3. Verify the original recipient and six code fields are preserved.
 * 4. Complete verification with the original code.
 */
test('signup_cancel_email_update', {
  tag: TestTags.REGRESSION,
  annotation: { type: 'description', description: cancelIssue },
}, async ({ page, logger, mailbox }) => {
  test.setTimeout(240_000);
  const verification = new EmailVerificationPage(page, logger);
  const update = new UpdateEmailPage(page, logger);
  const provider = new ProviderIntroductionPage(page, logger);
  const checks = new SignupCodeVerification(verification, provider);
  const recipient = mailbox.generateAddress();
  const replacement = mailbox.generateAddress();
  expect(recipient !== replacement, 'The proposed email address differs from the original').toBe(true);

  const original = await test.step('Register and retrieve the original verification code', async () => {
    const signup = await new SignupWorkflow(page, logger).prepareRegistration(createSignupData({ email: recipient }));
    await UiAssertions.verifyEnabled(signup.submitButton, `${SignupPageText.submitButton} button`);
    const checkpoint = await mailbox.createCheckpoint();
    await signup.submit();
    await checks.verifyPending(recipient);
    const message = await mailbox.waitForMessage({ recipient, sender: SignupEmailText.senderAddress, checkpoint });
    return checks.verifyDelivery(message, checkpoint);
  });

  await test.step('Prepare a valid change without saving it', async () => {
    await UiAssertions.verifyVisibleAndEnabled(verification.updateEmailButton, EmailVerificationPageText.updateEmailButton);
    await verification.openUpdateEmail();
    await UiAssertions.verifyVisible(update.heading, 'email update heading', { soft: true });
    await update.enterEmail(replacement);
    for (const input of [update.emailInput, update.confirmationInput]) {
      await expect.poll(async () => await input.inputValue() === replacement,
        'The field contains the proposed email address').toBe(true);
    }
    await UiAssertions.verifyVisibleAndEnabled(update.cancelButton, UpdateEmailPageText.cancelButton);
    await softExpect(update.cancelButton).toHaveText(UpdateEmailPageText.cancelButton);
  });

  await update.cancel();
  await test.step('Verify cancellation restores the original verification screen', async () => {
    await UiAssertions.verifyHidden(update.emailInput, 'email change form');
    try {
      await checks.verifyPending(recipient, 'after-cancel');
    } catch (error) {
      // Only the known screen after the restoration timeout qualifies for XFAIL.
      // Keep earlier soft failures and unrelated errors unexpected.
      if (!(error instanceof Error && 'matcherResult' in error) || test.info().errors.length || page.isClosed()) {
        throw error;
      }
      const [invalidEmail, originalShown, replacementShown, ...visibleInputs] = await Promise.all([
        verification.invalidEmail.isVisible(),
        verification.showsRecipient(recipient),
        verification.showsRecipient(replacement),
        ...verification.codeInputs.map(input => input.isVisible()),
      ]);
      test.fail(invalidEmail && !originalShown && !replacementShown && !visibleInputs.some(Boolean), cancelIssue);
      throw error;
    }
    await softExpect.poll(() => verification.showsRecipient(replacement),
      'The unsaved email address is no longer displayed').toBe(false);
  });

  await test.step('Complete verification with the original code without resending', async () => {
    await verification.enterCode(original.code);
    await verifyProviderTransition({ page, verification, provider, logger, method: 'cancel' });
  });

  // A complete recovery is an unexpected pass (XPASS) until the issue is retired.
  test.fail(test.info().errors.length === 0, cancelIssue);
});

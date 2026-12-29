import { AddressChangeEmailText } from '../../const-data/emails/address-change.email.js';
import { EmailVerificationPageText } from '../../const-data/pages/email-verification.page.js';
import { SignupPageText } from '../../const-data/pages/signup.page.js';
import { UpdateEmailPageText } from '../../const-data/pages/update-email.page.js';
import { UiAssertions } from '../../src/core/assertions/ui-assertions.js';
import { createSignupData } from '../../src/data/signup-data.factory.js';
import { AddressChangeEmail } from '../../src/emails/address-change.email.js';
import { expect, softExpect, test, TestTags } from '../../src/fixtures/test.fixture.js';
import { EmailVerificationPage } from '../../src/pages/email-verification.page.js';
import { ProviderIntroductionPage } from '../../src/pages/provider-introduction.page.js';
import { UpdateEmailPage } from '../../src/pages/update-email.page.js';
import { AddressChangeEmailVerification } from '../../src/verifications/address-change-email.verification.js';
import { verifyProviderTransition } from '../../src/verifications/provider-transition.verification.js';
import { SignupWorkflow } from '../../src/workflows/signup.workflow.js';

test.use({ primarySession: 'signup' });

/**
 * Update Email During Verification
 *
 * 1. Register with a unique email address.
 * 2. Open the email update form.
 * 3. Confirm a different email address.
 * 4. Verify the updated recipient.
 * 5. Validate the email sent to the new address.
 * 6. Follow its link in a clean session and verify signup completes.
 * 7. Diagnose a missing introduction after confirmation without reopening the link.
 */
test('signup_update_email', { tag: TestTags.REGRESSION }, async ({ page, logger, mailbox, newSession, artifacts }) => {
  test.setTimeout(330_000);
  const original = mailbox.generateAddress();
  const updated = mailbox.generateAddress();
  expect(original !== updated, 'The two signup addresses are distinct').toBe(true);
  const verification = new EmailVerificationPage(page, logger);

  await test.step('Register and verify the original recipient', async () => {
    const details = createSignupData({ email: original });
    const signup = await new SignupWorkflow(page, logger).prepareRegistration(details);
    await UiAssertions.verifyEnabled(signup.submitButton, `${SignupPageText.submitButton} button`);
    await mailbox.createCheckpoint();
    await signup.submit();
    await expect.poll(() => verification.showsRecipient(original), {
      message: 'The verification screen shows the original address', timeout: 30_000,
    }).toBe(true);
    await UiAssertions.verifyVisibleAndEnabled(verification.updateEmailButton,
      `${EmailVerificationPageText.updateEmailButton} button`);
  });

  await verification.openUpdateEmail();
  const update = new UpdateEmailPage(page, logger);
  const checkpoint = await test.step('Replace the address and confirm the change', async () => {
    await UiAssertions.verifyVisible(update.heading, 'email update heading', { soft: true });
    await expect(update.emailInput, 'The email address can be edited').toBeEditable();
    await expect(update.confirmationInput, 'The email confirmation can be edited').toBeEditable();
    await update.enterEmail(updated);
    for (const input of [update.emailInput, update.confirmationInput]) {
      await expect.poll(async () => await input.inputValue() === updated,
        'The form contains the new address').toBe(true);
    }
    await UiAssertions.verifyVisibleAndEnabled(update.confirmButton, 'email update confirmation button');
    await softExpect(update.confirmButton).toHaveText(UpdateEmailPageText.confirmButton);
    const boundary = await mailbox.createCheckpoint();
    await update.confirm();
    return boundary;
  });

  await test.step('Verify the new address replaces the original on the verification screen', async () => {
    await expect.poll(() => verification.showsRecipient(updated), {
      message: 'The verification screen shows the updated address', timeout: 30_000,
    }).toBe(true);
    await softExpect.poll(() => verification.showsRecipient(original),
      'The original address is no longer displayed').toBe(false);
    await UiAssertions.verifyElementsVisible([
      { locator: verification.prompt, description: 'verification prompt' },
      { locator: verification.linkNotice, description: 'verification link notice' },
      { locator: verification.resendEmailButton, description: EmailVerificationPageText.resendEmailButton },
    ], { soft: true });
    for (const input of verification.codeInputs) {
      await softExpect(input, 'Signup code field is hidden').toBeHidden();
    }
  });

  const link = await test.step('Validate the verification email delivered to the updated address', async () => {
    const message = await mailbox.waitForMessage({
      recipient: updated, sender: AddressChangeEmailText.senderAddress, checkpoint,
    });
    const notification = new AddressChangeEmail(message);
    await new AddressChangeEmailVerification(notification).verifyAll();
    return notification.verificationLink;
  });

  await test.step('Verify the updated address completes signup in a clean session', async () => {
    const session = await newSession('verification');
    const confirmation = new EmailVerificationPage(session.page, logger);
    const provider = new ProviderIntroductionPage(session.page, logger);
    await confirmation.openVerificationLink(link);
    const errorsBefore = test.info().errors.length;
    await UiAssertions.verifyVisible(confirmation.verified, 'email verification confirmation', {
      soft: true, timeout: 15_000,
    });
    await verifyProviderTransition({
      page: session.page, verification: confirmation, provider, logger, artifacts,
      method: 'link', accepted: test.info().errors.length === errorsBefore,
    });
  });
});

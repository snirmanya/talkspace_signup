import { SignupEmailText } from '../../const-data/emails/signup.email.js';
import { EmailVerificationPageText } from '../../const-data/pages/email-verification.page.js';
import { SignupPageText } from '../../const-data/pages/signup.page.js';
import { DataAssertions } from '../../src/core/assertions/data-assertions.js';
import { UiAssertions } from '../../src/core/assertions/ui-assertions.js';
import { createSignupData } from '../../src/data/signup-data.factory.js';
import { SignupEmail } from '../../src/emails/signup.email.js';
import { expect, test, TestTags } from '../../src/fixtures/test.fixture.js';
import { EmailVerificationPage } from '../../src/pages/email-verification.page.js';
import { ProviderIntroductionPage } from '../../src/pages/provider-introduction.page.js';
import { SignupCodeVerification } from '../../src/verifications/signup-code.verification.js';
import { SignupEmailVerification } from '../../src/verifications/signup-email.verification.js';
import { SignupWorkflow } from '../../src/workflows/signup.workflow.js';

/**
 * Resend Verification Code
 *
 * 1. Register a new user.
 * 2. Retrieve and validate the initial verification email.
 * 3. Request another verification code.
 * 4. Verify the email verification screen remains available.
 * 5. Validate the newly delivered email.
 * 6. Enter the code from the second email.
 * 7. Verify the provider introduction appears.
 */
test('signup_resend_code', { tag: TestTags.REGRESSION }, async ({ page, logger, mailbox }) => {
  test.setTimeout(360_000);
  const verification = new EmailVerificationPage(page, logger);
  const provider = new ProviderIntroductionPage(page, logger);
  const recipient = mailbox.generateAddress();
  const criteria = { recipient, sender: SignupEmailText.senderAddress };

  const initialCheckpoint = await test.step('Register with a unique email address', async () => {
    const details = createSignupData({ email: recipient });
    const signup = await new SignupWorkflow(page, logger).prepareRegistration(details);
    await UiAssertions.verifyEnabled(signup.submitButton, `${SignupPageText.submitButton} button`);
    const checkpoint = await mailbox.createCheckpoint();
    await signup.submit();
    return checkpoint;
  });

  const initial = await test.step('Retrieve and validate the initial verification email', async () => {
    await expect.poll(() => verification.showsRecipient(recipient), {
      message: 'The verification screen shows the signup address', timeout: 30_000,
    }).toBe(true);
    const message = await mailbox.waitForMessage({ ...criteria, checkpoint: initialCheckpoint });
    await DataAssertions.verifyTrue(Boolean(message.messageId?.trim()), 'initial email has a Message-ID');
    await new SignupEmailVerification(new SignupEmail(message)).verifyAll();
    return { uid: message.uid, messageId: message.messageId };
  });

  await UiAssertions.verifyVisibleAndEnabled(verification.resendCodeButton,
    `${EmailVerificationPageText.resendCodeButton} button`);
  const resendCheckpoint = await mailbox.createCheckpoint();
  await verification.resendCode();

  await test.step('Verify the same recipient and six code fields remain available', async () => {
    await expect.poll(() => verification.showsRecipient(recipient), {
      message: 'The recipient is unchanged after resend',
    }).toBe(true);
    await UiAssertions.verifyVisible(verification.prompt, 'verification prompt', { soft: true });
    await UiAssertions.verifyElementsVisible(verification.codeInputs.map((locator, index) => ({
      locator, description: `code input ${index + 1}`,
    })));
  });

  const resent = await test.step('Verify a separate email arrived after the resend request', async () => {
    const message = await mailbox.waitForMessage({ ...criteria, checkpoint: resendCheckpoint });
    // Identify a new delivery independently of whether the code changed.
    await DataAssertions.verifyTrue(message.uid > resendCheckpoint.lastUid && message.uid > initial.uid,
      'resent email has a fresh inbox UID');
    await DataAssertions.verifyTrue(Boolean(message.messageId?.trim()) && message.messageId !== initial.messageId,
      'resent email has a distinct Message-ID');
    const email = new SignupEmail(message);
    await new SignupEmailVerification(email).verifyAll();
    return email;
  });

  await new SignupCodeVerification(verification, provider).submitValidCode(resent.verificationCode);
  await test.step('Verify email verification opens the provider introduction', async () => {
    await UiAssertions.verifyVisible(provider.introduction, 'provider introduction', { soft: true, timeout: 30_000 });
    await UiAssertions.verifyHidden(verification.prompt, 'verification prompt', { soft: true });
  });
});

import { LoginEmailText } from '../../const-data/emails/login.email.js';
import { SignupEmailText } from '../../const-data/emails/signup.email.js';
import { IntakeWelcomePageText } from '../../const-data/pages/intake-welcome.page.js';
import { ProviderIntroductionPageText } from '../../const-data/pages/provider-introduction.page.js';
import { SignupPageText } from '../../const-data/pages/signup.page.js';
import { UiAssertions } from '../../src/core/assertions/ui-assertions.js';
import { createSignupData } from '../../src/data/signup-data.factory.js';
import { LoginEmail } from '../../src/emails/login.email.js';
import { expect, test, TestTags } from '../../src/fixtures/test.fixture.js';
import { EmailVerificationPage } from '../../src/pages/email-verification.page.js';
import { IntakeWelcomePage } from '../../src/pages/intake-welcome.page.js';
import { LoginPage } from '../../src/pages/login.page.js';
import { ProviderIntroductionPage } from '../../src/pages/provider-introduction.page.js';
import { LoginEmailVerification } from '../../src/verifications/login-email.verification.js';
import { SignupCodeVerification } from '../../src/verifications/signup-code.verification.js';
import { SignupWorkflow } from '../../src/workflows/signup.workflow.js';

test.use({ primarySession: 'signup' });

function incorrectCode(code: string): string {
  return code.slice(0, -1) + (code.endsWith('0') ? '1' : '0');
}

/**
 * Invalid Signup and Login Code Recovery
 *
 * 1. Register a new user and retrieve the signup code.
 * 2. Enter an incorrect six-digit code.
 * 3. Verify the error and confirm the user can try again.
 * 4. Enter the original code without requesting a resend.
 * 5. Close the provider introduction and sign in from a clean session.
 * 6. Verify an incorrect login code is rejected.
 * 7. Confirm the original login code resumes onboarding without a resend.
 */
test('signup_invalid_code', { tag: TestTags.REGRESSION }, async ({ page, logger, mailbox, newSession }) => {
  test.setTimeout(420_000);
  const verification = new EmailVerificationPage(page, logger);
  const provider = new ProviderIntroductionPage(page, logger);
  const checks = new SignupCodeVerification(verification, provider);
  const recipient = mailbox.generateAddress();
  const details = createSignupData({ email: recipient });

  const checkpoint = await test.step('Register with a unique email address', async () => {
    const signup = await new SignupWorkflow(page, logger).prepareRegistration(details);
    await UiAssertions.verifyEnabled(signup.submitButton, `${SignupPageText.submitButton} button`);
    const boundary = await mailbox.createCheckpoint();
    await signup.submit();
    return boundary;
  });

  const code = await test.step('Retrieve the signup code for the displayed recipient', async () => {
    await checks.verifyPending(recipient);
    const message = await mailbox.waitForMessage({ recipient, sender: SignupEmailText.senderAddress, checkpoint });
    return (await checks.verifyDelivery(message, checkpoint)).code;
  });

  await test.step('Verify an incorrect code is rejected without advancing', async () => {
    await UiAssertions.verifyHidden(verification.codeError, 'initial code error');
    await checks.verifyRejection(recipient, incorrectCode(code));
  });

  await test.step('Complete verification with the original emailed code', async () => {
    await checks.submitCorrection(code);
    await UiAssertions.verifyVisible(provider.introduction, 'provider introduction', { timeout: 30_000 });
    await UiAssertions.verifyHidden(verification.codeError, 'incorrect code error', { soft: true });
    await UiAssertions.verifyHidden(verification.prompt, 'verification prompt', { soft: true });
    await UiAssertions.verifyVisibleAndEnabled(provider.closeButton, ProviderIntroductionPageText.closeButton);
    await provider.closeIntroduction();
    await UiAssertions.verifyVisible(new IntakeWelcomePage(page, logger).startIntakeButton,
      IntakeWelcomePageText.startIntakeButton, { timeout: 15_000 });
  });

  const session = await test.step('Start a clean login session', () => newSession('login'));
  const login = new LoginPage(session.page, logger);
  const intake = new IntakeWelcomePage(session.page, logger);
  const loginCode = await test.step('Sign in and retrieve the new login code', async () => {
    await login.navigate();
    await login.enterCredentials(recipient, details.password);
    const boundary = await mailbox.createCheckpoint();
    await login.submit();
    await UiAssertions.verifyVisible(login.challenge, 'sign-in verification prompt', { timeout: 30_000 });
    await expect(login.codeInputs).toHaveCount(6);
    const message = await mailbox.waitForMessage({
      recipient, checkpoint: boundary, sender: LoginEmailText.senderAddress, subject: LoginEmailText.subject,
    });
    const email = new LoginEmail(message);
    await new LoginEmailVerification(email).verifyAll();
    return email.verificationCode;
  });

  await test.step('Verify an incorrect login code keeps the challenge open', async () => {
    await UiAssertions.verifyHidden(login.codeError, 'initial sign-in code error');
    await login.verifyCode(incorrectCode(loginCode));
    await UiAssertions.verifyVisible(login.codeError, 'incorrect sign-in code error', { timeout: 15_000 });
    await UiAssertions.verifyVisible(login.challenge, 'sign-in verification prompt');
    await UiAssertions.verifyHidden(intake.startIntakeButton, 'authenticated intake screen');
    await expect(login.codeInputs).toHaveCount(6);
    for (const input of await login.codeInputs.all()) {
      await expect(input, 'The sign-in code field accepts corrections').toBeEditable();
    }
  });

  await test.step('Recover with the original login code without resending', async () => {
    await login.clearRejectedCode();
    await login.verifyCode(loginCode);
    await UiAssertions.verifyVisible(intake.heading, 'first-session heading', { timeout: 30_000 });
    await UiAssertions.verifyVisibleAndEnabled(intake.startIntakeButton, IntakeWelcomePageText.startIntakeButton);
    await UiAssertions.verifyHidden(login.challenge, 'sign-in verification prompt', { soft: true });
    await UiAssertions.verifyHidden(login.codeError, 'incorrect sign-in code error', { soft: true });
  });
});

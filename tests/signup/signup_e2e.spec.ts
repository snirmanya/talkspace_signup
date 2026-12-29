import { EmailVerificationPageText } from '../../const-data/pages/email-verification.page.js';
import { IntakeWelcomePageText } from '../../const-data/pages/intake-welcome.page.js';
import { LoginPageText } from '../../const-data/pages/login.page.js';
import { ProviderIntroductionPageText } from '../../const-data/pages/provider-introduction.page.js';
import { SignupPageText } from '../../const-data/pages/signup.page.js';
import { UiAssertions } from '../../src/core/assertions/ui-assertions.js';
import { createSignupData } from '../../src/data/signup-data.factory.js';
import { LoginEmailVerification } from '../../src/verifications/login-email.verification.js';
import { LoginEmail } from '../../src/emails/login.email.js';
import { SignupEmail } from '../../src/emails/signup.email.js';
import { EmailVerificationPage } from '../../src/pages/email-verification.page.js';
import { LoginPage } from '../../src/pages/login.page.js';
import { IntakeWelcomePage } from '../../src/pages/intake-welcome.page.js';
import { ProviderIntroductionPage } from '../../src/pages/provider-introduction.page.js';
import { SignupEmailVerification } from '../../src/verifications/signup-email.verification.js';
import { SignupWorkflow } from '../../src/workflows/signup.workflow.js';
import { expect, test, TestTags } from '../../src/fixtures/test.fixture.js';

test.use({ primarySession: 'signup' });

/**
 * Signup and Login E2E
 *
 * 1. Register a new user.
 * 2. Verify the email verification screen.
 * 3. Validate the signup email.
 * 4. Verify the signup OTP.
 * 5. Verify the provider introduction.
 * 6. Verify the intake welcome screen.
 * 7. Start a new browser session.
 * 8. Sign in with registered credentials.
 * 9. Verify the login OTP screen and validate the email.
 * 10. Verify the login OTP.
 * 11. Verify successful authentication.
 */

test('signup_e2e', {
  tag: [TestTags.SANITY, TestTags.REGRESSION],
}, async ({ page, logger, mailbox, newSession }) => {
  test.setTimeout(360_000);
  const verification = new EmailVerificationPage(page, logger);
  const provider = new ProviderIntroductionPage(page, logger);
  const intake = new IntakeWelcomePage(page, logger);

  // 1. Register a new user.
  const details = createSignupData({ email: mailbox.generateAddress() });
  const recipient = details.email;
  const checkpoint = await test.step('Register a new user with a unique email address', async () => {
    const signup = await new SignupWorkflow(page, logger).prepareRegistration(details);

    await UiAssertions.verifyEnabled(signup.submitButton, `${SignupPageText.submitButton} button`);

    // Capture the time and UID boundary immediately before the action that sends the code.
    const checkpoint = await test.step('Record the inbox boundary to exclude earlier emails', () =>
      mailbox.createCheckpoint());
    await signup.submit();
    return checkpoint;
  });

  // 2. Verify the email verification screen.
  await test.step('Check the email verification screen', async () => {
    // Match the displayed recipient to the exact alias submitted in the form.
    await UiAssertions.verifyVisible(verification.prompt, 'verification prompt', { soft: true, timeout: 15_000 });
    await test.step('Verify the displayed recipient matches the signup address', async () => {
      await expect.poll(() => verification.showsRecipient(recipient)).toBe(true);
    });

    // Each digit needs its own visible input.
    await UiAssertions.verifyElementsVisible(verification.codeInputs.map((locator, index) => ({
      locator, description: `code input ${index + 1}`,
    })));

    // Check recovery options without resending the code or leaving the page.
    await UiAssertions.verifyElementsVisible([
      { locator: verification.resendCodeButton, description: `${EmailVerificationPageText.resendCodeButton} button` },
      { locator: verification.updateEmailButton, description: `${EmailVerificationPageText.updateEmailButton} button` },
      { locator: verification.contactSupportLink, description: `${EmailVerificationPageText.contactSupportLink} link` },
    ], { soft: true });
  });

  // 3. Validate the signup email.
  const email = await test.step('Retrieve and validate the signup email', async () => {
    // Combine the alias and checkpoint to exclude unrelated or older messages.
    const message = await test.step('Wait for a new email addressed to this user', () =>
      mailbox.waitForMessage({ recipient, checkpoint }));
    const signupEmail = new SignupEmail(message);
    await new SignupEmailVerification(signupEmail).verifyAll();
    return signupEmail;
  });

  // 4. Verify the signup OTP.
  await test.step('Verify the delivered code opens the provider introduction', async () => {
    // The final digit submits the signup code automatically.
    await verification.enterCode(email.verificationCode);

    // 5. Verify the provider introduction.
    await UiAssertions.verifyVisible(provider.introduction, 'provider introduction', {
      soft: true, timeout: 30_000,
    });

    // The user must be able to dismiss the introduction to continue.
    await UiAssertions.verifyVisibleAndEnabled(provider.closeButton, `${ProviderIntroductionPageText.closeButton} button`);
  });

  // 6. Verify the intake welcome screen.
  await test.step('Verify closing the introduction opens the intake welcome screen', async () => {
    await provider.closeIntroduction();

    // Check both screens to confirm the transition has finished.
    await UiAssertions.verifyVisible(intake.heading, 'first-session heading', { soft: true, timeout: 15_000 });
    await UiAssertions.verifyHidden(provider.introduction, 'provider introduction');

    // Verify the user can begin the questionnaire without starting it.
    await UiAssertions.verifyVisibleAndEnabled(intake.startIntakeButton, `${IntakeWelcomePageText.startIntakeButton} button`);
  });

  // 7. Start a new browser session.
  const session = await test.step('Start an isolated login session', () => newSession('login'));

  // 8. Sign in with registered credentials.
  const login = new LoginPage(session.page, logger);
  await login.navigate();
  await UiAssertions.verifyElementsVisible([
    { locator: login.emailInput, description: 'login email field' },
    { locator: login.passwordInput, description: 'login password field' },
    { locator: login.signInButton, description: `${LoginPageText.signInButton} button` },
  ], { timeout: 15_000 });
  await login.enterCredentials(recipient, details.password);
  const loginCheckpoint = await test.step('Record the inbox boundary for login', () => mailbox.createCheckpoint());
  await login.submit();

  // 9. Verify the login OTP screen and validate the email.
  await test.step('Verify the login OTP screen, validate the email and submit the code', async () => {
    await UiAssertions.verifyVisible(login.challenge, 'sign-in verification prompt', { timeout: 30_000 });
    await expect(login.codeInputs).toHaveCount(6);
    const message = await mailbox.waitForMessage({ recipient, checkpoint: loginCheckpoint });
    const loginEmail = new LoginEmail(message);
    await new LoginEmailVerification(loginEmail).verifyAll();

    // 10. Verify the login OTP.
    await login.verifyCode(loginEmail.verificationCode);
  });

  // 11. Verify successful authentication.
  await test.step('Verify sign-in resumes onboarding', async () => {
    const resumed = new IntakeWelcomePage(session.page, logger);
    await UiAssertions.verifyVisible(resumed.heading, 'first-session heading', { timeout: 30_000 });
    await UiAssertions.verifyVisibleAndEnabled(resumed.startIntakeButton, `${IntakeWelcomePageText.startIntakeButton} button`);
    await UiAssertions.verifyHidden(login.passwordInput, 'login password field');
  });
});

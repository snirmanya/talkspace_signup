import type { Page } from '@playwright/test';
import { CommonEmailText } from '../../const-data/emails/common.email.js';
import { SignupEmailText } from '../../const-data/emails/signup.email.js';
import { EmailVerificationPageText } from '../../const-data/pages/email-verification.page.js';
import { LoginPageText } from '../../const-data/pages/login.page.js';
import { SignupPageText } from '../../const-data/pages/signup.page.js';
import { UiAssertions } from '../../src/core/assertions/ui-assertions.js';
import { createSignupData } from '../../src/data/signup-data.factory.js';
import { ExistingAccountEmail } from '../../src/emails/existing-account.email.js';
import { expect, softExpect, test, TestTags } from '../../src/fixtures/test.fixture.js';
import { EmailVerificationPage } from '../../src/pages/email-verification.page.js';
import { LoginPage } from '../../src/pages/login.page.js';
import { ProviderIntroductionPage } from '../../src/pages/provider-introduction.page.js';
import { ExistingAccountEmailVerification } from '../../src/verifications/existing-account-email.verification.js';
import { SignupCodeVerification } from '../../src/verifications/signup-code.verification.js';
import { SignupWorkflow } from '../../src/workflows/signup.workflow.js';

test.use({ primarySession: 'signup' });

/**
 * Existing Email Registration
 *
 * The base inbox address does not need a Talkspace account.
 *
 * 1. Register and verify a new user with a unique tagged email address.
 * 2. Attempt registration again with that same tagged address in a clean session.
 * 3. Verify the link notice and absence of code inputs.
 * 4. Validate the existing account notification.
 * 5. Follow Sign in and verify the login page.
 */
test('signup_existing_email', { tag: TestTags.REGRESSION }, async ({ page, logger, mailbox, newSession }) => {
  test.setTimeout(420_000);
  const recipient = mailbox.generateAddress();

  async function submitRegistration(target: Page) {
    const details = createSignupData({ email: recipient });
    const signup = await new SignupWorkflow(target, logger).prepareRegistration(details);
    await UiAssertions.verifyEnabled(signup.submitButton, `${SignupPageText.submitButton} button`);
    const boundary = await mailbox.createCheckpoint();
    await signup.submit();
    return boundary;
  }

  await test.step('Register and verify a new user', async () => {
    const signupVerification = new EmailVerificationPage(page, logger);
    const introduction = new ProviderIntroductionPage(page, logger);
    const checks = new SignupCodeVerification(signupVerification, introduction);
    const checkpoint = await submitRegistration(page);
    await checks.verifyPending(recipient);
    const message = await mailbox.waitForMessage({ recipient, checkpoint, sender: SignupEmailText.senderAddress });
    const delivery = await checks.verifyDelivery(message, checkpoint);
    await signupVerification.enterCode(delivery.code);
    await UiAssertions.verifyVisible(introduction.introduction, 'provider introduction', { timeout: 30_000 });
  });

  const session = await test.step('Start a clean registration session', () => newSession('duplicate'));
  const verification = new EmailVerificationPage(session.page, logger);
  const provider = new ProviderIntroductionPage(session.page, logger);
  const login = new LoginPage(session.page, logger);
  const checkpoint = await test.step('Submit registration with the same email address',
    () => submitRegistration(session.page));

  await test.step('Verify the link notice and recovery options without signup code fields', async () => {
    await expect.poll(() => verification.showsRecipient(recipient), {
      message: 'The verification screen displays the registered address', timeout: 30_000,
    }).toBe(true);
    await UiAssertions.verifyElementsVisible([
      { locator: verification.prompt, description: 'verification prompt' },
      { locator: verification.linkNotice, description: 'verification link notice' },
      { locator: verification.resendEmailButton, description: EmailVerificationPageText.resendEmailButton },
      { locator: verification.linkSupport, description: EmailVerificationPageText.contactSupportLink },
    ], { soft: true });
    for (const input of verification.codeInputs) {
      await softExpect(input, 'Signup code field is hidden').toBeHidden();
    }
    await UiAssertions.verifyHidden(provider.introduction, 'provider introduction', { soft: true });
  });

  const email = await test.step('Validate the existing account notification email', async () => {
    const message = await mailbox.waitForMessage({ recipient, checkpoint, sender: CommonEmailText.senderAddress });
    const notification = new ExistingAccountEmail(message);
    await new ExistingAccountEmailVerification(notification, recipient).verifyAll();
    return notification;
  });

  await login.openSignInLink(email.signInLink);
  await test.step('Verify the login page without signing in', async () => {
    await UiAssertions.verifyVisible(login.passwordInput, 'login password field', { soft: true, timeout: 15_000 });
    await UiAssertions.verifyElementsVisible([
      { locator: login.heading, description: LoginPageText.heading },
      { locator: login.emailInput, description: 'login email field' },
      { locator: login.signInButton, description: LoginPageText.signInButton },
    ], { soft: true });
    await UiAssertions.verifyHidden(provider.introduction, 'provider introduction', { soft: true });
  });
});

import { SignupPageText } from '../../const-data/pages/signup.page.js';
import { signupValidationData } from '../../src/data/signup-validation.js';
import { expect, softExpect, test, TestTags } from '../../src/fixtures/test.fixture.js';
import { SignupPage } from '../../src/pages/signup.page.js';
import { SignupFormVerification } from '../../src/verifications/signup-form.verification.js';

const { errors, strength } = SignupPageText;

const { mixed, emailFormats, invalidEmail, invalidNickname, email, nickname } = signupValidationData;
const boundaries = mixed.repeat(5);
const compositions = [
  ['lowercase letters', mixed.toUpperCase()],
  ['uppercase letters', mixed.toLowerCase()],
  ['digits', mixed.replace(/[0-9]/g, 'W')],
  ['symbols', mixed.replace(/[^a-zA-Z0-9]/g, 'b')],
] as const;

/**
 * Registration Validation and Error Recovery
 *
 * 1. Submit only the empty form and verify required errors and focus.
 * 2. Verify how Country controls the State field and its error.
 * 3. Alternate six valid and six invalid email formats and check the field feedback.
 * 4. Verify browser detection of malformed email and the nickname format error.
 * 5. Verify password length, composition and strength.
 * 6. Correct the email and nickname independently.
 * 7. Verify the selected state persists across country changes.
 * 8. Confirm all errors clear and valid values persist without submitting again.
 */
test('signup_validation', { tag: TestTags.REGRESSION }, async ({ page, logger }) => {
  const signup = new SignupPage(page, logger);
  const form = new SignupFormVerification(signup);
  const required = { email: errors.email, password: errors.password, nickname: errors.nickname, state: errors.state };

  async function switchToUKAndBack(): Promise<void> {
    await signup.selectCountry('GB');
    await form.verifyCountry('GB');
    await signup.selectCountry('US');
    await form.verifyCountry('US');
  }

  await signup.navigate();

  await test.step('Verify the US form is empty before submission', async () => {
    // A different country changes the fields. Only an empty form may be submitted.
    await form.verifyCountry('US');
    await form.verifyErrors({});
    for (const input of [signup.emailInput, signup.passwordInput, signup.nicknameInput, signup.stateInput]) {
      await expect(input).toBeEmpty();
    }
    await expect(signup.selectedState).toHaveCount(0);
  });
  await signup.submit();

  await test.step('Verify required messages and focus after empty submission', async () => {
    await expect(signup.emailInput, 'The registration form remains visible').toBeVisible();
    await expect(signup.emailInput, 'The form still accepts corrections').toBeEditable();
    await softExpect(signup.heading, 'Registration heading remains visible').toBeVisible();
    await softExpect(signup.emailInput, 'Focus moves to the first invalid field').toBeFocused();
    await form.verifyErrors(required);
  });

  await test.step('Verify the State error disappears in the UK and returns in the US', async () => {
    await switchToUKAndBack();
    await form.verifyErrors(required);
  });

  await test.step('Verify email formats and domain validation', async () => {
    // The browser accepts a domain without an extension, but the form shows an error.
    for (const [description, value, valid] of emailFormats) {
      await test.step(`Verify the email field ${valid ? 'accepts' : 'rejects'} ${description}`, async () => {
        await signup.enterEmail(value);
        await form.verifyEmail(value, valid);
      });
    }
  });

  await test.step('Verify malformed email and nickname feedback', async () => {
    await signup.enterEmail(invalidEmail);
    // The app shows the same message for missing and malformed addresses.
    await softExpect.poll(() => signup.emailHasTypeMismatch(), 'Malformed email is detected').toBe(true);
    await signup.enterNickname(invalidNickname);
    await form.verifyErrors({ ...required, nickname: errors.nicknameFormat });
  });

  await test.step('Verify the minimum and maximum password lengths', async () => {
    // At eight characters the length error clears, but this sample is still too weak.
    for (const [length, rating, error] of [
      [7, strength.moderate, errors.passwordMin],
      [8, strength.moderate, errors.passwordWeak],
      [9, strength.strong, undefined],
      [80, strength.veryStrong, undefined],
      [81, strength.veryStrong, errors.passwordMax],
    ] as const) {
      await test.step(`Check a ${length}-character password`, async () => {
        const value = boundaries.slice(0, length);
        await signup.enterPassword(value);
        await form.verifyPassword(value, rating, error);
      });
    }
  });

  await test.step('Verify strong passwords can omit each character class individually', async () => {
    for (const [omitted, value] of compositions) {
      await test.step(`Check a password without ${omitted}`, async () => {
        await signup.enterPassword(value);
        await form.verifyPassword(value, strength.veryStrong);
      });
    }
  });

  await test.step('Verify a weak password is rejected and a strong one clears only its own error', async () => {
    const weak = 'a'.repeat(mixed.length);
    await signup.enterPassword(weak);
    await form.verifyPassword(weak, strength.weak, errors.passwordWeak);
    await signup.enterPassword(mixed);
    await form.verifyPassword(mixed, strength.veryStrong);
    await form.verifyErrors({ email: errors.email, nickname: errors.nicknameFormat, state: errors.state });
  });

  await test.step('Correct the email and nickname independently', async () => {
    await signup.enterEmail(email);
    await softExpect.poll(() => signup.emailHasTypeMismatch(), 'Corrected email has valid syntax').toBe(false);
    await form.verifyErrors({ nickname: errors.nicknameFormat, state: errors.state });
    await signup.enterNickname(nickname);
    await form.verifyErrors({ state: errors.state });
  });

  await test.step('Select a state and verify its required error clears', async () => {
    await signup.selectState('CA');
    await softExpect(signup.selectedState, 'State is selected').toHaveText(SignupPageText.state);
    await form.verifyErrors({});
  });

  await test.step('Verify the selected state persists after switching to the UK and back', async () => {
    await switchToUKAndBack();
    await softExpect(signup.selectedState, 'Selected state is retained').toHaveText(SignupPageText.state);
  });

  await test.step('Verify all errors remain cleared and valid values persist', async () => {
    await form.verifyErrors({});
    await softExpect.poll(async () => await signup.emailInput.inputValue() === email,
      'Corrected email is retained').toBe(true);
    await softExpect(signup.nicknameInput, 'Corrected nickname is retained').toHaveValue(nickname);
    await form.verifyPassword(mixed, strength.veryStrong);
    await softExpect(signup.submitButton, `${SignupPageText.submitButton} is enabled after corrections`).toBeEnabled();
  });
});

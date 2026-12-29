import type { Page } from '@playwright/test';
import type { TestLogger } from '../core/logger.js';
import type { SignupDetails } from '../data/signup-data.factory.js';
import { SignupPage } from '../pages/signup.page.js';

export type { SignupDetails } from '../data/signup-data.factory.js';

export class SignupWorkflow {
  private readonly signup: SignupPage;
  private readonly logger;

  constructor(page: Page, logger: TestLogger) {
    this.signup = new SignupPage(page, logger);
    this.logger = logger.forComponent('workflow', SignupWorkflow.name, ['prepareRegistration'], page.context());
  }

  // Leave submission explicit so callers can inspect or edit the form first.
  async prepareRegistration(details: SignupDetails): Promise<SignupPage> {
    return this.logger.action('prepareRegistration', async () => {
      await this.signup.navigate();
      await this.signup.selectCountry(details.countryCode);
      if (details.stateCode !== undefined) {
        await this.signup.selectState(details.stateCode);
      }
      await this.signup.enterEmail(details.email);
      await this.signup.enterPassword(details.password);
      await this.signup.enterNickname(details.nickname);
      return this.signup;
    });
  }
}

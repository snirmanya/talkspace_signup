import type { Page } from '@playwright/test';
import { UpdateEmailPageText } from '../../const-data/pages/update-email.page.js';
import { BasePage } from '../core/base-page.js';
import type { TestLogger } from '../core/logger.js';

const actions = ['enterEmail', 'confirm', 'cancel'] as const;

export class UpdateEmailPage extends BasePage<typeof actions[number]> {
  constructor(page: Page, logger: TestLogger) {
    super(page, logger, actions);
  }

  readonly heading = this.page.getByText(UpdateEmailPageText.heading, { exact: true });
  readonly emailInput = this.page.getByTestId('newEmailInput');
  readonly confirmationInput = this.page.getByTestId('confirmNewEmailInput');
  readonly confirmButton = this.page.getByTestId('saveAndResendEmailButton');
  readonly cancelButton = this.page.getByTestId('cancelEmailChangeButton');

  async enterEmail(address: string): Promise<void> {
    this.maskValue(address);
    await this.step('enterEmail', 'Enter and confirm the new email address', async () => {
      await this.emailInput.fill(address);
      await this.confirmationInput.fill(address);
    });
  }

  async confirm(): Promise<void> {
    await this.step('confirm', 'Save the address and request its verification email', () => this.confirmButton.click());
  }

  async cancel(): Promise<void> {
    await this.step('cancel', 'Cancel the email address change', () => this.cancelButton.click());
  }
}

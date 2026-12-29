import { IntakeWelcomePageText } from '../../const-data/pages/intake-welcome.page.js';
import type { Page } from '@playwright/test';
import { BasePage } from '../core/base-page.js';
import type { TestLogger } from '../core/logger.js';

export class IntakeWelcomePage extends BasePage<never> {
  constructor(page: Page, logger: TestLogger) {
    super(page, logger, []);
  }

  readonly heading = this.page.getByText(IntakeWelcomePageText.heading);
  readonly startIntakeButton = this.page.getByRole('button', { name: IntakeWelcomePageText.startIntakeButton, exact: true });
}

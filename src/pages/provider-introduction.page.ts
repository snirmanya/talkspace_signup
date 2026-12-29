import { ProviderIntroductionPageText } from '../../const-data/pages/provider-introduction.page.js';
import { SignupEmailLinks } from '../../const-data/emails/signup.email.js';
import type { Page } from '@playwright/test';
import { BasePage } from '../core/base-page.js';
import { DiagnosticError } from '../core/diagnostics.js';
import type { TestLogger } from '../core/logger.js';

export class ProviderIntroductionPage extends BasePage<'closeIntroduction' | 'reload'> {
  constructor(page: Page, logger: TestLogger) {
    super(page, logger, ['closeIntroduction', 'reload']);
  }

  readonly introduction = this.page.getByText(ProviderIntroductionPageText.introduction);
  readonly closeButton = this.page.getByRole('button', { name: ProviderIntroductionPageText.closeButton, exact: true });
  private readonly home = this.page.getByText(ProviderIntroductionPageText.home, { exact: true }).first();
  private readonly account = this.page.getByText(ProviderIntroductionPageText.account, { exact: true }).first();

  async hasAccountNavigation(): Promise<boolean> {
    return await this.home.isVisible() && await this.account.isVisible();
  }

  canReloadDestination(): boolean {
    const current = new URL(this.page.url());
    const verification = new URL(SignupEmailLinks.verification);
    // Never reopen a verification link, including one with a single-use fragment.
    return current.origin === verification.origin && !current.search && !current.hash
      && !current.username && !current.password && (current.pathname === '/' || current.pathname.startsWith('/rooms/'));
  }

  async reload(): Promise<void> {
    await this.step('reload', 'Reload the post-verification page once for diagnosis', async () => {
      try {
        await this.page.reload({ waitUntil: 'domcontentloaded', timeout: 15_000 });
      } catch {
        throw new DiagnosticError('Network Error', 'Post-verification reload failed.');
      }
    });
  }

  async closeIntroduction(): Promise<void> {
    await this.step('closeIntroduction', 'Close the provider introduction', () => this.closeButton.click());
  }
}

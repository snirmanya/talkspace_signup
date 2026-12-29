import { ExistingAccountEmailLinks, ExistingAccountEmailText } from '../../const-data/emails/existing-account.email.js';
import { DataAssertions } from '../core/assertions/data-assertions.js';
import type { ExistingAccountEmail } from '../emails/existing-account.email.js';
import { EmailVerification } from './email.verification.js';

const soft = { soft: true } as const;

export class ExistingAccountEmailVerification extends EmailVerification<ExistingAccountEmail> {
  constructor(email: ExistingAccountEmail, private readonly recipient: string) {
    super(email, ExistingAccountEmailText.subject);
  }

  async verifyContent(): Promise<void> {
    const copy = ExistingAccountEmailText;
    const body = this.email.htmlText.replace(/\s+([.,])/g, '$1');
    await DataAssertions.verifyContains(body, copy.attempt, 'registration attempt notice', soft);
    await DataAssertions.verifyContains(body, copy.existingAccount, 'existing account guidance', soft);
    await DataAssertions.verifyContains(body.toLowerCase(), this.recipient.toLowerCase(),
      'registered address in the notification', soft);
  }

  async verifyLinks(): Promise<void> {
    const expected = ExistingAccountEmailLinks;
    await DataAssertions.verifyEquals(this.email.signInLink, expected.signIn, 'Sign in button destination');
    const support = this.email.supportLinks;
    await DataAssertions.verifyTrue(support.length === 2 && support.every(link => link.href === expected.support),
      'both contact support destinations', soft);
  }
}

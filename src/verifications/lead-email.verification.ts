import { LeadEmailLinks, LeadEmailText } from '../../const-data/emails/lead.email.js';
import { DataAssertions } from '../core/assertions/data-assertions.js';
import { LeadEmail } from '../emails/lead.email.js';
import { EmailVerification } from './email.verification.js';

const soft = { soft: true } as const;

export class LeadEmailVerification extends EmailVerification<LeadEmail> {
  constructor(email: LeadEmail) {
    super(email, LeadEmail.expectedSubject);
  }

  override async verifySender(): Promise<void> {
    await DataAssertions.verifyTrue(LeadEmailText.sender.test(this.email.sender.address ?? ''),
      'Talkspace lead sender domain', soft);
  }

  override async verifyDelivery(): Promise<void> {
    await DataAssertions.verifyTrue(this.email.delivery.receivedWithTls === true, 'TLS delivery to Gmail', soft);
  }

  async verifyContent(): Promise<void> {
    const copy = LeadEmailText;
    for (const [format, body] of [['HTML', this.email.htmlText], ['plain text', this.email.plainText]]) {
      await DataAssertions.verifyContains(body, copy.introduction, `${format} lead introduction`, soft);
      await DataAssertions.verifyContains(body, copy.access, `${format} access to care message`, soft);
    }
  }

  async verifyLinks(): Promise<void> {
    const { loginLink, getStartedLink } = this.email;
    for (const [label, href] of [
      [LeadEmailText.loginLink, loginLink], [LeadEmailText.getStartedLink, getStartedLink],
    ] as const) {
      const url = href && new URL(href);
      await DataAssertions.verifyTrue(Boolean(url && url.origin + url.pathname === LeadEmailLinks.tracking
        && url.search.length > 1 && !url.hash), `${label} tracking link`, soft);
    }
    await DataAssertions.verifyTrue(loginLink !== getStartedLink, 'distinct lead actions', soft);
  }
}

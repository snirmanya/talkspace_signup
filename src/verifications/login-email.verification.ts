import { LoginEmailLinks, LoginEmailText } from '../../const-data/emails/login.email.js';
import { DataAssertions } from '../core/assertions/data-assertions.js';
import type { LoginEmail } from '../emails/login.email.js';
import { test } from '../fixtures/test.fixture.js';
import { EmailVerification } from './email.verification.js';

const soft = { soft: true } as const;

export class LoginEmailVerification extends EmailVerification<LoginEmail> {
  constructor(email: LoginEmail) {
    super(email, LoginEmailText.subject);
  }

  async verifyContent(): Promise<void> {
    const code = await test.step('Verify one matching sign-in code in both email alternatives',
      async () => this.email.verificationCode);
    const copy = LoginEmailText;
    const footer = [
      copy.signature, copy.mailingAddress, copy.deliveryReason, copy.serviceNotifications,
      copy.privacyNotice, copy.communicationPreferences,
    ];
    const expected = [copy.login, copy.heading, copy.instructions, code, copy.help, ...footer].join(' ');
    const html = this.email.htmlText.replace(/\s+([.,?])/g, '$1');
    // Verify the destinations separately, including their order in the plain alternative.
    const plain = this.email.plainText.replace(/\( https:\/\/\S+ \)/g, '')
      .replace(/\s+/g, ' ').replace(/\s+\./g, '.').trim();
    await DataAssertions.verifyEquals(html, expected, 'complete login HTML copy', soft);
    await DataAssertions.verifyEquals(plain, expected.replace(code, `*${code}*`), 'complete login plain text', soft);
  }

  async verifyLinks(): Promise<void> {
    const { links, plainLinks } = this.email;
    const expected = LoginEmailLinks;
    const [logo, login, support] = links;
    await DataAssertions.verifyEquals(links.length, 7, 'login email HTML link count', soft);
    await DataAssertions.verifyTrue(logo?.href === expected.home && logo.src === expected.logo
      && logo.alt === LoginEmailText.logoAlt,
      'login email logo and home address', soft);
    await DataAssertions.verifyTrue(login?.label === LoginEmailText.login && login.href === expected.login,
      'login link label and HTTPS destination', soft);
    await DataAssertions.verifyTrue(support?.label === LoginEmailText.supportLink && support.href === expected.support,
      'support link label and HTTPS destination', soft);
    for (const [index, icon] of expected.social.entries()) {
      const link = links[index + 3];
      await DataAssertions.verifyTrue(link?.alt === icon.alt && link.src === icon.src && link.href === icon.href,
        `${icon.alt} login email icon and destination`, soft);
    }
    await DataAssertions.verifyTrue(links[6]?.href === expected.account && links[6].label === LoginEmailText.accountLink,
      'login email preferences destination and label', soft);
    await DataAssertions.verifyTrue(plainLinks.length === links.length &&
      links.every(({ href }, index) => href === plainLinks[index]), 'matching login email links in order', soft);
  }
}

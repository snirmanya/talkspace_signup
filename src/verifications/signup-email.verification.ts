import { EmailVerification } from './email.verification.js';
import { SignupEmailLinks, SignupEmailText } from '../../const-data/emails/signup.email.js';
import { test } from '../fixtures/test.fixture.js';
import { DataAssertions } from '../core/assertions/data-assertions.js';
import type { SignupEmail } from '../emails/signup.email.js';

const soft = { soft: true } as const;

export class SignupEmailVerification extends EmailVerification<SignupEmail> {
  constructor(email: SignupEmail) {
    super(email, SignupEmailText.subject);
  }

  async verifyContent(): Promise<void> {
    const email = this.email;
    const { heading, instructions, expiry, expirationMinutes } = SignupEmailText;
    await DataAssertions.verifyContains(email.body, instructions, 'verification instructions in the body', soft);
    await DataAssertions.verifyEquals(email.expirationMinutes, expirationMinutes, 'expiry in the body', soft);
    const code = await test.step('Verify the message contains one six-digit code in the verification section', async () => {
      return email.verificationCode;
    });

    // Compare the HTML copy in order. Only booleans and fixed labels reach the report.
    const html = email.htmlText.replace(/\s+([.,?])/g, '$1');
    const sections = [
      ['Verification heading', heading],
      ['Security instructions', instructions],
      ['Stated expiry', expiry],
      ['Matching code and Talkspace signature', `${code} ${SignupEmailText.signature}`],
      ['Verification help', SignupEmailText.help],
      ['Talkspace mailing address', SignupEmailText.mailingAddress],
      ['Reason for receiving the email', SignupEmailText.deliveryReason],
      ['Service notifications', SignupEmailText.serviceNotifications],
      ['Privacy notice', SignupEmailText.privacyNotice],
      ['Communication preferences', SignupEmailText.communicationPreferences],
    ] as const;
    // Check each section independently so a missing sentence cannot shift later checks.
    for (const [label, copy] of sections) {
      await DataAssertions.verifyContains(html, copy, `HTML copy - ${label}`, soft);
    }
    if (sections.every(([, copy]) => html.includes(copy))) {
      const expected = sections.map(([, copy]) => copy).join(' ');
      await DataAssertions.verifyEquals(html, expected, 'HTML section order and absence of extra text', soft);
    }
    await this.verifyPlainText(code);
  }

  private async verifyPlainText(code: string): Promise<void> {
    const email = this.email;
    const { heading, instructions, expiry } = SignupEmailText;
    // Plain text includes the destinations in parentheses and an empty coordinator link.
    const { home, social, account } = SignupEmailLinks;
    const verification = email.verificationLink;
    const plain = email.plainText.replace(`( ${new URL(home).origin} )`, `( ${home} )`);
    const plainVerification = plain.match(/\( (https:\/\/[^\s]+#\S+) \)/)?.[1];
    if (verification) {
      await DataAssertions.verifyEquals(plainVerification, verification, 'matching verification links', soft);
    }
    const expected = [
      `( ${home} )`, heading, instructions, expiry, code, SignupEmailText.signature,
      SignupEmailText.help, `( ${plainVerification} )`, SignupEmailText.coordinatorHelp, '( )',
      ...social.map(link => `( ${link.href} )`),
      SignupEmailText.mailingAddress, SignupEmailText.deliveryReason, SignupEmailText.serviceNotifications,
      SignupEmailText.privacyNotice, SignupEmailText.communicationPreferences.slice(0, -1), `( ${account} ).`,
    ].join(' ');
    await DataAssertions.verifyEquals(plain, expected, 'complete plain-text alternative and links', soft);
  }

  async verifyLinks(): Promise<void> {
    const email = this.email;
    const links = email.links;
    const expected = SignupEmailLinks;
    const order = [expected.home, email.verificationLink, ...expected.social.map(item => item.href), expected.account];
    await DataAssertions.verifyEquals(links.length, order.length, 'number of HTML links', soft);

    const logo = links.find(link => link.alt === SignupEmailText.logoAlt || link.src === expected.logo);
    await DataAssertions.verifyEquals(logo?.alt, SignupEmailText.logoAlt, 'logo alternative text', soft);
    await DataAssertions.verifyEquals(logo?.src, expected.logo, 'logo image', soft);
    await DataAssertions.verifyEquals(logo?.href, expected.home, 'home page link', soft);

    const href = email.verificationLink;
    await DataAssertions.verifyTrue(
      Boolean(href && href.startsWith(`${expected.verification}#`) && new URL(href).hash.length > 1),
      'verification URL route and nonempty fragment', soft,
    );
    for (const social of expected.social) {
      const link = links.find(item => item.alt === social.alt);
      await DataAssertions.verifyTrue(
        link?.src === social.src && link.href === social.href,
        `${social.alt} icon, alternative text and profile link`, soft,
      );
    }
    await DataAssertions.verifyEquals(email.accountLink, expected.account, 'account preferences URL', soft);
    if (links.length === order.length && order.every(href => href && links.some(link => link.href === href))) {
      await DataAssertions.verifyTrue(
        links.every((link, index) => link.href === order[index]), 'HTML link order', soft,
      );
    }
  }
}

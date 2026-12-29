import { SignupEmailLinks } from '../../const-data/emails/signup.email.js';
import { AddressChangeEmailText } from '../../const-data/emails/address-change.email.js';
import { DataAssertions } from '../core/assertions/data-assertions.js';
import type { AddressChangeEmail } from '../emails/address-change.email.js';
import { EmailVerification } from './email.verification.js';

export class AddressChangeEmailVerification extends EmailVerification<AddressChangeEmail> {
  constructor(email: AddressChangeEmail) {
    super(email, AddressChangeEmailText.subject);
  }

  async verifyContent(): Promise<void> {
    const { heading, instructions } = AddressChangeEmailText;
    for (const [format, text] of [['HTML', this.email.htmlText], ['plain text', this.email.plainText]] as const) {
      await DataAssertions.verifyContains(text, heading, `verification heading in ${format}`, { soft: true });
      await DataAssertions.verifyContains(text, instructions, `verification instructions in ${format}`, { soft: true });
    }
  }

  async verifyLinks(): Promise<void> {
    const href = this.email.verificationLink;
    await DataAssertions.verifyTrue(
      href.startsWith(`${SignupEmailLinks.verification}#`) && new URL(href).hash.length > 1,
      'Canary verification destination with a nonempty fragment',
    );
    await DataAssertions.verifyContains(this.email.plainText, href, 'matching plain-text verification link', { soft: true });
    await DataAssertions.verifyContains(this.email.htmlText, href, 'matching HTML fallback link', { soft: true });
  }
}

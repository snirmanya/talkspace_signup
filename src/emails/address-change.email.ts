import { AddressChangeEmailText } from '../../const-data/emails/address-change.email.js';
import { BaseEmail } from './base.email.js';

export class AddressChangeEmail extends BaseEmail {
  get verificationLink(): string {
    const buttons = this.links.filter(link => link.label === AddressChangeEmailText.verificationLink);
    if (buttons.length !== 1 || !buttons[0].href) {
      throw new Error('Expected one HTTPS verification button in the email change message.');
    }
    return buttons[0].href;
  }
}

import { ExistingAccountEmailText } from '../../const-data/emails/existing-account.email.js';
import { BaseEmail } from './base.email.js';

export class ExistingAccountEmail extends BaseEmail {
  // The header also contains an uppercase SIGN IN link. Use the body button.
  get signInLink(): string {
    const buttons = this.links.filter(link => link.label === ExistingAccountEmailText.signIn);
    if (buttons.length !== 1 || !buttons[0].href) {
      throw new Error('Expected one HTTPS Sign in button in the existing account email.');
    }
    return buttons[0].href;
  }

  get supportLinks() {
    return this.links.filter(link => link.label.toLowerCase() === ExistingAccountEmailText.support);
  }
}

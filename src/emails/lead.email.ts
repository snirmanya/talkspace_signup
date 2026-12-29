import { LeadEmailText } from '../../const-data/emails/lead.email.js';
import { BaseEmail } from './base.email.js';

// This follow-up template alone does not establish account creation.
export class LeadEmail extends BaseEmail {
  static readonly expectedSubject = LeadEmailText.subject;

  get loginLink(): string | undefined {
    return this.linkByLabel(LeadEmailText.loginLink);
  }

  get getStartedLink(): string | undefined {
    return this.linkByLabel(LeadEmailText.getStartedLink);
  }
}

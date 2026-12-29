import { SignupEmailPatterns, SignupEmailText } from '../../const-data/emails/signup.email.js';
import { BaseEmail } from './base.email.js';

function codeFromBody(body: string): string {
  const { codeInstructions, heading, endOfCodeSection } = SignupEmailPatterns;
  const start = codeInstructions.exec(body) ?? heading.exec(body);
  if (!start) throw new Error('Verification section missing.');
  const section = body.slice(start.index).split(endOfCodeSection, 1)[0];
  const codes = section.match(/(?<!\S)\d{6}(?!\S)/g);
  if (codes?.length !== 1) throw new Error('Expected one six-digit verification code.');
  return codes[0];
}

export class SignupEmail extends BaseEmail {
  get verificationCode(): string {
    return codeFromBody(this.body);
  }

  get expirationMinutes(): number | undefined {
    const minutes = SignupEmailPatterns.expiry.exec(this.body);
    return minutes ? Number(minutes[1]) : undefined;
  }

  get verificationLink(): string | undefined {
    return this.linkByLabel(SignupEmailText.verificationLink);
  }

  get accountLink(): string | undefined {
    const label = SignupEmailText.accountLink;
    return this.linkByLabel(label) ?? this.linkByLabel(`${label}.`);
  }
}

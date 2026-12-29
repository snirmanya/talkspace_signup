import { BaseEmail } from './base.email.js';

function codeFromBody(text: string): string {
  const codes = text.match(/\b\d{6}\b/g);
  if (codes?.length !== 1) throw new Error('Expected one six-digit sign-in code per alternative.');
  return codes[0];
}

export class LoginEmail extends BaseEmail {
  get verificationCode(): string {
    const code = codeFromBody(this.plainText);
    if (code !== codeFromBody(this.htmlText)) throw new Error('Sign-in codes differ between email alternatives.');
    return code;
  }

  get plainLinks(): string[] {
    return Array.from(this.plainText.matchAll(/\( (https:\/\/\S+) \)/g), ([, href]) =>
      URL.canParse(href) ? new URL(href).href : '');
  }
}

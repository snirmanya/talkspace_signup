import { HtmlParser } from '../core/html-parser.js';
import type { EmailMessage } from '../integrations/gmail/email.model.js';

type EmailContent = Pick<EmailMessage, 'subject' | 'text' | 'html'> &
  Partial<Pick<EmailMessage, 'sender' | 'senderName' | 'mailedBy' | 'signedBy' | 'receivedWithTls'>>;

function normalize(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function httpsLink(value?: string): string | undefined {
  if (!value || !URL.canParse(value)) return undefined;
  const url = new URL(value);
  if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
}

export abstract class BaseEmail {
  readonly #message: EmailContent;
  readonly #htmlText: string;
  readonly #links;

  constructor(message: EmailContent) {
    this.#message = message;
    const parser = new HtmlParser(message.html);
    this.#htmlText = parser.getText();
    this.#links = Object.freeze(parser.getLinks().map(link => Object.freeze({
      ...link, href: httpsLink(link.href), src: httpsLink(link.src),
    })));
  }

  get sender() {
    return { name: this.#message.senderName, address: this.#message.sender };
  }

  get delivery() {
    const { mailedBy, signedBy, receivedWithTls } = this.#message;
    return { mailedBy, signedBy, receivedWithTls };
  }

  get subject(): string {
    return this.#message.subject.trim();
  }

  get body(): string {
    return this.plainText || this.#htmlText;
  }

  get plainText(): string {
    return normalize(this.#message.text);
  }

  get htmlText(): string {
    return this.#htmlText;
  }

  get links() {
    return this.#links;
  }

  protected linkByLabel(expectedLabel: string): string | undefined {
    return this.links.find(link => link.label.toLowerCase() === expectedLabel.toLowerCase())?.href;
  }
}

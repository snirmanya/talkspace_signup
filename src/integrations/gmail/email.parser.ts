import PostalMime from 'postal-mime';
import type { EmailMessage, MessageMetadata } from './email.model.js';

export class EmailParser {
  static readonly maxMessageBytes = 2 * 1024 * 1024;

  static async parse(source: Buffer, metadata: MessageMetadata): Promise<EmailMessage> {
    if (source.length > this.maxMessageBytes) throw new Error('Gmail message exceeds the size limit.');
    try {
      const { text, html, headers } = await PostalMime.parse(source, { maxHeadersSize: 128 * 1024 });
      // Read Gmail's reported delivery results without retaining raw headers.
      const results = headers.find(h => h.key === 'authentication-results' &&
        /^mx\.google\.com;/i.test(h.value.trim()))?.value ?? '';
      const received = headers.find(h => h.key === 'received' && /\bby mx\.google\.com\b/i.test(h.value));
      return {
        ...metadata, text: text ?? '', html: html ?? '',
        mailedBy: /\bspf=pass\b[^;]*?smtp\.mailfrom=[^;\s@]+@([\w.-]+)/i.exec(results)?.[1]?.toLowerCase(),
        signedBy: /\bdkim=pass\b[^;]*?header\.i=[^;\s@]*@([\w.-]+)/i.exec(results)?.[1]?.toLowerCase(),
        receivedWithTls: /\bwith ESMTPS\b/i.test(received?.value ?? ''),
      };
    } catch {
      throw new Error('Gmail message decoding failed.');
    }
  }
}

import { randomInt } from 'node:crypto';
import { gmailTagLength, type GmailConfig } from '../../../config/gmail.config.js';

export function generateAddress(user: GmailConfig['user']): string {
  const [local, domain] = user.split('@');
  const tag = Array.from({ length: gmailTagLength }, () => randomInt(36).toString(36)).join('');
  return `${local}+${tag}@${domain}`;
}

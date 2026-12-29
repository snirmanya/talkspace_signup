import { Buffer } from 'node:buffer';

export const gmailTagLength = 16;

export type GmailConfig = Readonly<{
  user: string;
  appPassword: string;
}>;

// Resolve only when the mailbox fixture is requested.
export function gmailConfig(env: NodeJS.ProcessEnv = process.env): GmailConfig {
  const user = env.GMAIL_USER?.trim() ?? '';
  const appPassword = env.GMAIL_APP_PASSWORD?.replace(/ /g, '');
  const [local, domain, extra] = user.split('@');
  if (!/^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/i.test(local)
      || !domain || extra !== undefined
      || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(domain)) {
    throw new Error('GMAIL_USER must be an untagged Gmail account address.');
  }
  const suffixLength = 1 + gmailTagLength;
  if (Buffer.byteLength(local) + suffixLength > 64 || Buffer.byteLength(user) + suffixLength > 254) {
    throw new Error('GMAIL_USER is too long to add a test tag.');
  }
  if (!appPassword || /\s/.test(appPassword)) {
    throw new Error('GMAIL_APP_PASSWORD must contain a Google App Password.');
  }
  return { user, appPassword };
}

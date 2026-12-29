import { ImapFlow } from 'imapflow';
import { setTimeout as backoff } from 'node:timers/promises';
import type { GmailConfig } from '../../../config/gmail.config.js';
import type { TestLogger } from '../../core/logger.js';
import { MailboxTransportError, type MailboxProvider } from '../mailbox.js';
import { InfrastructureError } from '../../core/diagnostics.js';
import { generateAddress } from './gmail-address.js';
import { selectMessage, validateCriteria, type Exclusion } from './message-selection.js';
import { EmailParser } from './email.parser.js';
import type { EmailMessage, MailboxCheckpoint, MailboxQuery, MessageCriteria, MessageMetadata } from './email.model.js';

const maxConnectAttempts = 3;
const transientCodes = new Set([
  'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'EPIPE',
  'CONNECT_TIMEOUT', 'GREETING_TIMEOUT', 'NoConnection', 'EConnectionClosed',
]);

function transient(error: unknown): boolean {
  return error instanceof Error && 'code' in error && typeof error.code === 'string'
    && transientCodes.has(error.code);
}

export class GmailClient implements MailboxProvider {
  readonly #config: GmailConfig;
  readonly #logger;
  #session?: ImapFlow;
  #validity?: bigint;
  #connecting?: AbortController;
  #checkpoints = new WeakSet<MailboxCheckpoint>();

  constructor(config: GmailConfig, logger: TestLogger) {
    this.#config = config;
    this.#logger = logger.forComponent('integration', GmailClient.name, [
      'connect', 'refresh', 'createCheckpoint', 'findMessage', 'disconnect',
    ]);
  }

  generateAddress(): string {
    return generateAddress(this.#config.user);
  }

  async connect(): Promise<void> {
    await this.#connectWithBudget(maxConnectAttempts);
  }

  async #connectWithBudget(budget: number, cancel?: AbortSignal, onAttempt?: () => void): Promise<number> {
    if (this.#connecting || this.#session) throw new InfrastructureError('Gmail session already started.');
    if (!Number.isInteger(budget) || budget < 1 || budget > maxConnectAttempts) {
      throw new InfrastructureError('Invalid Gmail connection attempt budget.');
    }
    const controller = new AbortController();
    this.#connecting = controller;
    const signal = cancel ? AbortSignal.any([controller.signal, cancel]) : controller.signal;
    try {
      for (let attempt = 1; ; attempt++) {
        signal.throwIfAborted();
        onAttempt?.();
        try {
          await this.#connectOnce();
          return attempt;
        } catch (error) {
          if (!(error instanceof MailboxTransportError) || attempt >= budget) throw error;
          await backoff(250 * attempt, undefined, { signal });
        }
      }
    } finally {
      this.#connecting = undefined;
    }
  }

  async #connectOnce(): Promise<void> {
    await this.#logger.action('connect', async () => {
      if (this.#session) throw new InfrastructureError('Gmail session already started.');
      const client = new ImapFlow({
        host: 'imap.gmail.com',
        port: 993,
        secure: true,
        auth: { user: this.#config.user, pass: this.#config.appPassword },
        logger: false,
        disableAutoIdle: true,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 30_000,
      });
      this.#session = client;
      this.#checkpoints = new WeakSet();
      // Keep provider errors and credentials out of the test runner.
      client.on('error', () => client.close());
      client.once('close', () => {
        if (this.#session === client) this.#session = undefined;
      });

      let authenticated = false;
      let inbox;
      let timedOut = false;
      const deadline = setTimeout(() => {
        timedOut = true;
        client.close();
      }, 10_000);
      try {
        await client.connect();
        authenticated = true;
        // Each test exclusively owns its session and only selects INBOX.
        inbox = await client.mailboxOpen('INBOX', { readOnly: true });
      } catch (error) {
        client.close();
        if (this.#session === client) this.#session = undefined;
        if (error instanceof Error && 'authenticationFailed' in error && error.authenticationFailed) {
          throw new InfrastructureError('Gmail authentication failed.');
        }
        const description = authenticated ? 'Could not open Gmail INBOX read-only.' : 'Gmail connection failed.';
        if (timedOut || transient(error)) throw new MailboxTransportError(description);
        throw new InfrastructureError(description);
      } finally {
        clearTimeout(deadline);
      }
      if (!inbox?.readOnly || !inbox.uidValidity || !client.usable || client !== this.#session) {
        client.close();
        throw new InfrastructureError('Could not open Gmail INBOX read-only.');
      }
      this.#validity = inbox.uidValidity;
    });
  }

  async reconnect(signal: AbortSignal, remainingAttempts: number, onAttempt?: () => void): Promise<number> {
    const validity = this.#validity;
    if (!validity) throw new InfrastructureError('Gmail INBOX unavailable.');
    const checkpoints = this.#checkpoints;
    await this.disconnect();
    const attempts = await this.#connectWithBudget(remainingAttempts, signal, onAttempt);
    const reopened = this.#inbox().mailbox;
    if (!reopened || !validity || reopened.uidValidity !== validity) {
      await this.disconnect();
      throw new InfrastructureError('Gmail mailbox changed. Create a new checkpoint.');
    }
    // Only a controlled refresh of the same INBOX may reuse existing boundaries.
    this.#checkpoints = checkpoints;
    return attempts;
  }

  #inbox(): ImapFlow {
    const client = this.#session;
    if (!client?.usable && this.#validity) throw new MailboxTransportError('Gmail connection closed.');
    if (!client?.usable || !client.mailbox || !client.mailbox.readOnly || client.mailbox.uidValidity !== this.#validity) {
      throw new InfrastructureError('Gmail INBOX is not open for reading.');
    }
    return client;
  }

  async refresh(): Promise<void> {
    await this.#logger.action('refresh', async () => {
      const client = this.#inbox();
      try {
        await client.noop();
      } catch (error) {
        if (transient(error) || !client.usable) throw new MailboxTransportError('Gmail refresh interrupted.');
        throw new InfrastructureError('Gmail refresh failed.');
      }
      // NOOP has no result. Recheck the session and let the next search establish visibility.
      this.#inbox();
    });
  }

  async createCheckpoint(): Promise<MailboxCheckpoint> {
    return this.#logger.action('createCheckpoint', async () => {
      const client = this.#inbox();
      const deadline = setTimeout(() => client.close(), 10_000);
      let status;
      try {
        // Refresh the server boundary even if no messages have been fetched yet.
        status = await client.status('INBOX', { uidNext: true, uidValidity: true });
      } catch {
        throw new InfrastructureError('Gmail checkpoint failed.');
      } finally {
        clearTimeout(deadline);
      }
      if (!status || !status.uidNext || !status.uidValidity || !client.mailbox
          || client.mailbox.uidValidity !== status.uidValidity || this.#session !== client) {
        throw new InfrastructureError('Gmail checkpoint failed.');
      }
      const checkpoint = Object.freeze({
        createdAt: new Date(), lastUid: status.uidNext - 1, uidValidity: status.uidValidity,
      });
      this.#checkpoints.add(checkpoint);
      return checkpoint;
    });
  }

  cancelPendingSearch(): void {
    this.#session?.close();
  }

  async findMessage(query: MailboxQuery, excluded?: (reason: Exclusion) => void): Promise<EmailMessage | undefined> {
    return this.#logger.action('findMessage', async () => {
      const client = this.#inbox();
      const checkSession = () => {
        if (client !== this.#inbox() || ('checkpoint' in query &&
            (!this.#checkpoints.has(query.checkpoint) || !client.mailbox ||
             client.mailbox.uidValidity !== query.checkpoint.uidValidity))) {
          throw new InfrastructureError('Gmail mailbox changed. Create a new checkpoint.');
        }
      };
      checkSession();
      const criteria: MessageCriteria = 'checkpoint' in query
        ? { ...query, receivedAfter: query.checkpoint.createdAt, afterUid: query.checkpoint.lastUid }
        : query;
      validateCriteria(criteria);
      const match = await this.#findMetadata(client, criteria, excluded).catch((error: unknown) => {
        if (transient(error) || !client.usable) throw new MailboxTransportError('Gmail search interrupted.');
        throw new InfrastructureError('Gmail message search failed.');
      });
      checkSession();
      if (!match) return undefined;

      const result = await client.fetchOne(match.uid, {
        source: { maxLength: EmailParser.maxMessageBytes + 1 },
      }, { uid: true }).catch(() => { throw new InfrastructureError('Gmail message retrieval failed.'); });
      if (!result || result.uid !== match.uid || !result.source?.length) {
        throw new InfrastructureError('Gmail message source unavailable.');
      }
      const message = await EmailParser.parse(result.source, match);
      // After reading a body, fail closed instead of requesting the message again.
      if (this.#session !== client || !client.usable) throw new InfrastructureError('Gmail disconnected during delivery.');
      checkSession();
      return message;
    });
  }

  async #findMetadata(client: ImapFlow, criteria: MessageCriteria, excluded?: (reason: Exclusion) => void): Promise<MessageMetadata | undefined> {
    const uids = await client.search({ to: criteria.recipient.trim() }, { uid: true });
    if (!uids) throw new InfrastructureError('Search unavailable.');
    const eligible = uids.filter(uid => uid > (criteria.afterUid ?? 0));
    if (eligible.length < uids.length) excluded?.('UID');
    if (!eligible.length) return undefined;
    const rows = await client.fetchAll(eligible, { envelope: true, internalDate: true }, { uid: true });
    return selectMessage(rows.map(({ uid, envelope, internalDate }) => {
      if (!envelope || !internalDate) throw new InfrastructureError('Missing IMAP metadata.');
      return {
        uid,
        receivedAt: new Date(internalDate),
        recipients: envelope.to?.flatMap(entry => entry.address ? [entry.address] : []) ?? [],
        sender: envelope.from?.length === 1 ? envelope.from[0].address ?? '' : '',
        senderName: envelope.from?.length === 1 ? envelope.from[0].name : undefined,
        subject: envelope.subject ?? '',
        messageId: envelope.messageId,
      };
    }), criteria, excluded);
  }

  async disconnect(): Promise<void> {
    this.#connecting?.abort();
    this.#validity = undefined;
    this.#checkpoints = new WeakSet();
    const client = this.#session;
    if (!client) return;
    await this.#logger.action('disconnect', async () => {
      const deadline = setTimeout(() => client.close(), 3_000);
      try {
        if (client.usable) await client.logout();
      } catch {
        throw new InfrastructureError('Gmail logout failed.');
      } finally {
        clearTimeout(deadline);
        if (this.#session === client) this.#session = undefined;
        client.close();
      }
    });
  }
}

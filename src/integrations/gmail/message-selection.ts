import type { MessageCriteria, MessageMetadata } from './email.model.js';

export type Exclusion = 'UID' | 'recipient' | 'sender' | 'subject' | 'timestamp';

export function validateCriteria(criteria: MessageCriteria): void {
  if (!criteria.recipient.trim() || !Number.isFinite(criteria.receivedAfter.getTime())
      || (criteria.afterUid !== undefined &&
        (!Number.isSafeInteger(criteria.afterUid) || criteria.afterUid < 0))) {
    throw new Error('Invalid mailbox search criteria.');
  }
}

// Compare UIDs only within the same open INBOX and UIDVALIDITY.
export function selectMessage(
  candidates: readonly MessageMetadata[],
  criteria: MessageCriteria,
  excluded?: (reason: Exclusion) => void,
): MessageMetadata | undefined {
  validateCriteria(criteria);
  const recipient = criteria.recipient.trim().toLowerCase();
  const sender = criteria.sender?.trim().toLowerCase();
  // IMAP INTERNALDATE has second precision. Use afterUid to disambiguate that second.
  const since = Math.floor(criteria.receivedAfter.getTime() / 1000) * 1000;

  let selected: MessageMetadata | undefined;
  for (const message of candidates) {
    const time = message.receivedAt.getTime();
    let reason: Exclusion | undefined;
    if (message.uid <= (criteria.afterUid ?? 0)) reason = 'UID';
    else if (!message.recipients.some(address => address.trim().toLowerCase() === recipient)) reason = 'recipient';
    else if (sender !== undefined && message.sender.toLowerCase() !== sender) reason = 'sender';
    else if (criteria.subject !== undefined && message.subject !== criteria.subject) reason = 'subject';
    else if (!Number.isFinite(time) || time < since) reason = 'timestamp';
    if (reason) {
      excluded?.(reason);
      continue;
    }
    const difference = selected ? time - selected.receivedAt.getTime() || message.uid - selected.uid : 0;
    if (!selected || (criteria.order === 'earliest' ? difference < 0 : difference > 0)) selected = message;
  }
  return selected;
}

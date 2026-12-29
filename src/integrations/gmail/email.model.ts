export type MessageCriteria = Readonly<{
  recipient: string;
  receivedAfter: Date;
  afterUid?: number;
  sender?: string;
  subject?: string;
  order?: 'earliest' | 'latest';
}>;

export type MessageMetadata = Readonly<{
  uid: number;
  receivedAt: Date;
  recipients: readonly string[];
  sender: string;
  senderName?: string;
  subject: string;
  messageId?: string;
}>;

export type EmailMessage = MessageMetadata & Readonly<{
  text: string;
  html: string;
  mailedBy?: string;
  signedBy?: string;
  receivedWithTls: boolean;
}>;
export type MailboxCheckpoint = Readonly<{
  createdAt: Date;
  lastUid: number;
  uidValidity: bigint;
}>;
export type MailboxQuery = MessageCriteria | (Omit<MessageCriteria, 'receivedAfter' | 'afterUid'> & Readonly<{
  checkpoint: MailboxCheckpoint;
}>);

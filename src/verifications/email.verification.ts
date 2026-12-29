import { CommonEmailText } from '../../const-data/emails/common.email.js';
import { DataAssertions } from '../core/assertions/data-assertions.js';
import type { BaseEmail } from '../emails/base.email.js';

const soft = { soft: true } as const;

export abstract class EmailVerification<T extends BaseEmail> {
  protected constructor(protected readonly email: T, private readonly subject: string) {}

  async verifyAll(): Promise<void> {
    await this.verifySender();
    await this.verifyDelivery();
    await this.verifySubject();
    await this.verifyContent();
    await this.verifyLinks();
  }

  async verifySender(): Promise<void> {
    const sender = this.email.sender;
    await DataAssertions.verifyEquals(sender.name, CommonEmailText.senderName, 'sender display name', soft);
    await DataAssertions.verifyEquals(
      sender.address?.toLowerCase(), CommonEmailText.senderAddress, 'sender address',
    );
  }

  async verifyDelivery(): Promise<void> {
    const delivery = this.email.delivery;
    const domain = CommonEmailText.deliveryDomain;
    await DataAssertions.verifyEquals(delivery.mailedBy, domain, 'SPF mail domain');
    await DataAssertions.verifyEquals(delivery.signedBy, domain, 'DKIM signing domain');
    await DataAssertions.verifyTrue(delivery.receivedWithTls === true, 'TLS delivery to Gmail');
  }

  async verifySubject(): Promise<void> {
    await DataAssertions.verifyEquals(this.email.subject, this.subject, 'email subject', soft);
  }

  abstract verifyContent(): Promise<void>;
  abstract verifyLinks(): Promise<void>;
}

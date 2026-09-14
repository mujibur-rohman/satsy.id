import type { PaymentInstruction } from '../../database/entities/index.js';

export type { PaymentInstruction };

/** How a channel is presented: a QR to scan, a number to transfer to, an app. */
export type PaymentGroup = 'qris' | 'virtual_account' | 'ewallet' | 'retail';

export interface GatewayChannel {
  /** The gateway's own code, e.g. `QRIS2` or `BRIVA`. Sent back at checkout. */
  code: string;
  name: string;
  group: PaymentGroup;
  iconUrl: string | null;
  minAmount: number | null;
  maxAmount: number | null;
}

export interface GatewayStatus {
  merchantRef: string;
  reference: string;
  /** What satsy asked for, without any fee the channel adds for the customer. */
  amount: number;
  status: 'UNPAID' | 'PAID' | 'FAILED' | 'EXPIRED' | 'REFUND';
  method: string;
  paymentName: string | null;
  qrUrl: string | null;
  payCode: string | null;
  checkoutUrl: string | null;
  instructions: PaymentInstruction[] | null;
}

export interface GatewayCustomer {
  name: string;
  email: string;
}

export interface GatewayOrder {
  merchantRef: string;
  amount: number;
  method: string;
  item: { sku: string; name: string };
  customer: GatewayCustomer;
  expiresAt: Date;
  /** Where the gateway's hosted page sends the customer once they are done. */
  returnUrl: string;
}

export abstract class PaymentGateway {
  abstract get configured(): boolean;
  abstract channels(): Promise<GatewayChannel[]>;
  abstract charge(order: GatewayOrder): Promise<GatewayStatus>;
  abstract status(reference: string): Promise<GatewayStatus | null>;
  abstract verifyCallback(rawBody: Buffer, signature: string): boolean;
}

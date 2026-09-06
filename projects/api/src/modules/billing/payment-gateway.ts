export interface GatewayStatus {
  merchantRef: string;
  reference: string;
  amount: number;
  status: 'UNPAID' | 'PAID' | 'FAILED' | 'EXPIRED' | 'REFUND';
  method: string;
  qrUrl: string | null;
}

export interface GatewayCustomer {
  name: string;
  email: string;
}

export abstract class PaymentGateway {
  abstract get configured(): boolean;
  abstract charge(
    merchantRef: string,
    amount: number,
    customer: GatewayCustomer,
    expiresAt: Date,
  ): Promise<GatewayStatus>;
  abstract status(reference: string): Promise<GatewayStatus | null>;
  abstract verifyCallback(rawBody: Buffer, signature: string): boolean;
}

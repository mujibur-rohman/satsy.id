import { createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { BillingConfig } from '../../config/configuration.js';
import {
  PaymentGateway,
  type GatewayCustomer,
  type GatewayStatus,
} from './payment-gateway.js';

interface TripayTransaction {
  reference: string;
  merchant_ref: string;
  amount: number;
  status: GatewayStatus['status'];
  payment_method_code?: string;
  qr_url?: string | null;
}

interface TripayResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

@Injectable()
export class TripayGateway extends PaymentGateway {
  private readonly config: BillingConfig;

  constructor(config: ConfigService) {
    super();
    this.config = config.getOrThrow<BillingConfig>('billing');
  }

  get configured(): boolean {
    return Boolean(
      this.config.tripayApiKey &&
      this.config.tripayPrivateKey &&
      this.config.tripayMerchantCode,
    );
  }

  async charge(
    merchantRef: string,
    amount: number,
    customer: GatewayCustomer,
    expiresAt: Date,
  ): Promise<GatewayStatus> {
    const privateKey = this.requireCredentials();
    const existing = await this.findByMerchantRef(merchantRef);
    if (existing) return normalize(existing);
    const body = {
      method: this.config.tripayChannel,
      merchant_ref: merchantRef,
      amount,
      customer_name: customer.name,
      customer_email: customer.email,
      order_items: [
        {
          sku: 'SATSY-PRO',
          name: 'Langganan satsy Pro',
          price: amount,
          quantity: 1,
        },
      ],
      expired_time: Math.floor(expiresAt.getTime() / 1000),
      signature: createHmac('sha256', privateKey)
        .update(`${this.config.tripayMerchantCode}${merchantRef}${amount}`)
        .digest('hex'),
    };
    try {
      const result = await this.request<TripayTransaction>(
        '/transaction/create',
        { method: 'POST', body: JSON.stringify(body) },
      );
      return normalize(result);
    } catch (error) {
      // A timeout can happen after Tripay accepted the transaction. Recover by
      // merchant_ref so retrying checkout cannot create another payable QR.
      const recovered = await this.findByMerchantRef(merchantRef);
      if (recovered) return normalize(recovered);
      throw error;
    }
  }

  async status(reference: string): Promise<GatewayStatus | null> {
    try {
      const transaction = await this.request<TripayTransaction>(
        `/transaction/detail?reference=${encodeURIComponent(reference)}`,
      );
      return normalize(transaction);
    } catch (error) {
      if (error instanceof TripayNotFoundError) return null;
      throw error;
    }
  }

  verifyCallback(rawBody: Buffer, signature: string): boolean {
    if (!this.config.tripayPrivateKey || !/^[0-9a-f]{64}$/i.test(signature)) {
      return false;
    }
    const expected = createHmac('sha256', this.config.tripayPrivateKey)
      .update(rawBody)
      .digest();
    return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
  }

  private async findByMerchantRef(
    merchantRef: string,
  ): Promise<TripayTransaction | null> {
    const transactions = await this.request<TripayTransaction[]>(
      `/merchant/transactions?merchant_ref=${encodeURIComponent(merchantRef)}&per_page=1`,
    );
    return transactions[0] ?? null;
  }

  private requireCredentials(): string {
    if (!this.configured) {
      throw new ServiceUnavailableException('Pembayaran belum dikonfigurasi.');
    }
    return this.config.tripayPrivateKey!;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    this.requireCredentials();
    try {
      const response = await fetch(`${this.config.tripayBaseUrl}${path}`, {
        ...init,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.tripayApiKey}`,
        },
        signal: AbortSignal.timeout(10_000),
      });
      const payload = (await response.json()) as TripayResponse<T>;
      if (response.status === 404) throw new TripayNotFoundError();
      if (!response.ok || !payload.success) throw new Error(payload.message);
      return payload.data;
    } catch (error) {
      if (error instanceof TripayNotFoundError) throw error;
      throw new ServiceUnavailableException(
        'Gateway pembayaran belum bisa dihubungi. Coba cek status lagi.',
      );
    }
  }
}

class TripayNotFoundError extends Error {}

function normalize(transaction: TripayTransaction): GatewayStatus {
  return {
    merchantRef: transaction.merchant_ref,
    reference: transaction.reference,
    amount: Number(transaction.amount),
    status: transaction.status,
    method: transaction.payment_method_code ?? 'QRIS',
    qrUrl: transaction.qr_url ?? null,
  };
}

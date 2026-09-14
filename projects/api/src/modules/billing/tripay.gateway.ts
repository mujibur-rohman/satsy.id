import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { BillingConfig } from '../../config/configuration.js';
import {
  PaymentGateway,
  type GatewayChannel,
  type GatewayOrder,
  type GatewayStatus,
  type PaymentGroup,
  type PaymentInstruction,
} from './payment-gateway.js';

interface TripayTransaction {
  reference: string;
  merchant_ref: string;
  /** Includes `fee_customer` when the channel charges the customer. */
  amount: number;
  fee_customer?: number | null;
  status: GatewayStatus['status'];
  payment_method?: string | null;
  payment_method_code?: string | null;
  payment_name?: string | null;
  pay_code?: string | null;
  checkout_url?: string | null;
  qr_url?: string | null;
  instructions?: { title?: string; steps?: string[] }[] | null;
}

interface TripayChannel {
  group: string;
  code: string;
  name: string;
  icon_url?: string | null;
  minimum_amount?: number | null;
  maximum_amount?: number | null;
  active: boolean;
}

interface TripayResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

const GROUP_ORDER: PaymentGroup[] = [
  'qris',
  'virtual_account',
  'ewallet',
  'retail',
];

/** Channels change when the merchant toggles them, not per request. */
const CHANNEL_CACHE_MS = 10 * 60_000;

@Injectable()
export class TripayGateway extends PaymentGateway {
  private readonly logger = new Logger(TripayGateway.name);
  private readonly config: BillingConfig;
  private channelCache: { at: number; channels: GatewayChannel[] } | null =
    null;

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

  async channels(): Promise<GatewayChannel[]> {
    if (
      this.channelCache &&
      Date.now() - this.channelCache.at < CHANNEL_CACHE_MS
    ) {
      return this.channelCache.channels;
    }
    const raw = await this.request<TripayChannel[]>(
      '/merchant/payment-channel',
    ).catch((error: unknown) => {
      if (error instanceof TripayRejectedError) {
        // Almost always a wrong key or a sandbox key against production.
        this.logger.error(
          `Tripay rejected the channel list (${error.status}): ${error.message}`,
        );
        throw unreachable();
      }
      throw error;
    });
    const channels = raw
      .filter((channel) => channel.active)
      .map(toChannel)
      .filter((channel): channel is GatewayChannel => channel !== null)
      .sort(
        (a, b) =>
          Number(b.code === this.config.tripayChannel) -
            Number(a.code === this.config.tripayChannel) ||
          GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group),
      );
    this.channelCache = { at: Date.now(), channels };
    return channels;
  }

  async charge(order: GatewayOrder): Promise<GatewayStatus> {
    const privateKey = this.requireCredentials();
    const existing = await this.findByMerchantRef(order.merchantRef);
    if (existing) return normalize(existing);
    const body = {
      method: order.method,
      merchant_ref: order.merchantRef,
      amount: order.amount,
      customer_name: order.customer.name,
      customer_email: order.customer.email,
      order_items: [
        {
          sku: order.item.sku,
          name: order.item.name,
          price: order.amount,
          quantity: 1,
        },
      ],
      ...(this.config.tripayCallbackUrl
        ? { callback_url: this.config.tripayCallbackUrl }
        : {}),
      return_url: order.returnUrl,
      expired_time: Math.floor(order.expiresAt.getTime() / 1000),
      signature: createHmac('sha256', privateKey)
        .update(
          `${this.config.tripayMerchantCode}${order.merchantRef}${order.amount}`,
        )
        .digest('hex'),
    };
    try {
      const result = await this.request<TripayTransaction>(
        '/transaction/create',
        { method: 'POST', body: JSON.stringify(body) },
      );
      return normalize(result);
    } catch (error) {
      // Tripay answered and said no: the channel is off, or the amount is out
      // of its range. Retrying the same order cannot change that.
      if (error instanceof TripayRejectedError) {
        throw new BadRequestException(
          'Metode pembayaran ini sedang tidak bisa dipakai. Pilih metode lain.',
        );
      }
      // A timeout can happen after Tripay accepted the transaction. Recover by
      // merchant_ref so retrying checkout cannot create another payable code.
      const recovered = await this.findByMerchantRef(order.merchantRef).catch(
        () => null,
      );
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
      if (error instanceof TripayRejectedError && error.status === 404) {
        return null;
      }
      if (error instanceof TripayRejectedError) {
        throw new ServiceUnavailableException(
          'Gateway pembayaran belum bisa dihubungi. Coba cek status lagi.',
        );
      }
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
    ).catch((error: unknown) => {
      if (error instanceof TripayRejectedError && error.status === 404) {
        return [];
      }
      throw error;
    });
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
    let response: Response;
    let payload: TripayResponse<T> | null;
    try {
      response = await fetch(`${this.config.tripayBaseUrl}${path}`, {
        ...init,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.tripayApiKey}`,
        },
        signal: AbortSignal.timeout(10_000),
      });
      payload = (await response
        .json()
        .catch(() => null)) as TripayResponse<T> | null;
    } catch {
      throw unreachable();
    }
    if (response.ok && payload?.success) return payload.data;
    // 5xx and unreadable bodies say nothing about the request itself.
    if (response.status >= 500 || !payload) throw unreachable();
    throw new TripayRejectedError(response.status, payload.message);
  }
}

class TripayRejectedError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function unreachable() {
  return new ServiceUnavailableException(
    'Gateway pembayaran belum bisa dihubungi. Coba lagi sebentar.',
  );
}

function toChannel(channel: TripayChannel): GatewayChannel | null {
  const group: PaymentGroup | null = channel.code.startsWith('QRIS')
    ? 'qris'
    : channel.group === 'Virtual Account'
      ? 'virtual_account'
      : channel.group === 'E-Wallet'
        ? 'ewallet'
        : channel.group === 'Convenience Store'
          ? 'retail'
          : null;
  if (!group) return null;
  return {
    code: channel.code,
    name: channel.name,
    group,
    iconUrl: channel.icon_url?.startsWith('https://') ? channel.icon_url : null,
    minAmount: Number(channel.minimum_amount) || null,
    maxAmount: Number(channel.maximum_amount) || null,
  };
}

export function normalize(transaction: TripayTransaction): GatewayStatus {
  return {
    merchantRef: transaction.merchant_ref,
    reference: transaction.reference,
    amount:
      Number(transaction.amount) - (Number(transaction.fee_customer) || 0),
    status: transaction.status,
    method:
      transaction.payment_method ?? transaction.payment_method_code ?? 'QRIS',
    paymentName: transaction.payment_name ?? null,
    qrUrl: https(transaction.qr_url),
    payCode: transaction.pay_code || null,
    checkoutUrl: https(transaction.checkout_url),
    instructions: transaction.instructions?.length
      ? transaction.instructions.map(toInstruction)
      : null,
  };
}

function https(url: string | null | undefined): string | null {
  return url?.startsWith('https://') ? url : null;
}

/** Tripay writes steps as HTML fragments; the dashboard renders plain text. */
function toInstruction(raw: {
  title?: string;
  steps?: string[];
}): PaymentInstruction {
  return {
    title: plainText(raw.title ?? ''),
    steps: (raw.steps ?? []).map(plainText).filter(Boolean),
  };
}

function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

import { createHash, timingSafeEqual } from 'node:crypto';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentGateway, type GatewayStatus } from './payment-gateway.js';
@Injectable()
export class MidtransGateway extends PaymentGateway {
 private readonly key: string;
 private readonly base: string;
 constructor(config: ConfigService) {
  super(); this.key = config.get<string>('MIDTRANS_SERVER_KEY') ?? '';
  this.base = config.get<string>('MIDTRANS_IS_PRODUCTION') === 'true' ? 'https://api.midtrans.com/v2' : 'https://api.sandbox.midtrans.com/v2';
 }
 get configured() {return !!this.key;}
 verify(payload: Record<string,unknown>): boolean {
  if(!this.configured || !['order_id','status_code','gross_amount','signature_key'].every(k=>typeof payload[k]==='string')) return false;
  const signature = String(payload.signature_key);
  if(!/^[0-9a-f]{128}$/i.test(signature)) return false;
  const expected = createHash('sha512').update(`${payload.order_id}${payload.status_code}${payload.gross_amount}${this.key}`).digest();
  return timingSafeEqual(expected,Buffer.from(signature,'hex'));
 }
 async charge(orderId:string,amount:number): Promise<GatewayStatus> {
  const existing = await this.status(orderId);
  if(existing) return existing;
  return (await this.request('/charge', {
   payment_type:'qris', transaction_details:{order_id:orderId,gross_amount:amount},
   qris:{acquirer:'gopay'}, custom_expiry:{expiry_duration:15,unit:'minute'},
  }))!;
 }
 status(orderId:string) {return this.request(`/${encodeURIComponent(orderId)}/status`);}
 private async request(path:string,body?:unknown): Promise<GatewayStatus|null> {
  if(!this.configured) throw new ServiceUnavailableException('Pembayaran belum dikonfigurasi.');
  try {
   const response = await fetch(this.base+path, {method:body?'POST':'GET',headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Basic '+Buffer.from(this.key+':').toString('base64')},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10_000)});
   const payload = await response.json() as GatewayStatus & {status_code?:string};
   if(!body && (response.status===404 || payload.status_code==='404')) return null;
   if(!response.ok || !['200','201','202'].includes(payload.status_code??'')) throw new Error('gateway unavailable');
   return payload;
  } catch { throw new ServiceUnavailableException('Gateway pembayaran belum bisa dihubungi. Coba cek status lagi.'); }
 }
}

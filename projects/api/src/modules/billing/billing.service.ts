import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Payment, Subscription, type BillingPlan, type User } from '../../database/entities/index.js';
import { UsageService } from '../usage/usage.service.js';
import { PaymentGateway, type GatewayStatus } from './payment-gateway.js';
export const BILLING_PRICES = {pro_monthly:29000,pro_yearly:249000} as const;
/** Clamp Jan 31 -> Feb 28 rather than overflowing into March. */
export function extendPeriod(from:Date, plan:BillingPlan): Date {
 const next=new Date(from); const day=next.getUTCDate();next.setUTCDate(1);
 next.setUTCMonth(next.getUTCMonth()+(plan==='pro_yearly'?12:1));
 const last=new Date(Date.UTC(next.getUTCFullYear(),next.getUTCMonth()+1,0)).getUTCDate();
 next.setUTCDate(Math.min(day,last));return next;
}
@Injectable()
export class BillingService {
 constructor(private readonly source:DataSource,private readonly usage:UsageService,private readonly gateway:PaymentGateway) {}
 async summary(user:User) {
  const subscription=await this.source.getRepository(Subscription).findOneBy({userId:user.id});
  if(subscription) subscription.status = subscription.currentPeriodEnd > new Date() ? 'active' : new Date(subscription.currentPeriodEnd.getTime()+3*86400000)>new Date()?'past_due':'expired';
  return {configured:this.gateway.configured,prices:BILLING_PRICES,subscription,usage:await this.usage.summary(user)};
 }
 async checkout(user:User,plan:BillingPlan,requestKey:string) {
  if(!this.gateway.configured) throw new ServiceUnavailableException('Pembayaran belum dikonfigurasi.');
  const payment=await this.usage.withUser(user.id,async(current,manager)=> {
   const repo=manager.getRepository(Payment);
   const previous=await repo.findOneBy({userId:current.id,requestKey});
   if(previous) {if(previous.plan!==plan) throw new ConflictException('Kunci checkout sudah dipakai untuk paket lain.');return previous;}
   const subscription=await manager.getRepository(Subscription).findOneBy({userId:current.id});
   return repo.save(repo.create({userId:current.id,requestKey,plan,amountIdr:subscription?.plan===plan?subscription.priceIdr:BILLING_PRICES[plan],gatewayOrderId:'satsy-'+randomUUID(),expiresAt:new Date(Date.now()+15*60000)}));
  });
  if(payment.status!=='pending') return payment;
  if(payment.expiresAt<=new Date()) return this.refresh(user.id,payment.id);
  if(payment.qrUrl) return payment;
  const status=await this.gateway.charge(payment.gatewayOrderId,payment.amountIdr);
  return this.apply(payment,status);
 }
 async history(userId:string) { return this.source.getRepository(Payment).find({where:{userId},order:{createdAt:'DESC'},take:50}); }
 async refresh(userId:string,id:string) {
  const payment=await this.source.getRepository(Payment).findOneBy({id,userId});
  if(!payment) throw new NotFoundException('Pembayaran tidak ditemukan.');
  const status=await this.gateway.status(payment.gatewayOrderId);
  return status?this.apply(payment,status):payment;
 }
 async webhook(payload:Record<string,unknown>) {
  if(!this.gateway.verify(payload)) throw new UnauthorizedException('Signature pembayaran tidak valid.');
  const payment=await this.source.getRepository(Payment).findOneBy({gatewayOrderId:String(payload.order_id)});
  if(!payment) throw new NotFoundException('Pembayaran tidak ditemukan.');
  // Verify remotely: the signature does not cover transaction_status.
  await this.refresh(payment.userId,payment.id);
  return {received:true};
 }
 private async apply(payment:Payment,status:GatewayStatus): Promise<Payment> {
  if(status.order_id!==payment.gatewayOrderId || !/^\d+(?:\.00)?$/.test(status.gross_amount) || Number(status.gross_amount)!==payment.amountIdr || status.currency!=='IDR' || status.payment_type!=='qris') throw new BadRequestException('Detail pembayaran tidak cocok.');
  return this.usage.withUser(payment.userId,async(user,manager)=> {
   const repo=manager.getRepository(Payment);
   const current=await repo.findOneByOrFail({id:payment.id,userId:user.id});
   if(current.paidAt) return current;
   if(status.transaction_status==='settlement' && (!status.fraud_status || status.fraud_status==='accept')) {
    const subscriptions=manager.getRepository(Subscription);
    const old=await subscriptions.findOneBy({userId:user.id});
    const now=new Date();
    const start=user.plan==='pro' && user.planExpiresAt && user.planExpiresAt>now?user.planExpiresAt:now;
    const end=extendPeriod(start,current.plan);
    const sub=await subscriptions.save(subscriptions.create({...(old??{}),userId:user.id,plan:current.plan,status:'active',priceIdr:current.amountIdr,currentPeriodStart:start,currentPeriodEnd:end}));
    await manager.update('users',{id:user.id},{plan:'pro',planExpiresAt:end});
    current.subscriptionId=sub.id;current.status='paid';current.paidAt=now;
   } else if(status.transaction_status==='expire') current.status='expired';
   else if(['deny','cancel','failure'].includes(status.transaction_status)) current.status='failed';
   const qr=status.actions?.find(action=>action.name==='generate-qr-code')?.url;
   if(qr && /^https:\/\//.test(qr)) current.qrUrl=qr;
   return repo.save(current);
  });
 }
}

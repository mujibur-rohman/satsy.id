export interface GatewayStatus {
 order_id: string; gross_amount: string; transaction_status: string;
 payment_type: string; currency: string; fraud_status?: string;
 actions?: {name:string;url:string}[];
}
export abstract class PaymentGateway {
 abstract get configured(): boolean;
 abstract charge(orderId: string, amount: number): Promise<GatewayStatus>;
 abstract status(orderId: string): Promise<GatewayStatus|null>;
 abstract verify(payload: Record<string,unknown>): boolean;
}

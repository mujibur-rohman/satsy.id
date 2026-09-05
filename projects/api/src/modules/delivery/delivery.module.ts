import { Module } from '@nestjs/common';
import { ChannelsModule } from '../channels/channels.module.js';
import { GatewayModule } from '../gateway/gateway.module.js';
import { MessagesModule } from '../messages/messages.module.js';
import { DeliveryService } from './delivery.service.js';

@Module({
  imports: [GatewayModule, ChannelsModule, MessagesModule],
  providers: [DeliveryService],
  exports: [DeliveryService],
})
export class DeliveryModule {}

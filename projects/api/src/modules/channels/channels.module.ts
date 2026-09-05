import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChannelLink, ChannelLinkCode } from '../../database/entities/index.js';
import { ChannelLinkCodesRepository } from './channel-link-codes.repository.js';
import { ChannelLinksRepository } from './channel-links.repository.js';
import { ChannelLinkingService } from './channel-linking.service.js';
import { ChannelsController } from './channels.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([ChannelLink, ChannelLinkCode])],
  controllers: [ChannelsController],
  providers: [
    ChannelLinkingService,
    ChannelLinksRepository,
    ChannelLinkCodesRepository,
  ],
  // The gateway process resolves this service out of the same container.
  exports: [ChannelLinkingService],
})
export class ChannelsModule {}

import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { ChannelLinkingService } from './channel-linking.service.js';
import { toChannelLinkDto } from './channel-presenter.js';
import {
  ChannelLinkDto,
  TelegramLinkOfferDto,
  WhatsAppLinkOfferDto,
} from './dto/channel-link.dto.js';

@ApiTags('channels')
@ApiCookieAuth('session')
@Controller('channels')
export class ChannelsController {
  constructor(private readonly linking: ChannelLinkingService) {}

  @Get()
  @ApiOperation({ summary: 'Channels linked to this account' })
  @ApiOkResponse({ type: [ChannelLinkDto] })
  async list(@CurrentUser() user: User): Promise<ChannelLinkDto[]> {
    const links = await this.linking.listChannels(user.id);

    return links.map(toChannelLinkDto);
  }

  @Post('telegram/link-code')
  @ApiOperation({
    summary: 'A single-use deep link that binds Telegram to this account',
  })
  @ApiOkResponse({ type: TelegramLinkOfferDto })
  async linkTelegram(@CurrentUser() user: User): Promise<TelegramLinkOfferDto> {
    const offer = await this.linking.offerTelegram(user.id);

    return { ...offer, expiresAt: offer.expiresAt.toISOString() };
  }

  @Post('whatsapp/link-code')
  @ApiOperation({ summary: 'A code to send to the satsy WhatsApp number' })
  @ApiOkResponse({ type: WhatsAppLinkOfferDto })
  @ApiForbiddenResponse({ description: 'WhatsApp is available from Small' })
  @ApiServiceUnavailableResponse({
    description: 'No pool number is available right now',
  })
  async linkWhatsApp(@CurrentUser() user: User): Promise<WhatsAppLinkOfferDto> {
    const offer = await this.linking.offerWhatsApp(user);

    return { ...offer, expiresAt: offer.expiresAt.toISOString() };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Unlink a channel' })
  @ApiNoContentResponse()
  unlink(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.linking.unlink(user.id, id);
  }
}

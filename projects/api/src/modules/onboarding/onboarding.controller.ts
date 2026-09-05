import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Post,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import {
  ChannelSelectionDto,
  ChooseChannelsDto,
  ChoosePlanDto,
  OnboardingStateDto,
  ProactiveConsentDto,
  SurveyDto,
} from './dto/onboarding.dto.js';
import { OnboardingService } from './onboarding.service.js';

@ApiTags('onboarding')
@ApiCookieAuth('session')
@Controller('onboarding')
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingService) {}

  @Get()
  @ApiOperation({
    summary: 'How far onboarding got — a closed tab resumes from here',
  })
  @ApiOkResponse({ type: OnboardingStateDto })
  state(@CurrentUser() user: User): Promise<OnboardingStateDto> {
    return this.onboarding.state(user);
  }

  @Post('survey')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Answer or skip the two onboarding questions' })
  @ApiNoContentResponse()
  survey(@CurrentUser() user: User, @Body() body: SurveyDto): Promise<void> {
    return this.onboarding.saveSurvey(user, body);
  }

  @Post('plan')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Start on free, or start the 7-day trial' })
  @ApiNoContentResponse()
  plan(@CurrentUser() user: User, @Body() body: ChoosePlanDto): Promise<void> {
    return this.onboarding.choosePlan(user, body);
  }

  @Post('proactive')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Turn proactive messages on or off — recorded in the audit log',
  })
  @ApiNoContentResponse()
  proactive(
    @CurrentUser() user: User,
    @Body() body: ProactiveConsentDto,
    @Ip() ip: string,
  ): Promise<void> {
    return this.onboarding.setProactiveConsent(user, body, ip);
  }

  @Post('channels')
  @ApiOperation({
    summary: 'Pick the channels, and get what is needed to link them',
  })
  @ApiCreatedResponse({ type: ChannelSelectionDto })
  channels(
    @CurrentUser() user: User,
    @Body() body: ChooseChannelsDto,
  ): Promise<ChannelSelectionDto> {
    return this.onboarding.chooseChannels(user, body);
  }
}

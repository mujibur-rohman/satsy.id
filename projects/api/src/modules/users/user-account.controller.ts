import { Body, Controller, Patch } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import {
  UpdateUserAccountDto,
  UserAccountDto,
} from './dto/user-account.dto.js';
import { UserAccountService } from './user-account.service.js';

@ApiTags('users')
@ApiCookieAuth('session')
@Controller('users/account')
export class UserAccountController {
  constructor(private readonly account: UserAccountService) {}

  @Patch()
  @ApiOperation({ summary: 'Update the editable account profile' })
  @ApiOkResponse({ type: UserAccountDto })
  update(
    @CurrentUser() user: User,
    @Body() body: UpdateUserAccountDto,
  ): Promise<UserAccountDto> {
    return this.account.update(user, body);
  }
}

import {
  Controller,
  Get,
  Patch,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { UsersService } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

// ==========================================
// 1. Tag: Currency (Ví tiền của người chơi)
// ==========================================
@ApiTags('Currency')
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth('jwt')
export class WalletController {
  constructor(private readonly usersService: UsersService) {}

  // GET /api/users/me/wallet (Role: User)
  @Get('me/wallet')
  @Roles('user', 'admin')
  @ApiOperation({
    summary: 'Get Player Wallet',
    description: 'Automatically retrieves Coins & Gems balance from current authenticated user token',
  })
  @ApiResponse({ status: 200, description: 'Get wallet successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getMyWallet(@CurrentUser() user: any) {
    return this.usersService.getMyWallet(user.userId);
  }
}

// ==========================================
// 2. Tag: User (Hồ sơ người chơi & Quản trị)
// ==========================================
@ApiTags('User')
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth('jwt')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // 2.1 GET /api/users/me (Role: User, Admin) - TỰ ĐỘNG XEM CỦA CHÍNH MÌNH
  @Get('me')
  @Roles('user', 'admin')
  @ApiOperation({
    summary: 'Get My Profile',
    description:
      'Reads user profile from authenticated token, without requiring userId parameter',
  })
  @ApiResponse({ status: 200, description: 'Get personal profile successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getMyProfile(@CurrentUser() user: any) {
    return this.usersService.getMyProfile(user.userId);
  }


  // 2.3 PATCH /api/users/{userId} (Role: User) - CẬP NHẬT THEO USERID
  @Patch(':userId')
  @Roles('user', 'admin')
  @ApiOperation({
    summary: 'Update My Profile',
    description: 'Update player profile by UUID (only owner or admin allowed)',
  })
  @ApiParam({ name: 'userId', description: 'Player UUID' })
  @ApiResponse({ status: 200, description: 'Updated successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden to edit another user profile' })
  @ApiResponse({ status: 404, description: 'Player not found' })
  updateProfile(
    @Param('userId') userId: string,
    @CurrentUser() user: any,
    @Body() updateUserDto: UpdateUserDto,
  ) {
    return this.usersService.updateProfile(userId, user, updateUserDto);
  }
}

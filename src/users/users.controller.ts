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
    summary: 'Lấy số dư ví tiền của người chơi (Get Player Wallet)',
    description: 'Tự động lấy số dư Coins & Gems từ token của người chơi đang đăng nhập',
  })
  @ApiResponse({ status: 200, description: 'Lấy thông tin ví thành công' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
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
    summary: 'Xem hồ sơ của chính mình (Get My Profile)',
    description:
      'Tự động đọc thông tin từ Token của người chơi đang đăng nhập, KHÔNG CẦN nhập userId!',
  })
  @ApiResponse({ status: 200, description: 'Lấy hồ sơ cá nhân thành công' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  getMyProfile(@CurrentUser() user: any) {
    return this.usersService.getMyProfile(user.userId);
  }


  // 2.3 PATCH /api/users/{userId} (Role: User) - CẬP NHẬT THEO USERID
  @Patch(':userId')
  @Roles('user', 'admin')
  @ApiOperation({
    summary: 'Cập nhật Profile người chơi (Update My Profile)',
    description: 'Cập nhật hồ sơ người chơi theo UUID (chỉ chính chủ mới được sửa)',
  })
  @ApiParam({ name: 'userId', description: 'UUID của người chơi' })
  @ApiResponse({ status: 200, description: 'Cập nhật thành công' })
  @ApiResponse({ status: 403, description: 'Không có quyền sửa hồ sơ người khác' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy người chơi' })
  updateProfile(
    @Param('userId') userId: string,
    @CurrentUser() user: any,
    @Body() updateUserDto: UpdateUserDto,
  ) {
    return this.usersService.updateProfile(userId, user, updateUserDto);
  }
}

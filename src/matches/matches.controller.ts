import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { MatchesService } from './matches.service';
import { CreateMatchDto } from './dto/create-match.dto';
import { SubmitMatchResultDto } from './dto/submit-match-result.dto';
import { RecordCompletedMatchDto } from './dto/record-completed-match.dto';
import { ServerOrJwtAuthGuard } from '../auth/guards/server-or-jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@ApiTags('Match')
@Controller('matches')
@UseGuards(ServerOrJwtAuthGuard, RolesGuard)
@ApiBearerAuth('jwt')
export class MatchesController {
  constructor(private readonly matchesService: MatchesService) {}

  // =========================================================================
  // Ghi nhận toàn bộ kết quả trận đấu khi kết thúc (Game Server hoặc Client)
  // =========================================================================
  @Post('record')
  @Roles('game_server', 'admin', 'user')
  @ApiOperation({
    summary: 'Ghi nhận toàn bộ kết quả trận đấu khi kết thúc (Record Match Result)',
    description: 'Dành cho Game Server hoặc Client lưu trận đấu kèm rank, điểm số và tự động cộng coin thưởng',
  })
  @ApiResponse({ status: 201, description: 'Lưu trận đấu thành công' })
  @ApiResponse({ status: 400, description: 'Dữ liệu không hợp lệ' })
  recordCompletedMatch(@Body() dto: RecordCompletedMatchDto) {
    return this.matchesService.recordCompletedMatch(dto);
  }

  // =========================================================================
  // 1. POST /api/matches - Tạo trận đấu mới (Game Server)
  // =========================================================================
  @Post()
  @Roles('game_server', 'admin')
  @ApiOperation({
    summary: 'Tạo bản ghi trận đấu mới (Create Match Record)',
    description: 'Dành cho Game Server hoặc Admin khởi tạo trận đấu và ghi nhận danh sách người chơi tham gia',
  })
  @ApiResponse({ status: 201, description: 'Tạo trận đấu thành công' })
  @ApiResponse({ status: 400, description: 'Dữ liệu không hợp lệ' })
  @ApiResponse({ status: 404, description: 'Server hoặc Map không tồn tại' })
  createMatch(@Body() dto: CreateMatchDto) {
    return this.matchesService.createMatch(dto);
  }

  // =========================================================================
  // 2. GET /api/matches/history - Xem lịch sử đấu của người chơi (đặt trước :matchId)
  // =========================================================================
  @Get('history')
  @Roles('user', 'admin', 'game_server')
  @ApiOperation({
    summary: 'Lấy lịch sử đấu của người chơi (Get Match History)',
    description: 'Trả về danh sách các trận đấu đã tham gia kèm rank, điểm số và coin thưởng',
  })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiResponse({ status: 200, description: 'Lấy lịch sử đấu thành công' })
  getMatchHistory(
    @CurrentUser() user: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.matchesService.getMatchHistory(
      user.userId,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
    );
  }

  // =========================================================================
  // 3. POST /api/matches/{matchId}/result - Nộp kết quả trận đấu (Game Server)
  // =========================================================================
  @Post(':matchId/result')
  @Roles('game_server', 'admin')
  @ApiOperation({
    summary: 'Nộp kết quả trận đấu và phát thưởng (Submit Match Result)',
    description: 'Game Server gửi kết quả kết thúc trận, tự động tính coin thưởng và cộng vào ví người chơi',
  })
  @ApiParam({ name: 'matchId', description: 'UUID của trận đấu' })
  @ApiResponse({ status: 200, description: 'Nộp kết quả và phát thưởng thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy trận đấu' })
  submitMatchResult(
    @Param('matchId') matchId: string,
    @Body() dto: SubmitMatchResultDto,
  ) {
    return this.matchesService.submitMatchResult(matchId, dto);
  }

  // =========================================================================
  // 4. GET /api/matches/{matchId} - Chi tiết một trận đấu
  // =========================================================================
  @Get(':matchId')
  @Roles('user', 'admin', 'game_server')
  @ApiOperation({
    summary: 'Xem chi tiết trận đấu (Get Match Detail)',
    description: 'Xem thông tin phòng, map, server và bảng xếp hạng / điểm số chi tiết của tất cả người chơi',
  })
  @ApiParam({ name: 'matchId', description: 'UUID của trận đấu' })
  @ApiResponse({ status: 200, description: 'Lấy chi tiết trận đấu thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy trận đấu' })
  getMatchDetail(@Param('matchId') matchId: string) {
    return this.matchesService.getMatchDetail(matchId);
  }
}

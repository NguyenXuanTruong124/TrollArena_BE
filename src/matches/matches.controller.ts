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
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('Match')
@Controller('matches')
@UseGuards(ServerOrJwtAuthGuard, RolesGuard)
@ApiBearerAuth('jwt')
export class MatchesController {
  constructor(private readonly matchesService: MatchesService) {}

  // =========================================================================
  // Lấy cấu hình phần thưởng coin theo thứ hạng (Đọc động từ file .env)
  // =========================================================================
  @Public()
  @Get('rewards-config')
  @ApiOperation({
    summary: 'Get Match Rewards Configuration',
    description: 'Returns coin reward amounts for Rank 1, 2, 3 and default from .env file',
  })
  @ApiResponse({ status: 200, description: 'Get rewards config successfully' })
  getRewardsConfig() {
    return this.matchesService.getRewardsConfig();
  }

  // =========================================================================
  // Ghi nhận toàn bộ kết quả trận đấu khi kết thúc (Game Server hoặc Client)
  // =========================================================================
  @Post('record')
  @Roles('game_server', 'admin', 'user')
  @ApiOperation({
    summary: 'Record Match Result',
    description: 'Game Server or Client saves match result with rank, score and automatic reward coins',
  })
  @ApiResponse({ status: 201, description: 'Saved match successfully' })
  @ApiResponse({ status: 400, description: 'Invalid data' })
  recordCompletedMatch(@Body() dto: RecordCompletedMatchDto) {
    return this.matchesService.recordCompletedMatch(dto);
  }

  // =========================================================================
  // Đánh dấu người chơi bắt đầu vào trận (Host / Client / Server)
  // =========================================================================
  @Post('start')
  @Roles('game_server', 'admin', 'user')
  @ApiOperation({
    summary: 'Set Players In Match',
    description: 'Marks players as currently in a match to prevent logins from other devices',
  })
  setPlayersInMatch(@Body() body: { userIds: string[] }) {
    return this.matchesService.setPlayersInMatch(body.userIds || []);
  }

  // =========================================================================
  // Giải phóng người chơi khi thoát trận hoặc hủy phòng
  // =========================================================================
  @Post('clear')
  @Roles('game_server', 'admin', 'user')
  @ApiOperation({
    summary: 'Clear Players In Match',
    description: 'Clears in-match status when match cancels or player leaves',
  })
  clearPlayersInMatch(@Body() body: { userIds: string[] }) {
    return this.matchesService.clearPlayersInMatch(body.userIds || []);
  }

  // =========================================================================
  // 1. POST /api/matches - Tạo trận đấu mới (Game Server)
  // =========================================================================
  @Post()
  @Roles('game_server', 'admin')
  @ApiOperation({
    summary: 'Create Match Record',
    description: 'Game Server or Admin initializes match and records participating players',
  })
  @ApiResponse({ status: 201, description: 'Match created successfully' })
  @ApiResponse({ status: 400, description: 'Invalid data' })
  @ApiResponse({ status: 404, description: 'Server or Map not found' })
  createMatch(@Body() dto: CreateMatchDto) {
    return this.matchesService.createMatch(dto);
  }

  // =========================================================================
  // 2. GET /api/matches/history - Xem lịch sử đấu của người chơi (đặt trước :matchId)
  // =========================================================================
  @Get('history')
  @Roles('user', 'admin', 'game_server')
  @ApiOperation({
    summary: 'Get Match History',
    description: 'Returns list of played matches with rank, score and coin rewards',
  })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiResponse({ status: 200, description: 'Get match history successfully' })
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
    summary: 'Submit Match Result & Distribute Rewards',
    description: 'Game Server submits match conclusion, calculates coin rewards and credits user wallets',
  })
  @ApiParam({ name: 'matchId', description: 'Match UUID' })
  @ApiResponse({ status: 200, description: 'Match result submitted and rewards distributed successfully' })
  @ApiResponse({ status: 404, description: 'Match not found' })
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

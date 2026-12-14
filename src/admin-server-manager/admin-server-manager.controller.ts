import {
  Body,
  Controller,
  Get,
  Headers,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiProduces,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { AdminServerManagerService } from './admin-server-manager.service';
import { ManagerJobDto } from './manager-job.dto';

type AdminRequest = Request & { user: { userId: string } };

@ApiTags('Admin Server Manager')
@ApiBearerAuth('jwt')
@ApiResponse({ status: 401, description: 'Sign-in required' })
@ApiResponse({ status: 403, description: 'Administrator access required' })
@Controller('admin/server-manager')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminServerManagerController {
  private readonly logger = new Logger('AdminServerManager');
  constructor(
    @Inject(AdminServerManagerService)
    private readonly manager: AdminServerManagerService,
  ) {}

  @Get('overview')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Get VM status, active rooms, deployed versions and client builds',
  })
  overview(@Headers('x-trollarena-manager-hop') hop?: string) {
    this.manager.assertNotForwarded(hop);
    return this.manager.overview();
  }

  @Get('jobs/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Get job progress and sanitized worker logs' })
  job(
    @Param('id') id: string,
    @Headers('x-trollarena-manager-hop') hop?: string,
  ) {
    this.manager.assertNotForwarded(hop);
    return this.manager.job(id);
  }

  @Post('jobs')
  @HttpCode(HttpStatus.ACCEPTED)
  @Header('Cache-Control', 'no-store')
  @ApiBody({ type: ManagerJobDto })
  @ApiOperation({
    summary: 'Queue a management job on the VM',
    description:
      'Returns a job id. Poll GET jobs/:id. SaveEnv saves configuration; deploy separately to apply it.',
  })
  async submit(@Body() body: ManagerJobDto, @Req() req: AdminRequest) {
    this.manager.assertNotForwarded(req.get('x-trollarena-manager-hop'));
    const result = await this.manager.submit(body);
    this.logger.log(
      JSON.stringify({
        event: 'manager-job-request',
        userId: req.user.userId,
        target: body.target,
        action: body.action,
        jobId: result.id,
      }),
    );
    return result;
  }

  @Post('rooms/:id/close')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Close a room on the VM' })
  async closeRoom(@Param('id') id: string, @Req() req: AdminRequest) {
    this.manager.assertNotForwarded(req.get('x-trollarena-manager-hop'));
    const result = await this.manager.closeRoom(id);
    this.logger.log(
      JSON.stringify({
        event: 'manager-room-close',
        userId: req.user.userId,
        roomId: id,
      }),
    );
    return result;
  }

  @Get('env')
  @Header('Cache-Control', 'no-store')
  @ApiQuery({ name: 'app', enum: ['BE', 'FE'] })
  @ApiOperation({
    summary: 'Read saved BE/FE environment configuration (admin-only)',
  })
  environment(
    @Query('app') app: string,
    @Headers('x-trollarena-manager-hop') hop?: string,
  ) {
    this.manager.assertNotForwarded(hop);
    return this.manager.environment(app);
  }

  @Get('client-builds/:id/download')
  @Header('Cache-Control', 'no-store')
  @ApiProduces('application/zip')
  @ApiOperation({
    summary: 'Stream a verified Windows Release ZIP from the VM',
  })
  async download(
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
    @Headers('x-trollarena-manager-hop') hop?: string,
  ) {
    this.manager.assertNotForwarded(hop);
    const file = await this.manager.download(id);
    res.once('close', () => file.getStream().destroy());
    return file;
  }
}

import { Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { BackgroundJobsService } from './background-jobs.service';

@ApiTags('Admin Background Jobs')
@ApiBearerAuth('BearerAuth')
@Controller('api/v1/admin/jobs')
export class JobsController {
  constructor(private readonly backgroundJobsService: BackgroundJobsService) {}

  @Get('status')
  @Roles('admin')
  @ApiOperation({
    summary: 'Inspect durable AI sync and NotificationOutbox queue depth & dead-letters',
  })
  getQueueStatus() {
    return this.backgroundJobsService.getQueueHealthSummary();
  }

  @Post('process')
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Execute one durable batch pass across due AI sync and outbox jobs' })
  processNow() {
    return this.backgroundJobsService.runBatchOnce();
  }
}

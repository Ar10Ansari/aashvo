import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { BackgroundJobsService } from './background-jobs.service';
import { JobsController } from './jobs.controller';

@Global()
@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [JobsController],
  providers: [BackgroundJobsService],
  exports: [BackgroundJobsService],
})
export class JobsModule {}

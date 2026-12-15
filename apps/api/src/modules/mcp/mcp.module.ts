import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { AiModule } from '../ai/ai.module';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { ConnectModule } from '../connect/connect.module';
import { FamilyStaysModule } from '../family-stays/family-stays.module';
import { InquiriesModule } from '../inquiries/inquiries.module';
import { PropertiesModule } from '../properties/properties.module';
import { SavedModule } from '../saved/saved.module';
import { McpController } from './mcp.controller';
import { McpService } from './mcp.service';

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    AuthModule,
    PropertiesModule,
    FamilyStaysModule,
    ConnectModule,
    SavedModule,
    InquiriesModule,
    AiModule,
  ],
  controllers: [McpController],
  providers: [McpService],
  exports: [McpService],
})
export class McpModule {}

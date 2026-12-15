import type {
  AiApprovalDecisionResponse,
  AiListingAnalyzeResponse,
  AiMetricsOverviewResponse,
  AiSearchResponse,
  AiSupportCopilotResponse,
} from '@aashvo/contracts';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { TurnstileAction } from '../../common/guards/turnstile.decorator';
import { TurnstileGuard } from '../../common/guards/turnstile.guard';
import type { RequestWithId } from '../../common/interceptors/request-id.interceptor';
import type { AuthenticatedUser } from '../users/users.types';
import { AiService } from './ai.service';
import {
  AiApprovalDecisionDto,
  AiIngestDto,
  AiListingAnalyzeDto,
  AiSearchDto,
} from './dto/ai.dto';

@ApiTags('AI & Search Intelligence')
@Controller('api/v1/ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Public()
  @Post('search')
  @UseGuards(TurnstileGuard)
  @TurnstileAction('ai_search', { skipAuthenticated: true })
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ask Aashvo AI: hybrid pgvector RAG search across verified listings & policies' })
  @ApiResponse({ status: 200, description: 'Grounded AI answer with verified property/policy citations' })
  async search(
    @CurrentUser() user: AuthenticatedUser | null,
    @Body() dto: AiSearchDto,
    @Req() req: RequestWithId,
  ): Promise<AiSearchResponse> {
    return this.aiService.search(dto, user ?? null, {
      ipAddress: req.ip,
      requestId: req.requestId,
    });
  }

  @Post('ingest')
  @Roles('admin')
  @ApiBearerAuth('BearerAuth')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Trigger incremental AI knowledge ingestion (Admin/Staff only)' })
  async ingest(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AiIngestDto,
    @Req() req: RequestWithId,
  ) {
    return this.aiService.ingest(dto, user, {
      ipAddress: req.ip,
      requestId: req.requestId,
    });
  }

  @Post('listings/analyze')
  @Roles('owner', 'broker', 'admin', 'renter')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiBearerAuth('BearerAuth')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Extract structured listing attributes & photo tags with HITL approval ledger' })
  async analyzeListing(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AiListingAnalyzeDto,
    @Req() req: RequestWithId,
  ): Promise<AiListingAnalyzeResponse> {
    return this.aiService.analyzeListing(dto, user, {
      ipAddress: req.ip,
      requestId: req.requestId,
    });
  }

  @Post('listings/proposals/:id/decision')
  @Roles('owner', 'broker', 'admin', 'renter')
  @ApiBearerAuth('BearerAuth')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve or reject a pending AI listing draft proposal (owner/admin only)' })
  async decideListingProposal(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AiApprovalDecisionDto,
    @Req() req: RequestWithId,
  ): Promise<AiApprovalDecisionResponse> {
    return this.aiService.decideListingProposal(id, dto, user, {
      ipAddress: req.ip,
      requestId: req.requestId,
    });
  }

  @Post('support/tickets/:id/copilot')
  @Roles('admin')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiBearerAuth('BearerAuth')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Run LangGraph Support Copilot triage & policy-grounded draft (Admin/Staff only)' })
  async runSupportCopilot(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) ticketId: string,
    @Req() req: RequestWithId,
  ): Promise<AiSupportCopilotResponse> {
    return this.aiService.runSupportCopilot(ticketId, user, {
      ipAddress: req.ip,
      requestId: req.requestId,
    });
  }

  @Post('support/proposals/:id/decision')
  @Roles('admin')
  @ApiBearerAuth('BearerAuth')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve & send or reject a pending AI Support Copilot draft (Admin/Staff only)' })
  async decideSupportProposal(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AiApprovalDecisionDto,
    @Req() req: RequestWithId,
  ): Promise<AiApprovalDecisionResponse> {
    return this.aiService.decideSupportProposal(id, dto, user, {
      ipAddress: req.ip,
      requestId: req.requestId,
    });
  }

  @Get('metrics/overview')
  @Roles('admin')
  @ApiBearerAuth('BearerAuth')
  @ApiOperation({ summary: 'Fetch AI latency, token cost, fallback & evaluation metrics (Admin only)' })
  async getMetricsOverview(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<AiMetricsOverviewResponse> {
    return this.aiService.getMetricsOverview(user, {
      ipAddress: req.ip,
      requestId: req.requestId,
    });
  }
}

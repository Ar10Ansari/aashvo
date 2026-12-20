import { ERROR_CODES } from '@aashvo/contracts';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import type { RequestWithId } from '../../common/interceptors/request-id.interceptor';
import type { AppConfig } from '../../infrastructure/config/env.schema';
import type { AuthenticatedUser } from '../users/users.types';
import { type JsonRpcRequest, McpService } from './mcp.service';

@ApiTags('TensorPass MCP & AI Discovery')
@Controller()
export class McpController {
  constructor(
    private readonly mcpService: McpService,
    private readonly configService: ConfigService<AppConfig, true>,
  ) {}

  private resolvePublicOrigin(req: Request): string {
    const configured = this.configService.get('API_PUBLIC_BASE_URL', { infer: true });
    if (configured) return configured.replace(/\/+$/, '');
    const proto = req.protocol || 'http';
    const host = req.get('host') || 'localhost:4000';
    return `${proto}://${host}`;
  }

  @Get('.well-known/ai-catalog.json')
  @Public()
  @ApiOperation({ summary: 'SEP-2127 AI Catalog discovering AASHVO MCP Server Card' })
  getAiCatalog(@Req() req: Request, @Res() res: Response): void {
    const catalog = this.mcpService.getAiCatalog(this.resolvePublicOrigin(req));
    res.setHeader('Content-Type', 'application/ai-catalog+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.status(HttpStatus.OK).json(catalog);
  }

  @Get('api/v1/mcp/card.json')
  @Public()
  @ApiOperation({ summary: 'MCP Server Card describing AASHVO Streamable HTTP endpoint' })
  getServerCard(@Req() req: Request, @Res() res: Response): void {
    const card = this.mcpService.getServerCard(this.resolvePublicOrigin(req));
    res.setHeader('Content-Type', 'application/mcp-server-card+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.status(HttpStatus.OK).json(card);
  }

  @Post('api/v1/mcp')
  @Public()
  @ApiOperation({
    summary: 'Streamable HTTP MCP endpoint for @tensorpass/aiconnect and MCP clients',
  })
  async handleMcpPost(
    @CurrentUser() caller: AuthenticatedUser | null,
    @Body() body: unknown,
    @Headers('authorization') authHeader: string | undefined,
    @Headers('mcp-session-id') sessionId: string | undefined,
    @Headers('mcp-method') mcpMethodHeader: string | undefined,
    @Req() req: RequestWithId,
    @Res() res: Response,
  ): Promise<void> {
    // Fail closed if caller supplied a Bearer token that failed verification or expired
    if (authHeader && authHeader.trim().length > 0 && !caller) {
      throw new UnauthorizedException({
        code: ERROR_CODES.UNAUTHORIZED,
        message: 'Bearer authentication token is invalid or expired.',
      });
    }

    if (!body || (typeof body !== 'object' && !Array.isArray(body))) {
      throw new BadRequestException('Invalid MCP JSON-RPC payload.');
    }

    const items: JsonRpcRequest[] = Array.isArray(body)
      ? (body as JsonRpcRequest[])
      : [body as JsonRpcRequest];
    if (items.length === 0 || items.length > 10) {
      throw new BadRequestException('MCP JSON-RPC batch size must be between 1 and 10.');
    }

    // Cross-check SEP-2243 Mcp-Method header when present on single JSON-RPC call
    if (
      !Array.isArray(body) &&
      mcpMethodHeader &&
      items[0]?.method &&
      mcpMethodHeader !== items[0].method
    ) {
      throw new BadRequestException('Mcp-Method header does not match JSON-RPC method.');
    }

    const isHandshake = items.some((item) => item?.method === 'initialize');
    if (!isHandshake && sessionId && !this.mcpService.hasSession(sessionId)) {
      res.status(HttpStatus.NOT_FOUND).json({
        jsonrpc: '2.0',
        id: items[0]?.id ?? null,
        error: { code: -32001, message: 'MCP session expired or not found.' },
      });
      return;
    }

    const responses = [];
    let createdSessionId: string | undefined;
    let negotiatedVersion: string | undefined;

    for (const item of items) {
      const outcome = await this.mcpService.handleJsonRpc(item, {
        caller: caller ?? null,
        ipAddress: req.ip ?? null,
        requestId: req.requestId ?? null,
        sessionId: sessionId ?? createdSessionId ?? null,
      });
      if (outcome.createdSession) {
        createdSessionId = outcome.createdSession.id;
        negotiatedVersion = outcome.createdSession.protocolVersion;
      }
      if (outcome.response) {
        responses.push(outcome.response);
      }
    }

    if (createdSessionId) {
      res.setHeader('mcp-session-id', createdSessionId);
    }
    if (negotiatedVersion) {
      res.setHeader('mcp-protocol-version', negotiatedVersion);
    }

    if (responses.length === 0) {
      res.status(HttpStatus.ACCEPTED).send();
      return;
    }

    res
      .status(HttpStatus.OK)
      .setHeader('Content-Type', 'application/json; charset=utf-8')
      .json(Array.isArray(body) ? responses : responses[0]);
  }

  @Delete('api/v1/mcp')
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Close active Streamable HTTP MCP session' })
  deleteMcpSession(@Headers('mcp-session-id') sessionId: string | undefined): void {
    if (sessionId) {
      this.mcpService.deleteSession(sessionId);
    }
  }
}

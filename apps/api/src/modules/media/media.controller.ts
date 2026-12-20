import { MEDIA_BUCKETS, type MediaBucket } from '@aashvo/contracts';
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Optional,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import type { RequestWithId } from '../../common/interceptors/request-id.interceptor';
import type { AuthenticatedUser } from '../users/users.types';
import { LocalStorageAdapter } from './adapters/local-storage.adapter';
import {
  ALL_ALLOWED_MIME_TYPES,
  ConfirmUploadDto,
  MAX_DOCUMENT_SIZE_BYTES,
  MediaAssetResponseDto,
  PresignedDownloadResponseDto,
  PresignedUploadDto,
  PresignedUploadResponseDto,
} from './dto/media.dto';
import { MediaService } from './media.service';

async function readRawRequestBuffer(req: Request, maxBytes: number): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > maxBytes) {
      throw new PayloadTooLargeException('Uploaded file exceeds maximum permitted size.');
    }
    return req.body;
  }

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new PayloadTooLargeException('Uploaded file exceeds maximum permitted size.'));
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', (err) => reject(err));
  });
}

@ApiTags('Media & Storage')
@ApiBearerAuth('BearerAuth')
@Controller('api/v1/media')
export class MediaController {
  constructor(
    private readonly mediaService: MediaService,
    @Optional() private readonly localStorage?: LocalStorageAdapter,
  ) {}

  @Post('presigned-upload')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request a presigned upload URL for media or private document' })
  @ApiResponse({ status: 200, type: PresignedUploadResponseDto })
  @ApiResponse({ status: 400, description: 'Unsupported MIME type or file too large' })
  async requestPresignedUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PresignedUploadDto,
    @Req() req: RequestWithId,
  ): Promise<PresignedUploadResponseDto> {
    return this.mediaService.requestPresignedUpload(user.id, user.role, dto, {
      ipAddress: req.ip,
      requestId: req.requestId,
    });
  }

  @Post('confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm completed upload and transition asset to verified status' })
  @ApiResponse({ status: 200, type: MediaAssetResponseDto })
  @ApiResponse({ status: 404, description: 'Media asset not found' })
  @ApiResponse({ status: 403, description: 'Not authorized to confirm this asset' })
  async confirmUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ConfirmUploadDto,
    @Req() req: RequestWithId,
  ): Promise<MediaAssetResponseDto> {
    return this.mediaService.confirmUpload(user.id, user.role, dto, {
      ipAddress: req.ip,
      requestId: req.requestId,
    });
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Generate a short-lived presigned download URL for private document' })
  @ApiResponse({ status: 200, type: PresignedDownloadResponseDto })
  @ApiResponse({ status: 404, description: 'Media asset not found' })
  @ApiResponse({ status: 403, description: 'Forbidden: Access to private document denied' })
  async getPrivateDownloadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: RequestWithId,
  ): Promise<PresignedDownloadResponseDto> {
    return this.mediaService.getPrivateDownloadUrl(user.id, user.role, id, {
      ipAddress: req.ip,
      requestId: req.requestId,
    });
  }

  @Put('local-upload/:bucket/:encodedKey')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Signed local storage upload target when STORAGE_PROVIDER=local' })
  async uploadLocalObject(
    @Param('bucket', new ParseEnumPipe(MEDIA_BUCKETS)) bucket: MediaBucket,
    @Param('encodedKey') encodedKey: string,
    @Query('exp') exp: string,
    @Query('sig') sig: string,
    @Query('ct') queryContentType: string | undefined,
    @Req() req: Request,
  ): Promise<{ success: boolean; sizeBytes: number }> {
    if (!this.localStorage || !exp || !sig) {
      throw new ForbiddenException('Signed upload parameters missing or local storage disabled.');
    }

    const contentTypeHeader = req.headers['content-type'];
    const rawMime = (Array.isArray(contentTypeHeader) ? contentTypeHeader[0] : contentTypeHeader) || queryContentType || '';
    const contentType = rawMime.split(';')[0]?.trim().toLowerCase() ?? '';
    if (!(ALL_ALLOWED_MIME_TYPES as readonly string[]).includes(contentType)) {
      throw new BadRequestException('Unsupported media content type.');
    }

    const buffer = await readRawRequestBuffer(req, MAX_DOCUMENT_SIZE_BYTES);
    if (buffer.length === 0) {
      throw new BadRequestException('Uploaded file cannot be empty.');
    }

    const key = decodeURIComponent(encodedKey);
    try {
      await this.localStorage.writeUploadedObject({
        bucket,
        key,
        contentType,
        exp,
        sig,
        body: buffer,
      });
    } catch (err) {
      throw new ForbiddenException(err instanceof Error ? err.message : 'Upload rejected.');
    }

    return { success: true, sizeBytes: buffer.length };
  }

  @Get('public-media/:bucket/:encodedKey')
  @Public()
  @ApiOperation({ summary: 'Serve verified public media asset when STORAGE_PROVIDER=local' })
  async getLocalPublicMedia(
    @Param('bucket', new ParseEnumPipe(MEDIA_BUCKETS)) bucket: MediaBucket,
    @Param('encodedKey') encodedKey: string,
    @Res() res: Response,
  ): Promise<void> {
    if (!this.localStorage) {
      throw new NotFoundException('Local media storage unavailable.');
    }

    const key = decodeURIComponent(encodedKey);
    const obj = await this.localStorage.readPublicObject(bucket, key);
    if (!obj) {
      throw new NotFoundException('Media object not found.');
    }

    res.setHeader('Content-Type', obj.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(obj.data);
  }

  @Get('private-download/:bucket/:encodedKey')
  @Public()
  @ApiOperation({ summary: 'Serve short-lived HMAC-signed private document when STORAGE_PROVIDER=local' })
  async downloadLocalPrivateMedia(
    @Param('bucket', new ParseEnumPipe(MEDIA_BUCKETS)) bucket: MediaBucket,
    @Param('encodedKey') encodedKey: string,
    @Query('exp') exp: string,
    @Query('sig') sig: string,
    @Res() res: Response,
  ): Promise<void> {
    if (!this.localStorage || !exp || !sig) {
      throw new ForbiddenException('Signed download authorization missing.');
    }

    const key = decodeURIComponent(encodedKey);
    let obj;
    try {
      obj = await this.localStorage.readPrivateObject(bucket, key, exp, sig);
    } catch (err) {
      throw new ForbiddenException(err instanceof Error ? err.message : 'Download unauthorized.');
    }

    if (!obj) {
      throw new NotFoundException('Private media object not found.');
    }

    res.setHeader('Content-Type', obj.contentType);
    res.setHeader('Content-Disposition', 'attachment');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(obj.data);
  }
}

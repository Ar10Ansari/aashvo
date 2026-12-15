import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { RequestWithId } from '../../common/interceptors/request-id.interceptor';
import type { AuthenticatedUser } from '../users/users.types';
import {
  PhoneOtpRequestDto,
  PhoneOtpRequestResponseDto,
  PhoneOtpVerifyDto,
  PhoneOtpVerifyResponseDto,
} from './dto/auth.dto';
import { PhoneOtpService } from './services/phone-otp.service';

@ApiTags('Authentication & Sessions')
@ApiBearerAuth('BearerAuth')
@Controller('api/v1/auth/phone-otp')
export class PhoneOtpController {
  constructor(private readonly phoneOtpService: PhoneOtpService) {}

  @Post('request')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 900000 } })
  @ApiOperation({ summary: 'Dispatch server-generated 6-digit SMS OTP challenge' })
  @ApiResponse({ status: 200, type: PhoneOtpRequestResponseDto })
  @ApiResponse({ status: 429, description: 'Resend cooldown or hourly quota exceeded' })
  @ApiResponse({ status: 503, description: 'SMS provider not configured or unavailable' })
  async requestOtp(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PhoneOtpRequestDto,
    @Req() request: RequestWithId,
  ): Promise<PhoneOtpRequestResponseDto> {
    return this.phoneOtpService.requestOtp(user.id, user.role, dto.phoneNumber, {
      ipAddress: request.ip,
      requestId: request.requestId,
    });
  }

  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 900000 } })
  @ApiOperation({ summary: 'Verify server-issued Phone OTP and mark user phone verified' })
  @ApiResponse({ status: 200, type: PhoneOtpVerifyResponseDto })
  @ApiResponse({ status: 401, description: 'Invalid or expired OTP' })
  @ApiResponse({ status: 429, description: 'Maximum verification attempts exceeded' })
  async verifyOtp(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PhoneOtpVerifyDto,
    @Req() request: RequestWithId,
  ): Promise<PhoneOtpVerifyResponseDto> {
    return this.phoneOtpService.verifyOtp(user.id, user.role, dto.phoneNumber, dto.otpCode, {
      ipAddress: request.ip,
      requestId: request.requestId,
    });
  }
}

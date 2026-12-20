import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PhoneOtpController } from './phone-otp.controller';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import {
  GOOGLE_TOKEN_VERIFIER_PORT,
  GoogleTokenVerifierService,
} from './services/google-token-verifier.service';
import { JwtTokenService } from './services/jwt-token.service';
import {
  MAIL_DISPATCH_PORT,
  OutboxMailDispatchAdapter,
} from './services/mail-dispatch.port';
import { PasswordService } from './services/password.service';
import { PhoneOtpService } from './services/phone-otp.service';
import { RefreshSessionService } from './services/refresh-session.service';
import {
  HttpSmsDispatchAdapter,
  SMS_DISPATCH_PORT,
} from './services/sms-dispatch.port';

@Module({
  imports: [UsersModule],
  controllers: [AuthController, PhoneOtpController],
  providers: [
    AuthService,
    PasswordService,
    JwtTokenService,
    RefreshSessionService,
    PhoneOtpService,
    JwtAuthGuard,
    {
      provide: MAIL_DISPATCH_PORT,
      useClass: OutboxMailDispatchAdapter,
    },
    {
      provide: GOOGLE_TOKEN_VERIFIER_PORT,
      useClass: GoogleTokenVerifierService,
    },
    {
      provide: SMS_DISPATCH_PORT,
      useClass: HttpSmsDispatchAdapter,
    },
  ],
  exports: [
    JwtTokenService,
    RefreshSessionService,
    PhoneOtpService,
    JwtAuthGuard,
    UsersModule,
    GOOGLE_TOKEN_VERIFIER_PORT,
    SMS_DISPATCH_PORT,
  ],
})
export class AuthModule {}


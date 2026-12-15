import {
  SAFETY_REPORT_STATUSES,
  TICKET_PRIORITIES,
  TICKET_SENDER_ROLES,
  TICKET_STATUSES,
  type SafetyReportStatus,
  type SupportTicketView,
  type TicketMessageView,
  type TicketPriority,
  type TicketSenderRole,
  type TicketStatus,
} from '@aashvo/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateSupportTicketDto {
  @ApiProperty({ example: 'payment_issue' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  category!: string;

  @ApiProperty({ example: 'Payment receipt not confirmed by landlord' })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  subject!: string;

  @ApiProperty({ example: 'I transferred rent via UPI yesterday but landlord has not confirmed it.' })
  @IsString()
  @MinLength(5)
  @MaxLength(5000)
  description!: string;

  @ApiPropertyOptional({ enum: TICKET_PRIORITIES, example: 'medium' })
  @IsOptional()
  @IsIn(TICKET_PRIORITIES)
  priority?: TicketPriority;

  @ApiPropertyOptional({ example: 'b0f443b2-70b8-4e31-8f92-9111812837f4' })
  @IsOptional()
  @IsUUID('4')
  referenceListingId?: string;

  @ApiPropertyOptional({ example: '85e0bf54-8c08-4177-bb89-53b0a2bfce70' })
  @IsOptional()
  @IsUUID('4')
  referenceUserId?: string;

  @ApiPropertyOptional({ type: [String], example: ['https://storage.aashvo.com/support/txn.pdf'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { each: true })
  @MaxLength(1024, { each: true })
  attachments?: string[];
}

export class GuestSupportTicketDto {
  @ApiProperty({ example: 'Rahul Sharma' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  userName!: string;

  @ApiProperty({ example: 'rahul.sharma@example.com' })
  @IsEmail()
  @MaxLength(254)
  userEmail!: string;

  @ApiPropertyOptional({ example: '+919876543210' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  userPhone?: string;

  @ApiProperty({ example: 'general_inquiry' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  category!: string;

  @ApiProperty({ example: 'Inquiry regarding student booking verification' })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  subject!: string;

  @ApiProperty({ example: 'Hello, what documents are needed to verify student eligibility?' })
  @IsString()
  @MinLength(5)
  @MaxLength(5000)
  description!: string;

  @ApiPropertyOptional({ example: 'b0f443b2-70b8-4e31-8f92-9111812837f4' })
  @IsOptional()
  @IsUUID('4')
  referenceListingId?: string;

  @ApiPropertyOptional({ type: [String], example: [] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { each: true })
  @MaxLength(1024, { each: true })
  attachments?: string[];
}

export class CreateTicketMessageDto {
  @ApiProperty({ example: 'Thank you for looking into this, here is the updated receipt.' })
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  message!: string;

  @ApiPropertyOptional({ type: [String], example: [] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { each: true })
  @MaxLength(1024, { each: true })
  attachments?: string[];
}

export class UpdateTicketStatusDto {
  @ApiPropertyOptional({ enum: TICKET_STATUSES, example: 'resolved' })
  @IsOptional()
  @IsIn(TICKET_STATUSES)
  status?: TicketStatus;

  @ApiPropertyOptional({ enum: TICKET_PRIORITIES, example: 'high' })
  @IsOptional()
  @IsIn(TICKET_PRIORITIES)
  priority?: TicketPriority;

  @ApiPropertyOptional({ example: '85e0bf54-8c08-4177-bb89-53b0a2bfce70' })
  @IsOptional()
  @IsUUID('4')
  assignedTo?: string;
}

export class GuestTicketReplyDto {
  @ApiProperty({ example: 'ASH-TKT-A1B2C3D4' })
  @IsString()
  @MinLength(4)
  @MaxLength(32)
  ticketNumber!: string;

  @ApiProperty({ example: 'rahul.sharma@example.com' })
  @IsEmail()
  @MaxLength(254)
  userEmail!: string;

  @ApiPropertyOptional({ example: 'Rahul Sharma' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  senderName?: string;

  @ApiProperty({ example: 'Here is an update on my inquiry.' })
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  message!: string;
}

export class UpdateSafetyReportStatusDto {
  @ApiProperty({ enum: SAFETY_REPORT_STATUSES, example: 'resolved' })
  @IsIn(SAFETY_REPORT_STATUSES)
  status!: SafetyReportStatus;

  @ApiPropertyOptional({ example: 'Verified complaint and paused offending listing.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  adminNotes?: string;
}

export class TicketMessageResponseDto implements TicketMessageView {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  ticketId!: string;

  @ApiProperty({ nullable: true })
  senderId!: string | null;

  @ApiProperty()
  senderName!: string;

  @ApiProperty({ enum: TICKET_SENDER_ROLES })
  senderRole!: TicketSenderRole;

  @ApiProperty()
  message!: string;

  @ApiProperty({ type: [String] })
  attachments!: string[];

  @ApiProperty()
  createdAt!: string;
}

export class SupportTicketResponseDto implements SupportTicketView {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  ticketNumber!: string;

  @ApiProperty({ nullable: true })
  userId!: string | null;

  @ApiProperty()
  userEmail!: string;

  @ApiProperty()
  userName!: string;

  @ApiProperty({ nullable: true })
  userPhone!: string | null;

  @ApiProperty()
  category!: string;

  @ApiProperty()
  subject!: string;

  @ApiProperty()
  description!: string;

  @ApiProperty({ nullable: true })
  referenceListingId!: string | null;

  @ApiProperty({ nullable: true })
  referenceUserId!: string | null;

  @ApiProperty({ enum: TICKET_PRIORITIES })
  priority!: TicketPriority;

  @ApiProperty({ enum: TICKET_STATUSES })
  status!: TicketStatus;

  @ApiProperty({ nullable: true })
  assignedTo!: string | null;

  @ApiProperty({ type: [String] })
  attachments!: string[];

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;

  @ApiProperty({ nullable: true })
  resolvedAt!: string | null;

  @ApiPropertyOptional({ type: [TicketMessageResponseDto] })
  messages?: TicketMessageResponseDto[];
}

export class CreateSafetyReportDto {
  @ApiProperty({ enum: ['listing', 'flatmate', 'user'], example: 'listing' })
  @IsIn(['listing', 'flatmate', 'user'])
  targetType!: 'listing' | 'flatmate' | 'user';

  @ApiProperty({ example: 'b0f443b2-70b8-4e31-8f92-9111812837f4' })
  @IsUUID('4')
  targetId!: string;

  @ApiPropertyOptional({ example: 'Bright 2BHK in Indiranagar' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  targetTitle?: string;

  @ApiProperty({ example: 'scam_fraud' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  reasonCode!: string;

  @ApiProperty({ example: 'Host demanded advance payment before viewing.' })
  @IsString()
  @MinLength(5)
  @MaxLength(5000)
  details!: string;

  @ApiPropertyOptional({ example: 'user@example.com' })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  reporterEmail?: string;

  @ApiPropertyOptional({ example: 'Rahul S.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  reporterName?: string;
}

export class SafetyReportResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ nullable: true })
  reporterId!: string | null;

  @ApiProperty({ nullable: true })
  reporterEmail!: string | null;

  @ApiProperty()
  targetType!: string;

  @ApiProperty({ nullable: true })
  targetId!: string | null;

  @ApiProperty()
  targetTitle!: string;

  @ApiProperty()
  reasonCode!: string;

  @ApiProperty()
  details!: string;

  @ApiProperty({ nullable: true })
  evidenceUrl!: string | null;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  priority!: string;

  @ApiProperty({ nullable: true })
  adminNotes!: string | null;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty({ nullable: true })
  reviewedAt!: string | null;

  @ApiProperty({ nullable: true })
  reviewedBy!: string | null;
}



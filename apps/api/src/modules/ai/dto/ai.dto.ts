import {
  MEALS_OFFERED,
  PROPERTY_CATEGORIES,
  ROOM_TYPES,
  type MealsOffered,
  type PropertyCategory,
  type RoomType,
} from '@aashvo/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class AiSearchDto {
  @ApiProperty({ example: 'Furnished private room near DLF Phase 2 under 18000 with WiFi' })
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  query!: string;

  @ApiPropertyOptional({ example: 'Gurugram' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @ApiPropertyOptional({ example: 'DLF Phase 2' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  locality?: string;

  @ApiPropertyOptional({ enum: PROPERTY_CATEGORIES })
  @IsOptional()
  @IsIn(PROPERTY_CATEGORIES)
  category?: PropertyCategory;

  @ApiPropertyOptional({ enum: ROOM_TYPES })
  @IsOptional()
  @IsIn(ROOM_TYPES)
  roomType?: RoomType;

  @ApiPropertyOptional({ example: 20000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(500)
  @Max(500000)
  maxRent?: number;

  @ApiPropertyOptional({ enum: MEALS_OFFERED })
  @IsOptional()
  @IsIn(MEALS_OFFERED)
  mealsOffered?: MealsOffered;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  includePolicies?: boolean;

  @ApiPropertyOptional({ default: 5, minimum: 1, maximum: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  topK?: number;
}

export class AiIngestDto {
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  syncFromDb?: boolean;

  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  properties?: Array<Record<string, unknown>>;

  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  faqs?: Array<Record<string, unknown>>;
}

export class AiListingAnalyzeDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  propertyId?: string;

  @ApiProperty({ example: 'Fully furnished private room near Metro Gate 2, rent 18.5k, WiFi and AC included' })
  @IsString()
  @MinLength(10)
  @MaxLength(4000)
  rawNotes!: string;

  @ApiPropertyOptional({ type: [String], maxItems: 4 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsUrl({ protocols: ['https'], require_protocol: true }, { each: true })
  @MaxLength(1024, { each: true })
  imageUrls?: string[];

  @ApiPropertyOptional({ example: 'Gurugram' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  cityHint?: string;

  @ApiPropertyOptional({ example: 'Sector 43' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  localityHint?: string;
}

export class AiApprovalDecisionDto {
  @ApiProperty({ enum: ['approve', 'reject'] })
  @IsIn(['approve', 'reject'])
  decision!: 'approve' | 'reject';

  @ApiPropertyOptional({ example: 'Reviewed pricing and safety wording.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reviewNote?: string;

  @ApiPropertyOptional({ example: 'Updated moderator reply text.' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  editedReply?: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  editedUpdates?: Record<string, unknown>;
}

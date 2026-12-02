import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  CLEANLINESS_LEVELS,
  FLATMATE_INTENTIONS,
  FOOD_HABITS,
  FURNISHING_STATUSES,
  ROOM_TYPES,
  SLEEP_ROUTINES,
  type CleanlinessLevel,
  type FlatmateIntention,
  type FoodHabit,
  type FurnishingStatus,
  type RoomType,
  type SleepRoutine,
} from '@aashvo/contracts';

export class ConnectSwipeDto {
  @IsUUID()
  @IsNotEmpty()
  targetUserId!: string;

  @IsIn(['like', 'pass'])
  action!: 'like' | 'pass';
}

export class ConnectPassDto {
  @IsUUID()
  @IsNotEmpty()
  targetUserId!: string;
}

export class ConnectDiscoverQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  locality?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  gender?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minBudget?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxBudget?: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  moveInDate?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  moveInFlexible?: boolean;

  @IsOptional()
  @IsEnum(ROOM_TYPES)
  roomType?: RoomType;

  @IsOptional()
  @IsEnum(FURNISHING_STATUSES)
  furnishing?: FurnishingStatus;

  @IsOptional()
  @IsEnum(FOOD_HABITS)
  foodHabit?: FoodHabit;

  @IsOptional()
  @IsEnum(SLEEP_ROUTINES)
  sleepRoutine?: SleepRoutine;

  @IsOptional()
  @IsEnum(CLEANLINESS_LEVELS)
  cleanliness?: CleanlinessLevel;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  petFriendly?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  smoking?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  hasRoom?: boolean;

  @IsOptional()
  @IsEnum(FLATMATE_INTENTIONS)
  intention?: FlatmateIntention;

  @IsOptional()
  @IsIn(['compatibility', 'budget_asc', 'budget_desc', 'recent'])
  sortBy?: 'compatibility' | 'budget_asc' | 'budget_desc' | 'recent';

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(50)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5000)
  offset?: number;
}

export class UpdateMatchingPreferencesDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  budget?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  location?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  lifestyle?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  food?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  sleep?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  moveIn?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  interests?: number;
}

export class SendConnectMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  content!: string;
}

export class BlockUserDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

export class BlockUserBodyDto {
  @IsUUID()
  @IsNotEmpty()
  targetUserId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

export class ReportUserDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  details?: string;
}

export class ReportUserBodyDto {
  @IsUUID()
  @IsNotEmpty()
  targetUserId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  details?: string;
}

export class UpdateVisibilityDto {
  @IsBoolean()
  discoveryHidden!: boolean;
}

export class UpdateIntentionsDto {
  @IsArray()
  @IsEnum(FLATMATE_INTENTIONS, { each: true })
  intentions!: FlatmateIntention[];
}

export class UnmatchDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}



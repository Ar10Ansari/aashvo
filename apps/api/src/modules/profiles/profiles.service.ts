import {
  ERROR_CODES,
  type MarketplaceProfileStatus,
  type MarketplaceProfileType,
  type UserRole,
} from '@aashvo/contracts';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CleanlinessLevel,
  MarketplaceProfileStatus as DBMarketplaceProfileStatus,
  MarketplaceProfileType as DBMarketplaceProfileType,
  Prisma,
  type FlatmateProfile,
  type MarketplaceProfile,
  type Profile,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import {
  FlatmatesService,
  toPrismaFoodHabit,
  toPrismaSleepRoutine,
} from '../flatmates/flatmates.service';
import type {
  CreateMarketplaceProfileDto,
  MarketplaceProfileResponseDto,
  PersonalOnboardingDto,
  ProfileCompletionBreakdownDto,
  UpdateMarketplaceProfileDto,
} from './dto/marketplace-profile.dto';
import type {
  PublicProfileResponseDto,
  UpdateProfileDto,
  UserProfileResponseDto,
} from './dto/profile.dto';

export function calculateProfileCompletion(profile: {
  fullName: string | null;
  phoneNumber: string | null;
  bio: string | null;
  avatarUrl: string | null;
  emailVerified: boolean;
}): number {
  let score = 0;
  if (profile.fullName && profile.fullName.trim().length >= 2) score += 25;
  if (profile.phoneNumber && profile.phoneNumber.trim().length >= 10) score += 25;
  if (profile.bio && profile.bio.trim().length >= 10) score += 20;
  if (profile.avatarUrl && profile.avatarUrl.trim().length > 0) score += 15;
  if (profile.emailVerified) score += 15;
  return Math.min(score, 100);
}

export function toPrismaCleanliness(level?: string): CleanlinessLevel {
  if (level === 'Spotless') return CleanlinessLevel.Spotless;
  if (level === 'Relaxed') return CleanlinessLevel.Relaxed;
  return CleanlinessLevel.Moderate;
}

@Injectable()
export class ProfilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly flatmatesService: FlatmatesService,
  ) {}

  private toUserView(profile: Profile): UserProfileResponseDto {
    return {
      id: profile.id,
      email: profile.email,
      fullName: profile.fullName,
      phoneNumber: profile.phoneNumber,
      role: profile.role as UserRole,
      bio: profile.bio,
      avatarUrl: profile.avatarUrl,
      emailVerified: profile.emailVerified,
      phoneVerified: profile.phoneVerified,
      idVerified: profile.idVerified,
      profileCompletionPercent: calculateProfileCompletion(profile),
      createdAt: profile.createdAt.toISOString(),
      updatedAt: profile.updatedAt.toISOString(),
    };
  }

  private toPublicView(profile: Profile): PublicProfileResponseDto {
    return {
      id: profile.id,
      fullName: profile.fullName,
      role: profile.role as UserRole,
      bio: profile.bio,
      avatarUrl: profile.avatarUrl,
      emailVerified: profile.emailVerified,
      phoneVerified: profile.phoneVerified,
      idVerified: profile.idVerified,
      createdAt: profile.createdAt.toISOString(),
    };
  }

  private toMarketplaceView(mp: MarketplaceProfile): MarketplaceProfileResponseDto {
    return {
      id: mp.id,
      userId: mp.userId,
      profileType: mp.profileType as MarketplaceProfileType,
      status: mp.status as MarketplaceProfileStatus,
      isCurrentActive: mp.isCurrentActive,
      displayName: mp.displayName,
      completionPercent: mp.completionPercent,
      metadata: (mp.metadata as Record<string, any>) || {},
      createdAt: mp.createdAt.toISOString(),
      updatedAt: mp.updatedAt.toISOString(),
    };
  }

  async getMyProfile(userId: string): Promise<UserProfileResponseDto> {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
    });

    if (!profile) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Profile not found.',
      });
    }

    return this.toUserView(profile);
  }

  async updateMyProfile(
    userId: string,
    dto: UpdateProfileDto,
    meta?: { ipAddress?: string | null; requestId?: string | null },
  ): Promise<UserProfileResponseDto> {
    const existing = await this.prisma.profile.findUnique({
      where: { id: userId },
    });

    if (!existing) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Profile not found.',
      });
    }

    const nextPhone = dto.phoneNumber !== undefined ? dto.phoneNumber.trim() : undefined;
    const phoneChanged = nextPhone !== undefined && nextPhone !== existing.phoneNumber;

    if (phoneChanged && nextPhone) {
      const duplicatePhone = await this.prisma.profile.findFirst({
        where: {
          phoneNumber: nextPhone,
          id: { not: userId },
        },
      });

      if (duplicatePhone) {
        throw new ConflictException({
          code: ERROR_CODES.CONFLICT,
          message: 'This phone number is already registered to another account.',
        });
      }
    }

    let updated: Profile;
    try {
      updated = await this.prisma.$transaction(async (tx) => {
        const nextProfile = await tx.profile.update({
          where: { id: userId },
          data: {
            ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
            ...(nextPhone !== undefined ? { phoneNumber: nextPhone } : {}),
            ...(phoneChanged ? { phoneVerified: false } : {}),
            ...(dto.bio !== undefined ? { bio: dto.bio.trim() } : {}),
            ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl.trim() } : {}),
          },
        });

        await this.audit.record(
          {
            actorId: userId,
            actorRole: existing.role as UserRole,
            eventType: 'profile.updated',
            entityType: 'profile',
            entityId: userId,
            outcome: 'success',
            ipAddress: meta?.ipAddress,
            requestId: meta?.requestId,
            metadata: {
              updatedFields: Object.keys(dto),
              ...(phoneChanged ? { phoneVerificationReset: true } : {}),
            },
          },
          tx,
        );

        return nextProfile;
      });
    } catch (err: unknown) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException({
          code: ERROR_CODES.CONFLICT,
          message: 'This phone number is already registered to another account.',
        });
      }
      throw err;
    }

    return this.toUserView(updated);
  }

  async getPublicProfile(userId: string): Promise<PublicProfileResponseDto> {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
      include: {
        user: {
          select: {
            accountStatus: true,
            deletedAt: true,
          },
        },
      },
    });

    if (
      !profile ||
      profile.user.accountStatus !== 'active' ||
      profile.user.deletedAt !== null
    ) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Profile not found.',
      });
    }

    return this.toPublicView(profile);
  }

  // ==================== MARKETPLACE PROFILE MANAGEMENT ====================

  async getMyMarketplaceProfiles(userId: string): Promise<MarketplaceProfileResponseDto[]> {
    let profiles = await this.prisma.marketplaceProfile.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });

    // Auto-initialize default profile if none exists
    if (profiles.length === 0) {
      const parentProfile = await this.prisma.profile.findUnique({
        where: { id: userId },
        include: { flatmateProfile: true },
      });

      if (parentProfile) {
        const defaultType: DBMarketplaceProfileType =
          parentProfile.role === 'owner'
            ? DBMarketplaceProfileType.property_owner
            : DBMarketplaceProfileType.flatmate_seeker;

        const initial = await this.prisma.marketplaceProfile.create({
          data: {
            userId,
            profileType: defaultType,
            status: parentProfile.flatmateProfile?.isPublished
              ? DBMarketplaceProfileStatus.active
              : DBMarketplaceProfileStatus.draft,
            isCurrentActive: true,
            displayName: parentProfile.fullName,
            completionPercent: parentProfile.flatmateProfile ? 85 : 30,
          },
        });
        profiles = [initial];
      }
    }

    return profiles.map((p) => this.toMarketplaceView(p));
  }

  async createMarketplaceProfile(
    userId: string,
    dto: CreateMarketplaceProfileDto,
  ): Promise<MarketplaceProfileResponseDto> {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
    });

    if (!profile) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Account profile not found.',
      });
    }

    const dbType = dto.profileType as DBMarketplaceProfileType;

    const result = await this.prisma.$transaction(async (tx) => {
      // Ensure default flatmate_seeker exists if creating another persona
      if (dbType !== DBMarketplaceProfileType.flatmate_seeker) {
        const defaultSeeker = await tx.marketplaceProfile.findUnique({
          where: {
            userId_profileType: {
              userId,
              profileType: DBMarketplaceProfileType.flatmate_seeker,
            },
          },
        });
        if (!defaultSeeker) {
          await tx.marketplaceProfile.create({
            data: {
              userId,
              profileType: DBMarketplaceProfileType.flatmate_seeker,
              status: DBMarketplaceProfileStatus.draft,
              isCurrentActive: false,
              displayName: profile.fullName,
              completionPercent: 30,
            },
          });
        }
      }

      const existing = await tx.marketplaceProfile.findUnique({
        where: {
          userId_profileType: {
            userId,
            profileType: dbType,
          },
        },
      });

      if (existing) {
        const updated = await tx.marketplaceProfile.update({
          where: { id: existing.id },
          data: {
            status: DBMarketplaceProfileStatus.active,
            displayName: dto.displayName?.trim() || existing.displayName,
            metadata: dto.metadata
              ? { ...(existing.metadata as object), ...dto.metadata }
              : (existing.metadata as Prisma.InputJsonValue),
          },
        });
        return updated;
      }

      const count = await tx.marketplaceProfile.count({ where: { userId } });
      const isFirst = count === 0;

      const created = await tx.marketplaceProfile.create({
        data: {
          userId,
          profileType: dbType,
          status: DBMarketplaceProfileStatus.active,
          isCurrentActive: isFirst,
          displayName: dto.displayName?.trim() || profile.fullName,
          metadata: dto.metadata || {},
          completionPercent: 50,
        },
      });

      await this.audit.record(
        {
          actorId: userId,
          eventType: 'marketplace_profile.created',
          entityType: 'marketplace_profile',
          entityId: created.id,
          outcome: 'success',
          metadata: { profileType: dto.profileType },
        },
        tx,
      );

      return created;
    });

    return this.toMarketplaceView(result);
  }

  async updateMarketplaceProfile(
    userId: string,
    profileType: MarketplaceProfileType,
    dto: UpdateMarketplaceProfileDto,
  ): Promise<MarketplaceProfileResponseDto> {
    const dbType = profileType as DBMarketplaceProfileType;
    const existing = await this.prisma.marketplaceProfile.findUnique({
      where: {
        userId_profileType: {
          userId,
          profileType: dbType,
        },
      },
    });

    if (!existing) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: `Marketplace profile of type '${profileType}' not found for current user.`,
      });
    }

    const updated = await this.prisma.marketplaceProfile.update({
      where: { id: existing.id },
      data: {
        displayName: dto.displayName !== undefined ? dto.displayName.trim() : existing.displayName,
        status: dto.status !== undefined ? (dto.status as DBMarketplaceProfileStatus) : existing.status,
        metadata: dto.metadata
          ? { ...(existing.metadata as object), ...dto.metadata }
          : (existing.metadata as Prisma.InputJsonValue),
      },
    });

    return this.toMarketplaceView(updated);
  }

  async switchActiveProfile(
    userId: string,
    profileType: MarketplaceProfileType,
  ): Promise<MarketplaceProfileResponseDto> {
    const dbType = profileType as DBMarketplaceProfileType;

    const activeProfile = await this.prisma.$transaction(async (tx) => {
      let target = await tx.marketplaceProfile.findUnique({
        where: {
          userId_profileType: {
            userId,
            profileType: dbType,
          },
        },
      });

      if (!target) {
        const parent = await tx.profile.findUniqueOrThrow({ where: { id: userId } });
        target = await tx.marketplaceProfile.create({
          data: {
            userId,
            profileType: dbType,
            status: DBMarketplaceProfileStatus.active,
            isCurrentActive: true,
            displayName: parent.fullName,
            completionPercent: 50,
          },
        });
      }

      await tx.marketplaceProfile.updateMany({
        where: { userId, id: { not: target.id } },
        data: { isCurrentActive: false },
      });

      const nextActive = await tx.marketplaceProfile.update({
        where: { id: target.id },
        data: { isCurrentActive: true },
      });

      await this.audit.record(
        {
          actorId: userId,
          eventType: 'marketplace_profile.switched',
          entityType: 'marketplace_profile',
          entityId: nextActive.id,
          outcome: 'success',
          metadata: { profileType },
        },
        tx,
      );

      return nextActive;
    });

    return this.toMarketplaceView(activeProfile);
  }

  // ==================== PROGRESSIVE ONBOARDING & COMPLETION ====================

  calculateBreakdown(
    profile: Profile | null,
    flatmate: FlatmateProfile | null,
  ): ProfileCompletionBreakdownDto {
    let basicInfo = 0;
    let location = 0;
    let housing = 0;
    let lifestyle = 0;
    let photo = 0;
    const missing: string[] = [];

    // 1. Basic Info (25 pts max)
    if (profile?.fullName && profile.fullName.trim().length >= 2) basicInfo += 10;
    else missing.push('Full Name');

    if (flatmate && flatmate.age >= 18) basicInfo += 5;
    else missing.push('Age (18+)');

    if (flatmate?.occupation && flatmate.occupation.trim().length > 0) basicInfo += 5;
    else missing.push('Profession');

    if (flatmate?.bio && flatmate.bio.trim().length >= 10) basicInfo += 5;
    else missing.push('About Me (Bio)');

    // 2. Location (20 pts max)
    if (flatmate?.city && flatmate.city.trim().length > 0) location += 10;
    else missing.push('City');

    if (flatmate?.targetLocalities && flatmate.targetLocalities.length > 0) location += 10;
    else missing.push('Preferred Localities');

    // 3. Housing Requirements (20 pts max)
    if (flatmate && Number(flatmate.budgetMax) > 0) housing += 10;
    else missing.push('Budget Maximum');

    if (flatmate?.roomType || (flatmate?.intentions && flatmate.intentions.length > 0) || flatmate?.hasRoom !== undefined) {
      housing += 10;
    } else {
      missing.push('Housing Preference (Room Type / Intention)');
    }

    // 4. Lifestyle (20 pts max)
    if (flatmate?.foodHabit) lifestyle += 5;
    else missing.push('Food Habit');

    if (flatmate?.sleepRoutine) lifestyle += 5;
    else missing.push('Sleep Routine');

    if (flatmate?.cleanliness) lifestyle += 5;
    else missing.push('Cleanliness Preference');

    if (flatmate?.smoking) lifestyle += 5;
    else missing.push('Smoking Habit');

    // 5. Photo (15 pts max)
    if (profile?.avatarUrl && profile.avatarUrl.trim().length > 0) photo += 15;
    else missing.push('Profile Photo');

    const total = basicInfo + location + housing + lifestyle + photo;
    const isComplete = missing.length === 0 || total >= 80;
    const isPublished = Boolean(flatmate?.isPublished);

    return {
      totalPercent: total,
      basicInfoPercent: basicInfo,
      locationPercent: location,
      housingPercent: housing,
      lifestylePercent: lifestyle,
      photoPercent: photo,
      missingFields: missing,
      isComplete,
      isPublished,
    };
  }

  async getProfileCompletionStatus(userId: string): Promise<ProfileCompletionBreakdownDto> {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
      include: { flatmateProfile: true },
    });

    if (!profile) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Profile not found.',
      });
    }

    return this.calculateBreakdown(profile, profile.flatmateProfile);
  }

  async saveOnboardingProfile(
    userId: string,
    dto: PersonalOnboardingDto,
  ): Promise<{
    marketplaceProfile: MarketplaceProfileResponseDto;
    completion: ProfileCompletionBreakdownDto;
  }> {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
    });

    if (!profile) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Account profile not found.',
      });
    }

    const isPublished = Boolean(dto.publishImmediately);
    const discoveryHidden = !isPublished;

    const { marketplaceProfile, completion } = await this.prisma.$transaction(async (tx) => {
      // 1. Update Profile entity
      const updatedProfile = await tx.profile.update({
        where: { id: userId },
        data: {
          fullName: dto.fullName.trim(),
          bio: dto.bio.trim(),
          ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl.trim() } : {}),
        },
      });

      // 2. Upsert FlatmateProfile entity
      const flatmate = await tx.flatmateProfile.upsert({
        where: { userId },
        create: {
          userId,
          occupation: dto.profession.trim(),
          age: dto.age,
          gender: dto.gender?.trim() || 'unspecified',
          hasRoom: Boolean(dto.hasRoom),
          intentions: (dto.intentions as any) || [],
          roomDetails: dto.roomDetails?.trim() || null,
          targetLocalities: dto.targetLocalities || [],
          city: dto.city.trim(),
          state: dto.state?.trim() || 'Haryana',
          country: dto.country?.trim() || 'India',
          budgetMin: dto.budgetMin ? new Prisma.Decimal(dto.budgetMin) : new Prisma.Decimal(0),
          budgetMax: new Prisma.Decimal(dto.budgetMax),
          moveInDate: dto.moveInDate?.trim() || null,
          moveInFlexible: dto.moveInFlexible !== false,
          roomType: (dto.roomType as any) || null,
          furnishing: (dto.furnishing as any) || null,
          foodHabit: toPrismaFoodHabit(dto.foodHabit),
          sleepRoutine: toPrismaSleepRoutine(dto.sleepRoutine),
          cleanliness: toPrismaCleanliness(dto.cleanliness),
          petFriendly: Boolean(dto.petFriendly),
          smoking: dto.smoking.trim(),
          drinking: dto.drinking?.trim() || 'Prefer not to say',
          bio: dto.bio.trim(),
          interests: dto.interests || [],
          languages: dto.languages || [],
          collegeOrWorkplace: dto.collegeOrWorkplace?.trim() || null,
          socialLifestyle: dto.socialLifestyle?.trim() || null,
          wfhHabits: dto.wfhHabits?.trim() || null,
          noiseTolerance: dto.noiseTolerance?.trim() || null,
          verified: profile.idVerified,
          isPublished,
          discoveryHidden,
        },
        update: {
          occupation: dto.profession.trim(),
          age: dto.age,
          gender: dto.gender?.trim() || 'unspecified',
          hasRoom: Boolean(dto.hasRoom),
          intentions: (dto.intentions as any) || [],
          roomDetails: dto.roomDetails?.trim() || null,
          targetLocalities: dto.targetLocalities || [],
          city: dto.city.trim(),
          state: dto.state?.trim() || 'Haryana',
          country: dto.country?.trim() || 'India',
          budgetMin: dto.budgetMin ? new Prisma.Decimal(dto.budgetMin) : new Prisma.Decimal(0),
          budgetMax: new Prisma.Decimal(dto.budgetMax),
          moveInDate: dto.moveInDate?.trim() || null,
          moveInFlexible: dto.moveInFlexible !== false,
          roomType: (dto.roomType as any) || null,
          furnishing: (dto.furnishing as any) || null,
          foodHabit: toPrismaFoodHabit(dto.foodHabit),
          sleepRoutine: toPrismaSleepRoutine(dto.sleepRoutine),
          cleanliness: toPrismaCleanliness(dto.cleanliness),
          petFriendly: Boolean(dto.petFriendly),
          smoking: dto.smoking.trim(),
          drinking: dto.drinking?.trim() || 'Prefer not to say',
          bio: dto.bio.trim(),
          interests: dto.interests || [],
          languages: dto.languages || [],
          collegeOrWorkplace: dto.collegeOrWorkplace?.trim() || null,
          socialLifestyle: dto.socialLifestyle?.trim() || null,
          wfhHabits: dto.wfhHabits?.trim() || null,
          noiseTolerance: dto.noiseTolerance?.trim() || null,
          isPublished,
          discoveryHidden,
        },
      });

      const nextCompletion = this.calculateBreakdown(updatedProfile, flatmate);

      // 3. Upsert MarketplaceProfile for flatmate_seeker
      const mp = await tx.marketplaceProfile.upsert({
        where: {
          userId_profileType: {
            userId,
            profileType: DBMarketplaceProfileType.flatmate_seeker,
          },
        },
        create: {
          userId,
          profileType: DBMarketplaceProfileType.flatmate_seeker,
          status: isPublished ? DBMarketplaceProfileStatus.active : DBMarketplaceProfileStatus.draft,
          isCurrentActive: true,
          displayName: dto.fullName.trim(),
          completionPercent: nextCompletion.totalPercent,
        },
        update: {
          status: isPublished ? DBMarketplaceProfileStatus.active : DBMarketplaceProfileStatus.draft,
          completionPercent: nextCompletion.totalPercent,
          displayName: dto.fullName.trim(),
        },
      });

      await this.audit.record(
        {
          actorId: userId,
          eventType: isPublished ? 'profile.published' : 'profile.draft_saved',
          entityType: 'marketplace_profile',
          entityId: mp.id,
          outcome: 'success',
          metadata: { completionPercent: nextCompletion.totalPercent },
        },
        tx,
      );

      return { marketplaceProfile: mp, completion: nextCompletion };
    });

    this.flatmatesService.clearSearchCache();

    return {
      marketplaceProfile: this.toMarketplaceView(marketplaceProfile),
      completion,
    };
  }

  async publishProfile(userId: string): Promise<ProfileCompletionBreakdownDto> {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
      include: { flatmateProfile: true },
    });

    if (!profile || !profile.flatmateProfile) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_FAILED,
        message: 'No flatmate profile exists to publish. Please complete onboarding first.',
      });
    }

    const breakdown = this.calculateBreakdown(profile, profile.flatmateProfile);

    if (!profile.fullName || profile.fullName.trim().length < 2) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_FAILED,
        message: 'Full Name is required before publishing.',
      });
    }

    if (profile.flatmateProfile.age < 18) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_FAILED,
        message: 'Age must be 18 or older to publish an Aashvo profile.',
      });
    }

    const flatmateId = profile.flatmateProfile.id;
    await this.prisma.$transaction(async (tx) => {
      await tx.flatmateProfile.update({
        where: { userId },
        data: {
          isPublished: true,
          discoveryHidden: false,
        },
      });

      await tx.marketplaceProfile.updateMany({
        where: { userId, profileType: DBMarketplaceProfileType.flatmate_seeker },
        data: {
          status: DBMarketplaceProfileStatus.active,
          completionPercent: breakdown.totalPercent,
        },
      });

      await this.audit.record(
        {
          actorId: userId,
          eventType: 'profile.published',
          entityType: 'flatmate_profile',
          entityId: flatmateId,
          outcome: 'success',
        },
        tx,
      );
    });

    this.flatmatesService.clearSearchCache();

    return {
      ...breakdown,
      isPublished: true,
    };
  }

  async pauseProfile(userId: string): Promise<ProfileCompletionBreakdownDto> {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
      include: { flatmateProfile: true },
    });

    if (!profile || !profile.flatmateProfile) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Flatmate profile not found.',
      });
    }

    const flatmateId = profile.flatmateProfile.id;
    await this.prisma.$transaction(async (tx) => {
      await tx.flatmateProfile.update({
        where: { userId },
        data: {
          discoveryHidden: true,
        },
      });

      await tx.marketplaceProfile.updateMany({
        where: { userId, profileType: DBMarketplaceProfileType.flatmate_seeker },
        data: { status: DBMarketplaceProfileStatus.paused },
      });

      await this.audit.record(
        {
          actorId: userId,
          eventType: 'profile.paused',
          entityType: 'flatmate_profile',
          entityId: flatmateId,
          outcome: 'success',
        },
        tx,
      );
    });

    this.flatmatesService.clearSearchCache();

    const breakdown = this.calculateBreakdown(profile, profile.flatmateProfile);
    return breakdown;
  }
}

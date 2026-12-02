import {
  ERROR_CODES,
  type DisputeStatus,
  type DisputeType,
  type UserRole,
} from '@aashvo/contracts';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import type {
  CreateDisputeDto,
  DisputeResponseDto,
  ResolveDisputeDto,
} from './dto/dispute.dto';

interface CallMeta {
  ipAddress?: string;
  requestId?: string;
}

@Injectable()
export class DisputesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private generateDisputeNumber(): string {
    const now = new Date();
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const rand = randomBytes(4).toString('hex').toUpperCase();
    return `DSP-${ym}-${rand}`;
  }

  private mapDisputeToDto(dispute: {
    id: string;
    disputeNumber: string;
    agreementId: string;
    initiatorId: string;
    respondentId: string;
    disputeType: string;
    disputedAmount: Prisma.Decimal | number;
    title: string;
    description: string;
    status: string;
    evidenceUrls: string[];
    resolutionSummary: string | null;
    assignedModeratorId: string | null;
    createdAt: Date;
    resolvedAt: Date | null;
    initiator?: { fullName: string } | null;
    respondent?: { fullName: string } | null;
  }): DisputeResponseDto {
    return {
      id: dispute.id,
      disputeNumber: dispute.disputeNumber,
      agreementId: dispute.agreementId,
      initiatorId: dispute.initiatorId,
      respondentId: dispute.respondentId,
      disputeType: dispute.disputeType as DisputeType,
      disputedAmount: Number(dispute.disputedAmount),
      title: dispute.title,
      description: dispute.description,
      status: dispute.status as DisputeStatus,
      evidenceUrls: dispute.evidenceUrls,
      resolutionSummary: dispute.resolutionSummary,
      assignedModeratorId: dispute.assignedModeratorId,
      createdAt: dispute.createdAt.toISOString(),
      resolvedAt: dispute.resolvedAt ? dispute.resolvedAt.toISOString() : null,
      initiatorName: dispute.initiator?.fullName,
      respondentName: dispute.respondent?.fullName,
    };
  }

  async createDispute(
    callerUserId: string,
    callerRole: UserRole,
    dto: CreateDisputeDto,
    meta?: CallMeta,
  ): Promise<DisputeResponseDto> {
    const agreement = await this.prisma.tenancyAgreement.findUnique({
      where: { id: dto.agreementId },
    });

    if (!agreement) {
      throw new NotFoundException({
        code: ERROR_CODES.AGREEMENT_NOT_FOUND,
        message: `Tenancy agreement ${dto.agreementId} not found`,
      });
    }

    const isParty = agreement.landlordId === callerUserId || agreement.tenantId === callerUserId;
    if (!isParty && callerRole !== 'admin') {
      throw new ForbiddenException({
        code: ERROR_CODES.UNAUTHORIZED_AGREEMENT_ACCESS,
        message: 'Only parties to the tenancy agreement may file a rental dispute',
      });
    }

    const initiatorId = callerUserId;
    const respondentId = initiatorId === agreement.landlordId ? agreement.tenantId : agreement.landlordId;

    if (initiatorId === respondentId) {
      throw new BadRequestException({
        code: ERROR_CODES.BAD_REQUEST,
        message: 'Initiator and respondent must be distinct parties',
      });
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      const disputeNumber = this.generateDisputeNumber();
      try {
        const dispute = await this.prisma.$transaction(async (tx) => {
          const activeDispute = await tx.rentalDispute.findFirst({
            where: {
              agreementId: dto.agreementId,
              disputeType: dto.disputeType,
              status: { in: ['open', 'under_review'] },
            },
          });

          if (activeDispute) {
            throw new ConflictException({
              code: ERROR_CODES.DUPLICATE_ACTIVE_DISPUTE,
              message: `An active dispute of type '${dto.disputeType}' already exists for this agreement (${activeDispute.disputeNumber})`,
            });
          }

          const created = await tx.rentalDispute.create({
            data: {
              disputeNumber,
              agreementId: dto.agreementId,
              initiatorId,
              respondentId,
              disputeType: dto.disputeType,
              disputedAmount: new Prisma.Decimal(dto.disputedAmount ?? 0),
              title: dto.title.trim(),
              description: dto.description.trim(),
              status: 'open',
              evidenceUrls: dto.evidenceUrls ?? [],
            },
            include: {
              initiator: { select: { fullName: true } },
              respondent: { select: { fullName: true } },
            },
          });

          await this.audit.record(
            {
              eventType: 'dispute.created',
              entityType: 'rental_dispute',
              entityId: created.id,
              actorId: callerUserId,
              actorRole: callerRole,
              outcome: 'success',
              ipAddress: meta?.ipAddress,
              requestId: meta?.requestId,
              metadata: { id: created.id, disputeNumber, disputeType: dto.disputeType },
            },
            tx,
          );

          return created;
        });

        return this.mapDisputeToDto(dispute);
      } catch (err: unknown) {
        if (err instanceof ConflictException) {
          throw err;
        }
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          const target = Array.isArray(err.meta?.target)
            ? err.meta.target.join(',')
            : String(err.meta?.target ?? '');
          if (target.includes('dispute_number') && attempt < 2) {
            continue;
          }
          throw new ConflictException({
            code: ERROR_CODES.DUPLICATE_ACTIVE_DISPUTE,
            message: 'An active dispute of this type already exists for this agreement',
          });
        }
        throw err;
      }
    }

    throw new ConflictException({
      code: ERROR_CODES.DUPLICATE_ACTIVE_DISPUTE,
      message: 'Could not allocate unique dispute number; please retry',
    });
  }

  async getMyDisputes(callerUserId: string): Promise<DisputeResponseDto[]> {
    const disputes = await this.prisma.rentalDispute.findMany({
      where: {
        OR: [{ initiatorId: callerUserId }, { respondentId: callerUserId }],
      },
      include: {
        initiator: { select: { fullName: true } },
        respondent: { select: { fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return disputes.map((d) => this.mapDisputeToDto(d));
  }

  async getDisputeById(
    id: string,
    callerUserId: string,
    callerRole: UserRole,
  ): Promise<DisputeResponseDto> {
    const dispute = await this.prisma.rentalDispute.findUnique({
      where: { id },
      include: {
        initiator: { select: { fullName: true } },
        respondent: { select: { fullName: true } },
      },
    });

    if (!dispute) {
      throw new NotFoundException({
        code: ERROR_CODES.DISPUTE_NOT_FOUND,
        message: `Dispute ${id} not found`,
      });
    }

    const isParty = dispute.initiatorId === callerUserId || dispute.respondentId === callerUserId;
    if (!isParty && callerRole !== 'admin') {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'You are not authorized to view this dispute',
      });
    }

    return this.mapDisputeToDto(dispute);
  }

  async resolveDispute(
    id: string,
    callerUserId: string,
    callerRole: UserRole,
    dto: ResolveDisputeDto,
    meta?: CallMeta,
  ): Promise<DisputeResponseDto> {
    if (callerRole !== 'admin') {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'Only administrators may resolve rental disputes',
      });
    }

    if (dto.status === 'open') {
      throw new BadRequestException({
        code: ERROR_CODES.BAD_REQUEST,
        message: 'Cannot transition a dispute back to open status',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.rentalDispute.findUnique({
        where: { id },
      });

      if (!existing) {
        throw new NotFoundException({
          code: ERROR_CODES.DISPUTE_NOT_FOUND,
          message: `Dispute ${id} not found`,
        });
      }

      if (existing.status !== 'open' && existing.status !== 'under_review') {
        throw new BadRequestException({
          code: ERROR_CODES.BAD_REQUEST,
          message: `Dispute ${existing.disputeNumber} is already finalized with status "${existing.status}"`,
        });
      }

      const isFinalResolution =
        dto.status === 'resolved_landlord' ||
        dto.status === 'resolved_tenant' ||
        dto.status === 'dismissed';
      const resolvedAt = isFinalResolution ? new Date() : existing.resolvedAt;

      const record = await tx.rentalDispute.update({
        where: { id },
        data: {
          status: dto.status,
          resolutionSummary: dto.resolutionSummary.trim(),
          assignedModeratorId: callerUserId,
          resolvedAt,
        },
        include: {
          initiator: { select: { fullName: true } },
          respondent: { select: { fullName: true } },
        },
      });

      await this.audit.record(
        {
          eventType: 'dispute.resolved',
          entityType: 'rental_dispute',
          entityId: id,
          actorId: callerUserId,
          actorRole: callerRole,
          outcome: 'success',
          ipAddress: meta?.ipAddress,
          requestId: meta?.requestId,
          metadata: {
            beforeStatus: existing.status,
            afterStatus: record.status,
            resolutionSummary: dto.resolutionSummary.trim(),
          },
        },
        tx,
      );

      return record;
    });

    return this.mapDisputeToDto(updated);
  }
}

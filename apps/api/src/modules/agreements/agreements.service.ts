import {
  ERROR_CODES,
  type AgreementStatus,
  type PaymentCategory,
  type PaymentVerificationStatus,
  type UserRole,
} from '@aashvo/contracts';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import type {
  AgreementResponseDto,
  CreateAgreementDto,
  CreatePaymentRecordDto,
  RentPaymentRecordResponseDto,
  UpdateAgreementStatusDto,
} from './dto/agreement.dto';

interface CallMeta {
  ipAddress?: string;
  requestId?: string;
}

@Injectable()
export class AgreementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private mapAgreementToDto(agreement: {
    id: string;
    propertyId: string | null;
    landlordId: string;
    tenantId: string;
    monthlyRent: Prisma.Decimal | number;
    securityDeposit: Prisma.Decimal | number;
    startDate: Date;
    endDate: Date | null;
    agreementStatus: string;
    documentUrl: string | null;
    termsSummary: string | null;
    createdAt: Date;
    updatedAt: Date;
    property?: { title: string } | null;
    landlord?: { fullName: string } | null;
    tenant?: { fullName: string } | null;
  }): AgreementResponseDto {
    return {
      id: agreement.id,
      propertyId: agreement.propertyId,
      landlordId: agreement.landlordId,
      tenantId: agreement.tenantId,
      monthlyRent: Number(agreement.monthlyRent),
      securityDeposit: Number(agreement.securityDeposit),
      startDate: agreement.startDate.toISOString().split('T')[0],
      endDate: agreement.endDate ? agreement.endDate.toISOString().split('T')[0] : null,
      agreementStatus: agreement.agreementStatus as AgreementStatus,
      documentUrl: agreement.documentUrl,
      termsSummary: agreement.termsSummary,
      createdAt: agreement.createdAt.toISOString(),
      updatedAt: agreement.updatedAt.toISOString(),
      propertyTitle: agreement.property?.title,
      landlordName: agreement.landlord?.fullName,
      tenantName: agreement.tenant?.fullName,
    };
  }

  private mapPaymentToDto(payment: {
    id: string;
    agreementId: string;
    payerId: string;
    recipientId: string;
    amount: Prisma.Decimal | number;
    paymentCategory: string;
    paymentDate: Date;
    receiptUrl: string | null;
    transactionReference: string | null;
    verificationStatus: string;
    notes: string | null;
    createdAt: Date;
  }): RentPaymentRecordResponseDto {
    return {
      id: payment.id,
      agreementId: payment.agreementId,
      payerId: payment.payerId,
      recipientId: payment.recipientId,
      amount: Number(payment.amount),
      paymentCategory: payment.paymentCategory as PaymentCategory,
      paymentDate: payment.paymentDate.toISOString().split('T')[0],
      receiptUrl: payment.receiptUrl,
      transactionReference: payment.transactionReference,
      verificationStatus: payment.verificationStatus as PaymentVerificationStatus,
      notes: payment.notes,
      createdAt: payment.createdAt.toISOString(),
    };
  }

  async createAgreement(
    callerUserId: string,
    callerRole: UserRole,
    dto: CreateAgreementDto,
    meta?: CallMeta,
  ): Promise<AgreementResponseDto> {
    if (callerRole !== 'admin' && dto.landlordId && dto.landlordId !== callerUserId) {
      throw new ForbiddenException({
        code: ERROR_CODES.UNAUTHORIZED_AGREEMENT_ACCESS,
        message: 'Only administrators can draft agreements on behalf of another landlord',
      });
    }

    let resolvedLandlordId = callerUserId;
    if (callerRole === 'admin' && dto.landlordId) {
      resolvedLandlordId = dto.landlordId;
    }

    if (dto.propertyId) {
      const property = await this.prisma.property.findUnique({
        where: { id: dto.propertyId },
        select: { id: true, ownerId: true },
      });
      if (!property) {
        throw new NotFoundException({
          code: ERROR_CODES.PROPERTY_NOT_FOUND,
          message: `Property with ID ${dto.propertyId} not found`,
        });
      }
      if (callerRole !== 'admin' && property.ownerId !== callerUserId) {
        throw new ForbiddenException({
          code: ERROR_CODES.UNAUTHORIZED_PROPERTY_ACCESS,
          message: 'Only the property owner or an administrator can draft an agreement for this property',
        });
      }
      if (callerRole === 'admin') {
        if (dto.landlordId && dto.landlordId !== property.ownerId) {
          throw new BadRequestException({
            code: ERROR_CODES.BAD_REQUEST,
            message: 'Provided landlordId does not match the owner of the specified property',
          });
        }
        resolvedLandlordId = property.ownerId;
      }
    }

    const tenantId = dto.tenantId;
    if (resolvedLandlordId === tenantId) {
      throw new BadRequestException({
        code: ERROR_CODES.BAD_REQUEST,
        message: 'Landlord and tenant must be distinct parties',
      });
    }

    const startDate = new Date(dto.startDate);
    if (isNaN(startDate.getTime())) {
      throw new BadRequestException({
        code: ERROR_CODES.BAD_REQUEST,
        message: 'Invalid agreement startDate',
      });
    }

    let endDate: Date | null = null;
    if (dto.endDate) {
      endDate = new Date(dto.endDate);
      if (isNaN(endDate.getTime())) {
        throw new BadRequestException({
          code: ERROR_CODES.BAD_REQUEST,
          message: 'Invalid agreement endDate',
        });
      }
      if (endDate < startDate) {
        throw new BadRequestException({
          code: ERROR_CODES.BAD_REQUEST,
          message: 'End date must be on or after start date',
        });
      }
    }

    const [landlordProfile, tenantProfile] = await Promise.all([
      resolvedLandlordId === callerUserId
        ? Promise.resolve({ id: callerUserId })
        : this.prisma.profile.findUnique({
            where: { id: resolvedLandlordId },
            select: { id: true },
          }),
      this.prisma.profile.findUnique({
        where: { id: tenantId },
        select: { id: true },
      }),
    ]);

    if (!landlordProfile) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: `Landlord profile with ID ${resolvedLandlordId} not found`,
      });
    }
    if (!tenantProfile) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: `Tenant profile with ID ${tenantId} not found`,
      });
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const record = await tx.tenancyAgreement.create({
        data: {
          propertyId: dto.propertyId,
          landlordId: resolvedLandlordId,
          tenantId,
          monthlyRent: new Prisma.Decimal(dto.monthlyRent),
          securityDeposit: new Prisma.Decimal(dto.securityDeposit),
          startDate,
          endDate,
          agreementStatus: 'draft',
          documentUrl: dto.documentUrl,
          termsSummary: dto.termsSummary,
        },
        include: {
          property: { select: { title: true } },
          landlord: { select: { fullName: true } },
          tenant: { select: { fullName: true } },
        },
      });

      await this.audit.record(
        {
          eventType: 'agreement.created',
          entityType: 'tenancy_agreement',
          entityId: record.id,
          actorId: callerUserId,
          actorRole: callerRole,
          outcome: 'success',
          ipAddress: meta?.ipAddress,
          requestId: meta?.requestId,
          metadata: {
            id: record.id,
            status: record.agreementStatus,
            landlordId: resolvedLandlordId,
            tenantId,
          },
        },
        tx,
      );

      return record;
    });

    return this.mapAgreementToDto(created);
  }

  async getMyAgreements(callerUserId: string): Promise<AgreementResponseDto[]> {
    const records = await this.prisma.tenancyAgreement.findMany({
      where: {
        OR: [{ landlordId: callerUserId }, { tenantId: callerUserId }],
      },
      include: {
        property: { select: { title: true } },
        landlord: { select: { fullName: true } },
        tenant: { select: { fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return records.map((r) => this.mapAgreementToDto(r));
  }

  async getAgreementById(
    id: string,
    callerUserId: string,
    callerRole: UserRole,
  ): Promise<AgreementResponseDto> {
    const agreement = await this.prisma.tenancyAgreement.findUnique({
      where: { id },
      include: {
        property: { select: { title: true } },
        landlord: { select: { fullName: true } },
        tenant: { select: { fullName: true } },
      },
    });

    if (!agreement) {
      throw new NotFoundException({
        code: ERROR_CODES.AGREEMENT_NOT_FOUND,
        message: `Tenancy agreement ${id} not found`,
      });
    }

    const isParty = agreement.landlordId === callerUserId || agreement.tenantId === callerUserId;
    if (!isParty && callerRole !== 'admin') {
      throw new ForbiddenException({
        code: ERROR_CODES.UNAUTHORIZED_AGREEMENT_ACCESS,
        message: 'You are not authorized to view this agreement',
      });
    }

    return this.mapAgreementToDto(agreement);
  }

  async updateAgreementStatus(
    id: string,
    callerUserId: string,
    callerRole: UserRole,
    dto: UpdateAgreementStatusDto,
    meta?: CallMeta,
  ): Promise<AgreementResponseDto> {
    const agreement = await this.prisma.tenancyAgreement.findUnique({
      where: { id },
    });

    if (!agreement) {
      throw new NotFoundException({
        code: ERROR_CODES.AGREEMENT_NOT_FOUND,
        message: `Tenancy agreement ${id} not found`,
      });
    }

    const isLandlord = agreement.landlordId === callerUserId;
    const isTenant = agreement.tenantId === callerUserId;
    const isAdmin = callerRole === 'admin';
    if (!isLandlord && !isTenant && !isAdmin) {
      throw new ForbiddenException({
        code: ERROR_CODES.UNAUTHORIZED_AGREEMENT_ACCESS,
        message: 'You are not authorized to modify this agreement',
      });
    }

    const currentStatus = agreement.agreementStatus as AgreementStatus;
    const nextStatus = dto.agreementStatus;

    if (currentStatus === 'terminated' || currentStatus === 'expired') {
      throw new BadRequestException({
        code: ERROR_CODES.BAD_REQUEST,
        message: `Cannot transition agreement from terminal status "${currentStatus}"`,
      });
    }

    if (currentStatus === 'draft') {
      if (nextStatus !== 'active' && nextStatus !== 'terminated') {
        throw new BadRequestException({
          code: ERROR_CODES.BAD_REQUEST,
          message: `Draft agreements can only transition to "active" or "terminated", not "${nextStatus}"`,
        });
      }
      if (!isLandlord && !isAdmin) {
        throw new ForbiddenException({
          code: ERROR_CODES.UNAUTHORIZED_AGREEMENT_ACCESS,
          message: 'Only the landlord or an administrator can activate or cancel a draft agreement',
        });
      }
    } else if (currentStatus === 'active') {
      if (nextStatus !== 'terminated' && nextStatus !== 'expired') {
        throw new BadRequestException({
          code: ERROR_CODES.BAD_REQUEST,
          message: `Active agreements can only transition to "terminated" or "expired", not "${nextStatus}"`,
        });
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const record = await tx.tenancyAgreement.update({
        where: { id },
        data: { agreementStatus: nextStatus },
        include: {
          property: { select: { title: true } },
          landlord: { select: { fullName: true } },
          tenant: { select: { fullName: true } },
        },
      });

      await this.audit.record(
        {
          eventType: 'agreement.status_updated',
          entityType: 'tenancy_agreement',
          entityId: id,
          actorId: callerUserId,
          actorRole: callerRole,
          outcome: 'success',
          ipAddress: meta?.ipAddress,
          requestId: meta?.requestId,
          metadata: { beforeStatus: currentStatus, afterStatus: record.agreementStatus },
        },
        tx,
      );

      return record;
    });

    return this.mapAgreementToDto(updated);
  }

  async recordPayment(
    agreementId: string,
    callerUserId: string,
    callerRole: UserRole,
    dto: CreatePaymentRecordDto,
    meta?: CallMeta,
  ): Promise<RentPaymentRecordResponseDto> {
    const agreement = await this.prisma.tenancyAgreement.findUnique({
      where: { id: agreementId },
    });

    if (!agreement) {
      throw new NotFoundException({
        code: ERROR_CODES.AGREEMENT_NOT_FOUND,
        message: `Tenancy agreement ${agreementId} not found`,
      });
    }

    const isParty = agreement.landlordId === callerUserId || agreement.tenantId === callerUserId;
    if (!isParty && callerRole !== 'admin') {
      throw new ForbiddenException({
        code: ERROR_CODES.UNAUTHORIZED_AGREEMENT_ACCESS,
        message: 'You are not authorized to record payments for this agreement',
      });
    }

    if (agreement.agreementStatus === 'terminated' || agreement.agreementStatus === 'expired') {
      throw new BadRequestException({
        code: ERROR_CODES.BAD_REQUEST,
        message: `Cannot record payments against a ${agreement.agreementStatus} tenancy agreement`,
      });
    }

    if (dto.payerId === dto.recipientId) {
      throw new BadRequestException({
        code: ERROR_CODES.BAD_REQUEST,
        message: 'Payer and recipient must be distinct parties',
      });
    }

    const isAgreementPair =
      (dto.payerId === agreement.landlordId && dto.recipientId === agreement.tenantId) ||
      (dto.payerId === agreement.tenantId && dto.recipientId === agreement.landlordId);
    if (!isAgreementPair) {
      throw new ForbiddenException({
        code: ERROR_CODES.UNAUTHORIZED_AGREEMENT_ACCESS,
        message: 'Payment payerId and recipientId must match the landlord and tenant of this agreement',
      });
    }

    const paymentDate = new Date(dto.paymentDate);
    if (isNaN(paymentDate.getTime())) {
      throw new BadRequestException({
        code: ERROR_CODES.BAD_REQUEST,
        message: 'Invalid paymentDate',
      });
    }

    const payment = await this.prisma.$transaction(async (tx) => {
      const record = await tx.rentPaymentRecord.create({
        data: {
          agreementId,
          payerId: dto.payerId,
          recipientId: dto.recipientId,
          amount: new Prisma.Decimal(dto.amount),
          paymentCategory: dto.paymentCategory,
          paymentDate,
          receiptUrl: dto.receiptUrl,
          transactionReference: dto.transactionReference,
          verificationStatus: 'pending_confirmation',
          notes: dto.notes,
        },
      });

      await this.audit.record(
        {
          eventType: 'rent_payment.recorded',
          entityType: 'rent_payment_record',
          entityId: record.id,
          actorId: callerUserId,
          actorRole: callerRole,
          outcome: 'success',
          ipAddress: meta?.ipAddress,
          requestId: meta?.requestId,
          metadata: { id: record.id, amount: dto.amount, category: dto.paymentCategory },
        },
        tx,
      );

      return record;
    });

    return this.mapPaymentToDto(payment);
  }

  async getAgreementPayments(
    agreementId: string,
    callerUserId: string,
    callerRole: UserRole,
  ): Promise<RentPaymentRecordResponseDto[]> {
    const agreement = await this.prisma.tenancyAgreement.findUnique({
      where: { id: agreementId },
    });

    if (!agreement) {
      throw new NotFoundException({
        code: ERROR_CODES.AGREEMENT_NOT_FOUND,
        message: `Tenancy agreement ${agreementId} not found`,
      });
    }

    const isParty = agreement.landlordId === callerUserId || agreement.tenantId === callerUserId;
    if (!isParty && callerRole !== 'admin') {
      throw new ForbiddenException({
        code: ERROR_CODES.UNAUTHORIZED_AGREEMENT_ACCESS,
        message: 'You are not authorized to view payments for this agreement',
      });
    }

    const payments = await this.prisma.rentPaymentRecord.findMany({
      where: { agreementId },
      orderBy: { paymentDate: 'desc' },
      take: 200,
    });

    return payments.map((p) => this.mapPaymentToDto(p));
  }

  async confirmPayment(
    agreementId: string,
    paymentId: string,
    callerUserId: string,
    callerRole: UserRole,
    meta?: CallMeta,
  ): Promise<RentPaymentRecordResponseDto> {
    const payment = await this.prisma.rentPaymentRecord.findUnique({
      where: { id: paymentId },
    });

    if (!payment || payment.agreementId !== agreementId) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Rent payment record not found for this agreement',
      });
    }

    if (callerRole !== 'admin' && payment.recipientId !== callerUserId) {
      throw new ForbiddenException({
        code: ERROR_CODES.UNAUTHORIZED_AGREEMENT_ACCESS,
        message: 'Only the recipient landlord or an administrator may confirm payment receipt',
      });
    }

    if (payment.verificationStatus === 'confirmed_by_landlord') {
      return this.mapPaymentToDto(payment);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.rentPaymentRecord.update({
        where: { id: paymentId },
        data: { verificationStatus: 'confirmed_by_landlord' },
      });

      await this.audit.record(
        {
          eventType: 'rent_payment.confirmed',
          entityType: 'rent_payment_record',
          entityId: paymentId,
          actorId: callerUserId,
          actorRole: callerRole,
          outcome: 'success',
          ipAddress: meta?.ipAddress,
          requestId: meta?.requestId,
          metadata: { agreementId, previousStatus: payment.verificationStatus },
        },
        tx,
      );

      return next;
    });

    return this.mapPaymentToDto(updated);
  }
}

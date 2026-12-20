import {
  ERROR_CODES,
  type SafetyReportStatus,
  type TicketPriority,
  type TicketSenderRole,
  type TicketStatus,
  type UserRole,
} from '@aashvo/contracts';
import { randomBytes } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type SafetyReport } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.module';
import type {
  CreateSafetyReportDto,
  CreateSupportTicketDto,
  CreateTicketMessageDto,
  GuestSupportTicketDto,
  GuestTicketReplyDto,
  SafetyReportResponseDto,
  SupportTicketResponseDto,
  TicketMessageResponseDto,
  UpdateSafetyReportStatusDto,
  UpdateTicketStatusDto,
} from './dto/support.dto';

interface CallMeta {
  ipAddress?: string;
  requestId?: string;
}

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private generateTicketNumber(): string {
    const rand = randomBytes(4).toString('hex').toUpperCase();
    return `ASH-TKT-${rand}`;
  }

  private mapMessageToDto(msg: {
    id: string;
    ticketId: string;
    senderId: string | null;
    senderName: string;
    senderRole: string;
    message: string;
    attachments: Prisma.JsonValue;
    createdAt: Date;
  }): TicketMessageResponseDto {
    return {
      id: msg.id,
      ticketId: msg.ticketId,
      senderId: msg.senderId,
      senderName: msg.senderName,
      senderRole: msg.senderRole as TicketSenderRole,
      message: msg.message,
      attachments: Array.isArray(msg.attachments) ? (msg.attachments as string[]) : [],
      createdAt: msg.createdAt.toISOString(),
    };
  }

  private mapTicketToDto(ticket: {
    id: string;
    ticketNumber: string;
    userId: string | null;
    userEmail: string;
    userName: string;
    userPhone: string | null;
    category: string;
    subject: string;
    description: string;
    referenceListingId: string | null;
    referenceUserId: string | null;
    priority: string;
    status: string;
    assignedTo: string | null;
    attachments: Prisma.JsonValue;
    createdAt: Date;
    updatedAt: Date;
    resolvedAt: Date | null;
    messages?: Array<{
      id: string;
      ticketId: string;
      senderId: string | null;
      senderName: string;
      senderRole: string;
      message: string;
      attachments: Prisma.JsonValue;
      createdAt: Date;
    }>;
  }): SupportTicketResponseDto {
    return {
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      userId: ticket.userId,
      userEmail: ticket.userEmail,
      userName: ticket.userName,
      userPhone: ticket.userPhone,
      category: ticket.category,
      subject: ticket.subject,
      description: ticket.description,
      referenceListingId: ticket.referenceListingId,
      referenceUserId: ticket.referenceUserId,
      priority: ticket.priority as TicketPriority,
      status: ticket.status as TicketStatus,
      assignedTo: ticket.assignedTo,
      attachments: Array.isArray(ticket.attachments) ? (ticket.attachments as string[]) : [],
      createdAt: ticket.createdAt.toISOString(),
      updatedAt: ticket.updatedAt.toISOString(),
      resolvedAt: ticket.resolvedAt ? ticket.resolvedAt.toISOString() : null,
      messages: ticket.messages?.map((m) => this.mapMessageToDto(m)),
    };
  }

  async createTicket(
    callerUserId: string,
    callerRole: UserRole,
    dto: CreateSupportTicketDto,
    meta?: CallMeta,
  ): Promise<SupportTicketResponseDto> {
    const profile = await this.prisma.profile.findUnique({
      where: { id: callerUserId },
      include: { user: { select: { email: true } } },
    });

    if (!profile) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'User profile not found',
      });
    }

    if (dto.referenceListingId) {
      const prop = await this.prisma.property.findUnique({
        where: { id: dto.referenceListingId },
        select: { id: true },
      });
      if (!prop) {
        throw new NotFoundException({
          code: ERROR_CODES.PROPERTY_NOT_FOUND,
          message: `Referenced property ${dto.referenceListingId} not found`,
        });
      }
    }

    if (dto.referenceUserId) {
      const refUser = await this.prisma.profile.findUnique({
        where: { id: dto.referenceUserId },
        select: { id: true },
      });
      if (!refUser) {
        throw new NotFoundException({
          code: ERROR_CODES.NOT_FOUND,
          message: `Referenced user ${dto.referenceUserId} not found`,
        });
      }
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      const ticketNumber = this.generateTicketNumber();
      try {
        const ticket = await this.prisma.$transaction(async (tx) => {
          const created = await tx.supportTicket.create({
            data: {
              ticketNumber,
              userId: callerUserId,
              userEmail: profile.user.email,
              userName: profile.fullName,
              userPhone: profile.phoneNumber,
              category: dto.category.trim(),
              subject: dto.subject.trim(),
              description: dto.description.trim(),
              priority: dto.priority ?? 'medium',
              status: 'open',
              referenceListingId: dto.referenceListingId,
              referenceUserId: dto.referenceUserId,
              attachments: dto.attachments ?? [],
              messages: {
                create: {
                  senderId: callerUserId,
                  senderName: profile.fullName,
                  senderRole: 'user',
                  message: dto.description.trim(),
                  attachments: dto.attachments ?? [],
                },
              },
            },
            include: {
              messages: true,
            },
          });

          await this.audit.record(
            {
              eventType: 'ticket.created',
              entityType: 'support_ticket',
              entityId: created.id,
              actorId: callerUserId,
              actorRole: callerRole,
              outcome: 'success',
              ipAddress: meta?.ipAddress,
              requestId: meta?.requestId,
              metadata: { id: created.id, ticketNumber, category: dto.category.trim() },
            },
            tx,
          );

          return created;
        });

        return this.mapTicketToDto(ticket);
      } catch (err: unknown) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002' &&
          attempt < 2
        ) {
          continue;
        }
        throw err;
      }
    }

    throw new ConflictException({
      code: ERROR_CODES.BAD_REQUEST,
      message: 'Could not allocate unique ticket number; please retry',
    });
  }

  async createGuestTicket(
    dto: GuestSupportTicketDto,
    meta?: CallMeta,
  ): Promise<SupportTicketResponseDto> {
    if (dto.referenceListingId) {
      const prop = await this.prisma.property.findUnique({
        where: { id: dto.referenceListingId },
        select: { id: true },
      });
      if (!prop) {
        throw new NotFoundException({
          code: ERROR_CODES.PROPERTY_NOT_FOUND,
          message: `Referenced property ${dto.referenceListingId} not found`,
        });
      }
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      const ticketNumber = this.generateTicketNumber();
      try {
        const ticket = await this.prisma.$transaction(async (tx) => {
          const created = await tx.supportTicket.create({
            data: {
              ticketNumber,
              userId: null,
              userEmail: dto.userEmail.trim().toLowerCase(),
              userName: dto.userName.trim(),
              userPhone: dto.userPhone?.trim(),
              category: dto.category.trim(),
              subject: dto.subject.trim(),
              description: dto.description.trim(),
              priority: 'medium',
              status: 'open',
              referenceListingId: dto.referenceListingId,
              attachments: dto.attachments ?? [],
              messages: {
                create: {
                  senderId: null,
                  senderName: dto.userName.trim(),
                  senderRole: 'user',
                  message: dto.description.trim(),
                  attachments: dto.attachments ?? [],
                },
              },
            },
            include: {
              messages: true,
            },
          });

          await this.audit.record(
            {
              eventType: 'ticket.created_guest',
              entityType: 'support_ticket',
              entityId: created.id,
              actorRole: 'renter',
              outcome: 'success',
              ipAddress: meta?.ipAddress,
              requestId: meta?.requestId,
              metadata: { id: created.id, ticketNumber, guestEmail: dto.userEmail.trim().toLowerCase() },
            },
            tx,
          );

          return created;
        });

        return this.mapTicketToDto(ticket);
      } catch (err: unknown) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002' &&
          attempt < 2
        ) {
          continue;
        }
        throw err;
      }
    }

    throw new ConflictException({
      code: ERROR_CODES.BAD_REQUEST,
      message: 'Could not allocate unique ticket number; please retry',
    });
  }

  async getMyTickets(callerUserId: string): Promise<SupportTicketResponseDto[]> {
    const tickets = await this.prisma.supportTicket.findMany({
      where: { userId: callerUserId },
      include: {
        messages: {
          where: { isInternal: false },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return tickets.map((t) => this.mapTicketToDto(t));
  }

  async getAllTicketsForAdmin(): Promise<SupportTicketResponseDto[]> {
    const tickets = await this.prisma.supportTicket.findMany({
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    return tickets.map((t) => this.mapTicketToDto(t));
  }

  async lookupGuestTicket(
    rawTicketNumber: string,
    rawEmail: string,
  ): Promise<SupportTicketResponseDto> {
    const ticketNumber = (rawTicketNumber || '').trim().toUpperCase();
    const userEmail = (rawEmail || '').trim().toLowerCase();
    if (!ticketNumber || !userEmail) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_FAILED,
        message: 'Both ticketNumber and email are required to look up a guest ticket.',
      });
    }

    const ticket = await this.prisma.supportTicket.findFirst({
      where: { ticketNumber, userEmail },
      include: {
        messages: {
          where: { isInternal: false },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!ticket) {
      throw new NotFoundException({
        code: ERROR_CODES.TICKET_NOT_FOUND,
        message: 'No matching support ticket found for that reference and email.',
      });
    }

    return this.mapTicketToDto(ticket);
  }

  async addGuestTicketReply(
    dto: GuestTicketReplyDto,
    meta?: CallMeta,
  ): Promise<TicketMessageResponseDto> {
    const ticketNumber = dto.ticketNumber.trim().toUpperCase();
    const userEmail = dto.userEmail.trim().toLowerCase();

    const ticket = await this.prisma.supportTicket.findFirst({
      where: { ticketNumber, userEmail },
    });

    if (!ticket) {
      throw new NotFoundException({
        code: ERROR_CODES.TICKET_NOT_FOUND,
        message: 'No matching support ticket found for that reference and email.',
      });
    }

    if (ticket.status === 'closed') {
      throw new BadRequestException({
        code: ERROR_CODES.BAD_REQUEST,
        message: 'Closed support tickets cannot receive further replies.',
      });
    }

    const senderName = dto.senderName?.trim() || ticket.userName;
    const msg = await this.prisma.$transaction(async (tx) => {
      const created = await tx.ticketMessage.create({
        data: {
          ticketId: ticket.id,
          senderId: ticket.userId,
          senderName,
          senderRole: 'user',
          message: dto.message.trim(),
          attachments: [],
        },
      });

      if (ticket.status === 'awaiting_user') {
        await tx.supportTicket.update({
          where: { id: ticket.id },
          data: { status: 'in_review' },
        });
      }

      await this.audit.record(
        {
          eventType: 'ticket.guest_reply_added',
          entityType: 'ticket_message',
          entityId: created.id,
          actorRole: 'user',
          outcome: 'success',
          ipAddress: meta?.ipAddress,
          requestId: meta?.requestId,
          metadata: { ticketId: ticket.id, ticketNumber },
        },
        tx,
      );

      return created;
    });

    return this.mapMessageToDto(msg);
  }

  async getTicketById(
    id: string,
    callerUserId: string,
    callerRole: UserRole,
  ): Promise<SupportTicketResponseDto> {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id },
      include: {
        messages: {
          ...(callerRole !== 'admin' ? { where: { isInternal: false } } : {}),
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!ticket) {
      throw new NotFoundException({
        code: ERROR_CODES.TICKET_NOT_FOUND,
        message: `Support ticket ${id} not found`,
      });
    }

    if (callerRole !== 'admin' && ticket.userId !== callerUserId) {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'You are not authorized to view this support ticket',
      });
    }

    return this.mapTicketToDto(ticket);
  }

  async addTicketMessage(
    id: string,
    callerUserId: string,
    callerRole: UserRole,
    dto: CreateTicketMessageDto,
    meta?: CallMeta,
  ): Promise<TicketMessageResponseDto> {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id },
    });

    if (!ticket) {
      throw new NotFoundException({
        code: ERROR_CODES.TICKET_NOT_FOUND,
        message: `Support ticket ${id} not found`,
      });
    }

    if (callerRole !== 'admin' && ticket.userId !== callerUserId) {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'You are not authorized to respond to this ticket',
      });
    }

    if (callerRole !== 'admin' && ticket.status === 'closed') {
      throw new BadRequestException({
        code: ERROR_CODES.BAD_REQUEST,
        message: 'Closed support tickets cannot receive further replies',
      });
    }

    const profile = await this.prisma.profile.findUnique({
      where: { id: callerUserId },
      select: { fullName: true },
    });
    const senderName = profile?.fullName ?? 'Support Staff';
    const senderRole: TicketSenderRole = callerRole === 'admin' ? 'admin' : 'user';

    const msg = await this.prisma.$transaction(async (tx) => {
      const created = await tx.ticketMessage.create({
        data: {
          ticketId: id,
          senderId: callerUserId,
          senderName,
          senderRole,
          message: dto.message.trim(),
          attachments: dto.attachments ?? [],
        },
      });

      // If ticket was awaiting_user and user replied, change status to in_review
      if (senderRole === 'user' && ticket.status === 'awaiting_user') {
        await tx.supportTicket.update({
          where: { id },
          data: { status: 'in_review' },
        });
      }

      await this.audit.record(
        {
          eventType: 'ticket.message_added',
          entityType: 'ticket_message',
          entityId: created.id,
          actorId: callerUserId,
          actorRole: callerRole,
          outcome: 'success',
          ipAddress: meta?.ipAddress,
          requestId: meta?.requestId,
          metadata: { ticketId: id, senderRole },
        },
        tx,
      );

      return created;
    });

    return this.mapMessageToDto(msg);
  }

  async updateTicketStatus(
    id: string,
    callerUserId: string,
    callerRole: UserRole,
    dto: UpdateTicketStatusDto,
    meta?: CallMeta,
  ): Promise<SupportTicketResponseDto> {
    if (callerRole !== 'admin') {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'Only support administrators may update ticket status',
      });
    }

    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id },
    });

    if (!ticket) {
      throw new NotFoundException({
        code: ERROR_CODES.TICKET_NOT_FOUND,
        message: `Support ticket ${id} not found`,
      });
    }

    if (dto.assignedTo) {
      const assignee = await this.prisma.profile.findUnique({
        where: { id: dto.assignedTo },
        select: { id: true },
      });
      if (!assignee) {
        throw new NotFoundException({
          code: ERROR_CODES.NOT_FOUND,
          message: `Assignee ${dto.assignedTo} not found`,
        });
      }
    }

    const nextStatus = dto.status ?? (ticket.status as TicketStatus);
    const nextPriority = dto.priority ?? (ticket.priority as TicketPriority);
    const isResolved = nextStatus === 'resolved' || nextStatus === 'closed';
    const updated = await this.prisma.$transaction(async (tx) => {
      const nextTicket = await tx.supportTicket.update({
        where: { id },
        data: {
          status: nextStatus,
          priority: nextPriority,
          assignedTo: dto.assignedTo ?? ticket.assignedTo,
          resolvedAt: isResolved ? (ticket.resolvedAt ?? new Date()) : ticket.resolvedAt,
          resolvedBy: isResolved ? (ticket.resolvedBy ?? callerUserId) : ticket.resolvedBy,
        },
        include: {
          messages: { orderBy: { createdAt: 'asc' } },
        },
      });

      await this.audit.record(
        {
          eventType: 'ticket.status_updated',
          entityType: 'support_ticket',
          entityId: id,
          actorId: callerUserId,
          actorRole: callerRole,
          outcome: 'success',
          ipAddress: meta?.ipAddress,
          requestId: meta?.requestId,
          metadata: {
            beforeStatus: ticket.status,
            afterStatus: nextTicket.status,
            beforePriority: ticket.priority,
            afterPriority: nextTicket.priority,
          },
        },
        tx,
      );

      return nextTicket;
    });

    return this.mapTicketToDto(updated);
  }

  async submitSafetyReport(
    callerUserId: string | null,
    dto: CreateSafetyReportDto,
    meta?: CallMeta,
  ): Promise<{ success: boolean; id: string; message: string }> {
    const isListing = dto.targetType === 'listing';
    const isFlatmate = dto.targetType === 'flatmate';
    const isUser = dto.targetType === 'user';

    if (isListing) {
      const exists = await this.prisma.property.findUnique({
        where: { id: dto.targetId },
        select: { id: true },
      });
      if (!exists) {
        throw new NotFoundException({
          code: ERROR_CODES.PROPERTY_NOT_FOUND,
          message: 'Reported property listing not found',
        });
      }
    } else if (isFlatmate) {
      const exists = await this.prisma.flatmateProfile.findUnique({
        where: { id: dto.targetId },
        select: { id: true },
      });
      if (!exists) {
        throw new NotFoundException({
          code: ERROR_CODES.FLATMATE_PROFILE_NOT_FOUND,
          message: 'Reported flatmate profile not found',
        });
      }
    } else if (isUser) {
      const exists = await this.prisma.profile.findUnique({
        where: { id: dto.targetId },
        select: { id: true },
      });
      if (!exists) {
        throw new NotFoundException({
          code: ERROR_CODES.NOT_FOUND,
          message: 'Reported user profile not found',
        });
      }
    }

    const report = await this.prisma.$transaction(async (tx) => {
      const created = await tx.safetyReport.create({
        data: {
          reporterId: callerUserId,
          reporterEmail: dto.reporterEmail?.trim().toLowerCase(),
          targetType: dto.targetType as any,
          reportedPropertyId: isListing ? dto.targetId : null,
          reportedFlatmateId: isFlatmate ? dto.targetId : null,
          reportedUserId: isUser ? dto.targetId : null,
          targetTitle: dto.targetTitle?.trim() || `${dto.targetType} report`,
          reasonCode: dto.reasonCode.trim(),
          details: dto.details.trim(),
          priority: 'high',
          status: 'pending',
        },
      });

      await this.audit.record(
        {
          eventType: 'safety_report.created',
          entityType: 'safety_report',
          entityId: created.id,
          actorId: callerUserId ?? null,
          actorRole: callerUserId ? 'user' : 'guest',
          outcome: 'success',
          ipAddress: meta?.ipAddress,
          requestId: meta?.requestId,
          metadata: {
            targetType: dto.targetType,
            targetId: dto.targetId,
            reasonCode: dto.reasonCode.trim(),
          },
        },
        tx,
      );

      return created;
    });

    return {
      success: true,
      id: report.id,
      message: 'Safety report received and queued for investigation.',
    };
  }

  private mapSafetyReportToDto(report: SafetyReport): SafetyReportResponseDto {
    const targetId =
      report.reportedPropertyId ?? report.reportedFlatmateId ?? report.reportedUserId ?? null;
    return {
      id: report.id,
      reporterId: report.reporterId,
      reporterEmail: report.reporterEmail,
      targetType: report.targetType,
      targetId,
      targetTitle: report.targetTitle,
      reasonCode: report.reasonCode,
      details: report.details,
      evidenceUrl: report.evidenceUrl,
      status: report.status,
      priority: report.priority,
      adminNotes: report.adminNotes,
      createdAt: report.createdAt.toISOString(),
      reviewedAt: report.reviewedAt ? report.reviewedAt.toISOString() : null,
      reviewedBy: report.reviewedBy,
    };
  }

  async getAllSafetyReportsForAdmin(): Promise<SafetyReportResponseDto[]> {
    const reports = await this.prisma.safetyReport.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return reports.map((r) => this.mapSafetyReportToDto(r));
  }

  async resolveSafetyReport(
    id: string,
    callerUserId: string,
    callerRole: UserRole,
    dto: UpdateSafetyReportStatusDto,
    meta?: CallMeta,
  ): Promise<SafetyReportResponseDto> {
    if (callerRole !== 'admin') {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'Only administrators may update safety report resolution status',
      });
    }

    const existing = await this.prisma.safetyReport.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: `Safety report ${id} not found`,
      });
    }

    const isDone = dto.status === 'resolved' || dto.status === 'dismissed';
    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.safetyReport.update({
        where: { id },
        data: {
          status: dto.status as SafetyReportStatus,
          adminNotes: dto.adminNotes?.trim() ?? existing.adminNotes,
          reviewedBy: callerUserId,
          reviewedAt: isDone ? new Date() : existing.reviewedAt,
        },
      });

      await this.audit.record(
        {
          eventType: 'safety_report.status_updated',
          entityType: 'safety_report',
          entityId: id,
          actorId: callerUserId,
          actorRole: callerRole,
          outcome: 'success',
          ipAddress: meta?.ipAddress,
          requestId: meta?.requestId,
          metadata: {
            beforeStatus: existing.status,
            afterStatus: next.status,
          },
        },
        tx,
      );

      return next;
    });

    return this.mapSafetyReportToDto(updated);
  }
}

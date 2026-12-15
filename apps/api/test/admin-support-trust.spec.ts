import { ForbiddenException, type INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ROLES_KEY } from '../src/common/decorators/roles.decorator';
import { TurnstileService } from '../src/common/guards/turnstile.service';
import { AgreementsController } from '../src/modules/agreements/agreements.controller';
import { AgreementsService } from '../src/modules/agreements/agreements.service';
import { AuditService } from '../src/modules/audit/audit.module';
import { PropertiesController } from '../src/modules/properties/properties.controller';
import { PropertiesService } from '../src/modules/properties/properties.service';
import { ReviewsController } from '../src/modules/reviews/reviews.controller';
import { ReviewsService } from '../src/modules/reviews/reviews.service';
import {
  SafetyReportsController,
  SupportController,
} from '../src/modules/support/support.controller';
import { SupportService } from '../src/modules/support/support.service';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

describe('Authoritative Admin, Guest Support, Review & Payment Confirm Controllers (RBAC/IDOR)', () => {
  let app: INestApplication;
  const userA = '11111111-1111-4111-8111-111111111111';
  const userB = '22222222-2222-4222-8222-222222222222';
  const adminId = '33333333-3333-4333-8333-333333333333';
  const agreementId = '44444444-4444-4444-8444-444444444444';
  const paymentId = '55555555-5555-4555-8555-555555555555';
  const reportId = '66666666-6666-4666-8666-666666666666';

  const prismaMock: any = {
    property: {
      findMany: jest.fn(async () => [
        {
          id: '77777777-7777-4777-8777-777777777777',
          ownerId: userA,
          title: 'Admin Queue Studio',
          description: 'Pending review listing',
          category: 'flats_rooms',
          propertyType: 'apartment',
          roomType: 'private_room',
          furnishing: 'fully_furnished',
          locality: 'DLF Phase 4',
          city: 'Gurugram',
          state: 'Haryana',
          pincode: '122002',
          addressShort: 'H-14 DLF Phase 4',
          rentAmount: 18500,
          depositAmount: 20000,
          maintenanceCharge: 1000,
          electricityRatePerUnit: null,
          brokerageFee: 0,
          providerType: 'owner',
          genderPreference: 'any',
          bedrooms: 1,
          bathrooms: 1,
          availableFrom: 'Immediately',
          amenities: ['Wi-Fi'],
          houseRules: [],
          familyLivesOnProperty: false,
          mealsOffered: 'none',
          optionalMealCost: null,
          featured: false,
          status: 'pending_review',
          moderationReason: null,
          createdAt: new Date('2026-12-01T10:00:00Z'),
          photos: [
            { id: 'ph-1', photoUrl: 'https://assets.aashvo.in/1.jpg', roomTag: null, isPrimary: true, sortOrder: 0 },
          ],
          owner: {
            id: userA,
            fullName: 'Owner Alpha',
            role: 'owner',
            avatarUrl: null,
            idVerified: true,
            phoneVerified: true,
          },
        },
      ]),
    },
    supportTicket: {
      findMany: jest.fn(async () => []),
      findFirst: jest.fn(async ({ where }: any) => {
        if (where?.ticketNumber === 'ASH-TKT-ABC123' && where?.userEmail === 'guest@example.com') {
          return {
            id: '88888888-8888-4888-8888-888888888888',
            ticketNumber: 'ASH-TKT-ABC123',
            userId: null,
            userEmail: 'guest@example.com',
            userName: 'Guest User',
            userPhone: null,
            category: 'general_inquiry',
            subject: 'Question on deposit',
            description: 'Need deposit refund timeline.',
            referenceListingId: null,
            referenceUserId: null,
            priority: 'medium',
            status: 'open',
            assignedTo: null,
            attachments: [],
            createdAt: new Date('2026-12-01T10:00:00Z'),
            updatedAt: new Date('2026-12-01T10:00:00Z'),
            resolvedAt: null,
            messages: [
              {
                id: '99999999-9999-4999-8999-999999999999',
                ticketId: '88888888-8888-4888-8888-888888888888',
                senderId: null,
                senderName: 'Guest User',
                senderRole: 'user',
                message: 'Public reply only',
                attachments: [],
                isInternal: false,
                createdAt: new Date('2026-12-01T10:01:00Z'),
              },
            ],
          };
        }
        return null;
      }),
    },
    safetyReport: {
      findMany: jest.fn(async () => []),
      findUnique: jest.fn(async ({ where }: any) =>
        where?.id === reportId
          ? {
              id: reportId,
              reporterId: userB,
              reporterEmail: 'b@example.com',
              targetType: 'listing',
              reportedPropertyId: '77777777-7777-4777-8777-777777777777',
              reportedFlatmateId: null,
              reportedUserId: null,
              targetTitle: 'Suspicious Room',
              reasonCode: 'scam_fraud',
              details: 'Demanded booking fee upfront',
              evidenceUrl: null,
              priority: 'urgent',
              status: 'pending',
              adminNotes: null,
              createdAt: new Date('2026-12-01T10:00:00Z'),
              reviewedAt: null,
              reviewedBy: null,
            }
          : null,
      ),
      update: jest.fn(async ({ data }: any) => ({
        id: reportId,
        reporterId: userB,
        reporterEmail: 'b@example.com',
        targetType: 'listing',
        reportedPropertyId: '77777777-7777-4777-8777-777777777777',
        reportedFlatmateId: null,
        reportedUserId: null,
        targetTitle: 'Suspicious Room',
        reasonCode: 'scam_fraud',
        details: 'Demanded booking fee upfront',
        evidenceUrl: null,
        priority: 'urgent',
        createdAt: new Date('2026-12-01T10:00:00Z'),
        ...data,
      })),
    },
    rentPaymentRecord: {
      findUnique: jest.fn(async () => ({
        id: paymentId,
        agreementId,
        payerId: userB,
        recipientId: userA,
        amount: 18500,
        paymentCategory: 'monthly_rent',
        paymentDate: new Date('2026-12-01T00:00:00Z'),
        receiptUrl: null,
        transactionReference: 'UTR-1234',
        verificationStatus: 'pending_confirmation',
        notes: null,
        createdAt: new Date('2026-12-01T10:00:00Z'),
      })),
      update: jest.fn(async ({ data }: any) => ({
        id: paymentId,
        agreementId,
        payerId: userB,
        recipientId: userA,
        amount: 18500,
        paymentCategory: 'monthly_rent',
        paymentDate: new Date('2026-12-01T00:00:00Z'),
        receiptUrl: null,
        transactionReference: 'UTR-1234',
        verificationStatus: data.verificationStatus,
        notes: null,
        createdAt: new Date('2026-12-01T10:00:00Z'),
      })),
    },
    tenancyAgreement: {
      findUnique: jest.fn(async () => ({
        id: agreementId,
        landlordId: userA,
        tenantId: userB,
      })),
    },
    tenancyReview: {
      findMany: jest.fn(async () => []),
    },
    $transaction: jest.fn(async (fn: (tx: any) => Promise<any>) => fn(prismaMock)),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [
        PropertiesController,
        SupportController,
        SafetyReportsController,
        AgreementsController,
        ReviewsController,
      ],
      providers: [
        PropertiesService,
        SupportService,
        AgreementsService,
        ReviewsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: AuditService, useValue: { record: jest.fn(async () => undefined) } },
        { provide: TurnstileService, useValue: { isEnabled: false, verifyToken: jest.fn(async () => undefined) } },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    const reflector = app.get(Reflector);
    app.use((req: any, _res: any, next: () => void) => {
      const role = req.headers['x-test-role'];
      const id = req.headers['x-test-user-id'];
      if (role && id) {
        req.user = { id, role, email: `${role}@aashvo.test`, fullName: 'Test User' };
      }
      next();
    });
    app.useGlobalGuards({
      canActivate: (ctx) => {
        const req = ctx.switchToHttp().getRequest();
        const requiredRoles = reflector.getAllAndOverride<string[] | undefined>(ROLES_KEY, [
          ctx.getHandler(),
          ctx.getClass(),
        ]);
        if (requiredRoles && (!req.user || !requiredRoles.includes(req.user.role))) {
          throw new ForbiddenException('Admin role required');
        }
        return true;
      },
    });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('enforces @Roles(admin) on /properties/admin and /support/reports', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/properties/admin')
      .set('x-test-role', 'renter')
      .set('x-test-user-id', userB)
      .expect(403);

    const res = await request(app.getHttpServer())
      .get('/api/v1/properties/admin')
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId)
      .expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0].status).toBe('pending_review');
    expect(res.body[0].photos).toHaveLength(1);
  });

  it('supports guest ticket lookup when ticketNumber & email match and returns 404 otherwise', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/support/tickets/guest-lookup?ticketNumber=ASH-TKT-ABC123&email=wrong@example.com')
      .expect(404);

    const ok = await request(app.getHttpServer())
      .get('/api/v1/support/tickets/guest-lookup?ticketNumber=ASH-TKT-ABC123&email=guest@example.com')
      .expect(200);

    expect(ok.body.ticketNumber).toBe('ASH-TKT-ABC123');
    expect(ok.body.messages).toHaveLength(1);
  });

  it('resolves safety reports only as admin and confirms rent payments only as recipient landlord', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/support/reports/${reportId}/status`)
      .set('x-test-role', 'owner')
      .set('x-test-user-id', userA)
      .send({ status: 'resolved' })
      .expect(403);

    const resolved = await request(app.getHttpServer())
      .patch(`/api/v1/support/reports/${reportId}/status`)
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId)
      .send({ status: 'resolved', adminNotes: 'Verified and suspended.' })
      .expect(200);
    expect(resolved.body.status).toBe('resolved');

    // Tenant cannot confirm payment sent to landlord
    await request(app.getHttpServer())
      .patch(`/api/v1/agreements/${agreementId}/payments/${paymentId}/confirm`)
      .set('x-test-role', 'renter')
      .set('x-test-user-id', userB)
      .expect(403);

    // Recipient landlord confirms payment
    const confirmed = await request(app.getHttpServer())
      .patch(`/api/v1/agreements/${agreementId}/payments/${paymentId}/confirm`)
      .set('x-test-role', 'owner')
      .set('x-test-user-id', userA)
      .expect(200);
    expect(confirmed.body.verificationStatus).toBe('confirmed_by_landlord');
  });
});

import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.factory';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

describe('Public Release Hardening Regression Suite (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const createdUserIds: string[] = [];
  const createdPropertyIds: string[] = [];
  const prefix = `prh-${Date.now()}`;

  let ownerToken: string;
  let ownerId: string;
  let renterToken: string;
  let renterId: string;
  let thirdUserToken: string;
  let thirdUserId: string;
  let adminToken: string;
  let adminId: string;

  async function registerAndOptionallyPromote(
    email: string,
    fullName: string,
    accountType: 'renter' | 'owner',
    promoteAdmin = false,
  ): Promise<{ token: string; userId: string }> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email,
        password: 'StrongPassword#2026',
        fullName,
        accountType,
      })
      .expect(HttpStatus.CREATED);

    const userId = res.body.user.id as string;
    createdUserIds.push(userId);

    if (!promoteAdmin) {
      return { token: res.body.accessToken as string, userId };
    }

    await prisma.user.update({ where: { id: userId }, data: { role: 'admin' } });
    await prisma.profile.update({ where: { id: userId }, data: { role: 'admin' } });

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email,
        password: 'StrongPassword#2026',
      })
      .expect(HttpStatus.OK);

    return { token: loginRes.body.accessToken as string, userId };
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    prisma = app.get<PrismaService>(PrismaService);

    const owner = await registerAndOptionallyPromote(
      `${prefix}-owner@example.com`,
      'Hardening Owner',
      'owner',
    );
    ownerToken = owner.token;
    ownerId = owner.userId;

    const renter = await registerAndOptionallyPromote(
      `${prefix}-renter@example.com`,
      'Hardening Renter',
      'renter',
    );
    renterToken = renter.token;
    renterId = renter.userId;

    const third = await registerAndOptionallyPromote(
      `${prefix}-third@example.com`,
      'Hardening Outsider',
      'renter',
    );
    thirdUserToken = third.token;
    thirdUserId = third.userId;

    const admin = await registerAndOptionallyPromote(
      `${prefix}-admin@example.com`,
      'Hardening Admin',
      'renter',
      true,
    );
    adminToken = admin.token;
    adminId = admin.userId;
  });

  afterAll(async () => {
    try {
      if (createdPropertyIds.length > 0) {
        await prisma.property.deleteMany({ where: { id: { in: createdPropertyIds } } });
      }
      if (createdUserIds.length > 0) {
        await prisma.safetyReport.deleteMany({
          where: {
            OR: [
              { reporterId: { in: createdUserIds } },
              { reportedUserId: { in: createdUserIds } },
            ],
          },
        });
        await prisma.supportTicket.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.tenancyAgreement.deleteMany({
          where: {
            OR: [{ landlordId: { in: createdUserIds } }, { tenantId: { in: createdUserIds } }],
          },
        });
        await prisma.auditLog.deleteMany({ where: { actorId: { in: createdUserIds } } });
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
    } finally {
      if (app) {
        await app.close();
      }
    }
  });

  describe('1. Property Moderation Bypass, Provider Role Enforcement & Public Address Masking', () => {
    it('blocks pending_review -> paused -> active moderation bypass while allowing approved re-activation', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/api/v1/properties')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Moderation Bypass Guard Apartment',
          description: 'Clean 2BHK near metro station with backup power.',
          category: 'flats_rooms',
          propertyType: 'apartment',
          roomType: 'entire_flat',
          furnishing: 'fully_furnished',
          locality: 'DLF Phase 2',
          city: 'Gurugram',
          state: 'Haryana',
          addressShort: 'Flat 402, Tower B, DLF Phase 2, Gurugram',
          rentAmount: 28000,
          providerType: 'owner',
          availableFrom: 'Immediately',
        })
        .expect(HttpStatus.CREATED);

      const propId = createRes.body.id as string;
      createdPropertyIds.push(propId);
      expect(createRes.body.status).toBe('pending_review');

      // Owner pauses unapproved listing
      await request(app.getHttpServer())
        .patch(`/api/v1/properties/${propId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ status: 'paused' })
        .expect(HttpStatus.OK);

      // Owner attempts to unpause into active without admin approval -> 403 Forbidden
      await request(app.getHttpServer())
        .patch(`/api/v1/properties/${propId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ status: 'active' })
        .expect(HttpStatus.FORBIDDEN);

      // Admin approves listing
      await request(app.getHttpServer())
        .patch(`/api/v1/properties/${propId}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'active', reason: 'Verified clean listing' })
        .expect(HttpStatus.OK);

      // Owner sees full addressShort, while public caller sees masked addressShort without flat number
      const ownerDetail = await request(app.getHttpServer())
        .get(`/api/v1/properties/${propId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(HttpStatus.OK);
      expect(ownerDetail.body.addressShort).toContain('Flat 402');

      const publicDetail = await request(app.getHttpServer())
        .get(`/api/v1/properties/${propId}`)
        .expect(HttpStatus.OK);
      expect(publicDetail.body.addressShort).not.toContain('402');
      expect(publicDetail.body.addressShort).toContain('DLF Phase 2');
    });

    it('restricts renter accounts to tenant_flatmate listings and enforces family_stays providerType=owner', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/properties')
        .set('Authorization', `Bearer ${renterToken}`)
        .send({
          title: 'Unauthorized Owner Claim Listing',
          description: 'Attempt by renter to impersonate owner listing.',
          category: 'flats_rooms',
          propertyType: 'apartment',
          roomType: 'entire_flat',
          furnishing: 'semi_furnished',
          locality: 'Indiranagar',
          city: 'Bengaluru',
          addressShort: 'Near 100 Feet Road',
          rentAmount: 22000,
          providerType: 'owner',
          availableFrom: 'Immediately',
        })
        .expect(HttpStatus.FORBIDDEN);

      await request(app.getHttpServer())
        .post('/api/v1/properties')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Invalid Family Stay Broker Provider',
          description: 'Family stay must declare providerType as owner.',
          category: 'family_stays',
          propertyType: 'villa',
          roomType: 'private_room',
          furnishing: 'fully_furnished',
          locality: 'Hauz Khas',
          city: 'Delhi NCR',
          addressShort: 'Near Deer Park',
          rentAmount: 19000,
          providerType: 'verified_manager',
          familyLivesOnProperty: true,
          availableFrom: 'Immediately',
        })
        .expect(HttpStatus.BAD_REQUEST);
    });
  });

  describe('2. Auth Cookie Refresh Hardening & Agreements State Machine', () => {
    it('prevents X-Client-Platform cookie exfiltration when Origin is present', async () => {
      const loginRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: `${prefix}-renter@example.com`,
          password: 'StrongPassword#2026',
        })
        .expect(HttpStatus.OK);

      const cookies = loginRes.headers['set-cookie'];
      expect(cookies).toBeDefined();

      const refreshRes = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Origin', 'http://localhost:5173')
        .set('X-Client-Platform', 'mobile')
        .set('Cookie', cookies)
        .send({})
        .expect(HttpStatus.OK);

      expect(refreshRes.body.accessToken).toBeDefined();
      expect(refreshRes.body.refreshToken).toBeUndefined();
    });

    it('enforces agreement transition state machine and rejects third-party payment spoofing', async () => {
      const propRes = await request(app.getHttpServer())
        .post('/api/v1/properties')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Agreement Guard 2BHK Flat',
          description: 'Residential apartment for lease workflow regression test.',
          category: 'flats_rooms',
          propertyType: 'apartment',
          roomType: 'entire_flat',
          furnishing: 'semi_furnished',
          locality: 'Sector 43',
          city: 'Gurugram',
          addressShort: 'Near Huda City Metro',
          rentAmount: 24000,
          providerType: 'owner',
          availableFrom: 'Immediately',
        })
        .expect(HttpStatus.CREATED);
      createdPropertyIds.push(propRes.body.id);

      const agrRes = await request(app.getHttpServer())
        .post('/api/v1/agreements')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          propertyId: propRes.body.id,
          tenantId: renterId,
          monthlyRent: 24000,
          securityDeposit: 48000,
          startDate: '2026-12-01',
        })
        .expect(HttpStatus.CREATED);
      const agreementId = agrRes.body.id as string;

      // Tenant cannot unilaterally activate draft agreement
      await request(app.getHttpServer())
        .patch(`/api/v1/agreements/${agreementId}/status`)
        .set('Authorization', `Bearer ${renterToken}`)
        .send({ agreementStatus: 'active' })
        .expect(HttpStatus.FORBIDDEN);

      // Spoofed third-party payer/recipient rejected
      await request(app.getHttpServer())
        .post(`/api/v1/agreements/${agreementId}/payments`)
        .set('Authorization', `Bearer ${renterToken}`)
        .send({
          payerId: thirdUserId,
          recipientId: ownerId,
          amount: 24000,
          paymentCategory: 'monthly_rent',
          paymentDate: '2026-12-05',
        })
        .expect(HttpStatus.FORBIDDEN);

      // Landlord activates agreement, cannot revert to draft, can terminate, cannot revive terminated
      await request(app.getHttpServer())
        .patch(`/api/v1/agreements/${agreementId}/status`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ agreementStatus: 'active' })
        .expect(HttpStatus.OK);

      await request(app.getHttpServer())
        .patch(`/api/v1/agreements/${agreementId}/status`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ agreementStatus: 'draft' })
        .expect(HttpStatus.BAD_REQUEST);

      await request(app.getHttpServer())
        .patch(`/api/v1/agreements/${agreementId}/status`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ agreementStatus: 'terminated' })
        .expect(HttpStatus.OK);

      await request(app.getHttpServer())
        .patch(`/api/v1/agreements/${agreementId}/status`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ agreementStatus: 'active' })
        .expect(HttpStatus.BAD_REQUEST);
    });
  });

  describe('3. Support Internal Notes, Admin RBAC & Dispute Finalization', () => {
    it('hides isInternal ticket messages from non-admin users and enforces admin RolesGuard', async () => {
      const tktRes = await request(app.getHttpServer())
        .post('/api/v1/support/tickets')
        .set('Authorization', `Bearer ${renterToken}`)
        .send({
          category: 'payment_issue',
          subject: 'Need receipt clarification',
          description: 'Please verify transaction reference status.',
        })
        .expect(HttpStatus.CREATED);
      const ticketId = tktRes.body.id as string;

      await prisma.ticketMessage.create({
        data: {
          ticketId,
          senderId: adminId,
          senderName: 'Moderation Staff',
          senderRole: 'admin',
          message: 'CONFIDENTIAL INTERNAL ESCALATION NOTE',
          isInternal: true,
        },
      });

      const userView = await request(app.getHttpServer())
        .get(`/api/v1/support/tickets/${ticketId}`)
        .set('Authorization', `Bearer ${renterToken}`)
        .expect(HttpStatus.OK);
      expect(userView.body.messages.some((m: any) => m.message.includes('CONFIDENTIAL INTERNAL'))).toBe(
        false,
      );

      const adminView = await request(app.getHttpServer())
        .get(`/api/v1/support/tickets/${ticketId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(HttpStatus.OK);
      expect(adminView.body.messages.some((m: any) => m.message.includes('CONFIDENTIAL INTERNAL'))).toBe(
        true,
      );

      // Non-admin status mutation fails with 403
      await request(app.getHttpServer())
        .patch(`/api/v1/support/tickets/${ticketId}/status`)
        .set('Authorization', `Bearer ${thirdUserToken}`)
        .send({ status: 'resolved' })
        .expect(HttpStatus.FORBIDDEN);
    });
  });

  describe('4. Visits, Inquiries, Connect Enum Queries & Signed Local Media Vault', () => {
    it('masks pending visit phones & inquiry emails until confirmation/acceptance', async () => {
      await prisma.profile.update({
        where: { id: ownerId },
        data: { phoneNumber: '+919811112222' },
      });
      await prisma.profile.update({
        where: { id: renterId },
        data: { phoneNumber: '+919822223333' },
      });

      const propRes = await request(app.getHttpServer())
        .post('/api/v1/properties')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Visit & Inquiry Privacy Apartment',
          description: 'Privacy-enforced rental unit for visit & inquiry masking check.',
          category: 'flats_rooms',
          propertyType: 'apartment',
          roomType: 'private_room',
          furnishing: 'fully_furnished',
          locality: 'Malviya Nagar',
          city: 'Delhi NCR',
          addressShort: 'Near Malviya Nagar Metro',
          rentAmount: 19000,
          providerType: 'owner',
          availableFrom: 'Immediately',
        })
        .expect(HttpStatus.CREATED);
      const propId = propRes.body.id as string;
      createdPropertyIds.push(propId);

      // Schedule future visit -> host sees masked visitorPhone before confirm
      const futureVisitIso = new Date(Date.now() + 3 * 86400_000).toISOString();
      const visitRes = await request(app.getHttpServer())
        .post('/api/v1/visits')
        .set('Authorization', `Bearer ${renterToken}`)
        .send({
          propertyId: propId,
          scheduledAt: futureVisitIso,
          visitorMessage: 'Would like to tour at 5 PM.',
        })
        .expect(HttpStatus.CREATED);

      expect(visitRes.body.hostPhone).toContain('***');
      expect(visitRes.body.hostPhone).not.toContain('9811112222');

      const confirmRes = await request(app.getHttpServer())
        .patch(`/api/v1/visits/${visitRes.body.id}/status`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ action: 'confirm' })
        .expect(HttpStatus.OK);
      expect(confirmRes.body.hostPhone).toBe('+919811112222');

      // Send inquiry -> host sees masked email until accepted
      const inqRes = await request(app.getHttpServer())
        .post('/api/v1/inquiries')
        .set('Authorization', `Bearer ${renterToken}`)
        .send({
          propertyId: propId,
          senderName: 'Hardening Renter',
          senderPhone: '+919822223333',
          senderEmail: 'secret.renter.email@example.com',
          message: 'Interested in moving in next week.',
        })
        .expect(HttpStatus.CREATED);

      const receivedBefore = await request(app.getHttpServer())
        .get('/api/v1/inquiries/received')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(HttpStatus.OK);
      const pendingInq = receivedBefore.body.find((i: any) => i.id === inqRes.body.id);
      expect(pendingInq.senderEmail).toContain('***');
      expect(pendingInq.senderEmail).not.toBe('secret.renter.email@example.com');

      const acceptRes = await request(app.getHttpServer())
        .patch(`/api/v1/inquiries/${inqRes.body.id}/status`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ status: 'accepted' })
        .expect(HttpStatus.OK);
      expect(acceptRes.body.senderEmail).toBe('secret.renter.email@example.com');
    });

    it('rejects invalid Connect enum query filters with 400 and serves valid enum filters with 200', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/connect/discover?sleepRoutine=InvalidMode')
        .expect(HttpStatus.BAD_REQUEST);

      await request(app.getHttpServer())
        .get('/api/v1/connect/discover?foodHabit=Vegetarian&sleepRoutine=Early%20Bird&cleanliness=Spotless&roomType=private_room')
        .expect(HttpStatus.OK);
    });

    it('rejects PDF into public photo bucket and completes signed local PUT -> confirm -> GET download', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/media/presigned-upload')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          bucket: 'property-photos',
          contentType: 'application/pdf',
          fileName: 'malicious.pdf',
          sizeBytes: 1024,
        })
        .expect(HttpStatus.BAD_REQUEST);

      const presignRes = await request(app.getHttpServer())
        .post('/api/v1/media/presigned-upload')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          bucket: 'rental-documents',
          contentType: 'application/pdf',
          fileName: 'lease-agreement.pdf',
          sizeBytes: 16,
        })
        .expect(HttpStatus.OK);

      const uploadUrl = new URL(presignRes.body.uploadUrl);
      const pdfBytes = Buffer.from('%PDF-1.4\n%%EOF\n');

      // Tampered signature must fail
      await request(app.getHttpServer())
        .put(`${uploadUrl.pathname}${uploadUrl.search.replace(/sig=[^&]+/, 'sig=0000bad')}`)
        .set('Content-Type', 'application/pdf')
        .send(pdfBytes)
        .expect(HttpStatus.FORBIDDEN);

      // Valid signed upload succeeds
      await request(app.getHttpServer())
        .put(`${uploadUrl.pathname}${uploadUrl.search}`)
        .set('Content-Type', 'application/pdf')
        .send(pdfBytes)
        .expect(HttpStatus.OK);

      await request(app.getHttpServer())
        .post('/api/v1/media/confirm')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ assetId: presignRes.body.assetId })
        .expect(HttpStatus.OK);

      const dlMeta = await request(app.getHttpServer())
        .get(`/api/v1/media/${presignRes.body.assetId}/download`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(HttpStatus.OK);
      expect(dlMeta.body.expiresInSeconds).toBe(300);

      await request(app.getHttpServer())
        .get(`/api/v1/media/${presignRes.body.assetId}/download`)
        .set('Authorization', `Bearer ${thirdUserToken}`)
        .expect(HttpStatus.FORBIDDEN);

      const dlUrl = new URL(dlMeta.body.downloadUrl);
      const fileRes = await request(app.getHttpServer())
        .get(`${dlUrl.pathname}${dlUrl.search}`)
        .expect(HttpStatus.OK);
      expect(Buffer.from(fileRes.body).toString('utf8')).toContain('%PDF-1.4');
    });
  });
});

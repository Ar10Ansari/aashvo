import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { apiClient } from '../services/apiClient';
import {
  uploadPropertyPhoto,
  uploadSupportAttachment,
} from '../services/storageService';
import {
  fetchAllPropertiesForAdminFromBackend,
} from '../services/marketplaceService';
import {
  createGuestSupportTicketInBackend,
  fetchAllSupportTicketsForAdminFromBackend,
  lookupGuestSupportTicketFromBackend,
  resolveSafetyReportInBackend,
} from '../services/supportService';
import {
  confirmPaymentByLandlord,
  fetchPaymentsForAgreement,
  fetchReviewsForAgreement,
  setBackendAvailableOverrideForTesting,
} from '../services/rentalTrustService';
import type { User } from '../types';

describe('Phase 2 NestJS Authoritative Boundary & Upload Consolidation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    apiClient.clearSession();
    setBackendAvailableOverrideForTesting(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    apiClient.clearSession();
    setBackendAvailableOverrideForTesting(null);
  });

  it('routes uploadPropertyPhoto & uploadSupportAttachment through NestJS presigned upload when authenticated', async () => {
    apiClient.setAccessToken('test-jwt-token');

    const postSpy = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValueOnce({
        assetId: 'asset-1',
        uploadUrl: 'https://upload.example.test/signed-put',
        publicUrl: 'https://assets.aashvo.in/property-photos/photo1.jpg',
        objectKey: 'property-photos/photo1.jpg',
        headers: { 'Content-Type': 'image/jpeg' },
      })
      .mockResolvedValueOnce({ id: 'asset-1', status: 'verified' })
      .mockResolvedValueOnce({
        assetId: 'asset-2',
        uploadUrl: 'https://upload.example.test/signed-put-2',
        publicUrl: null,
        objectKey: 'support-attachments/receipt.pdf',
      })
      .mockResolvedValueOnce({ id: 'asset-2', status: 'verified' });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({ ok: true, status: 200 } as Response);

    const photoBlob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
    const propRes = await uploadPropertyPhoto(photoBlob, 'user-1', 'room.jpg', 'image/jpeg');
    expect(propRes.success).toBe(true);
    expect(propRes.publicUrl).toBe('https://assets.aashvo.in/property-photos/photo1.jpg');

    const pdfBlob = new Blob([new Uint8Array([4, 5, 6])], { type: 'application/pdf' });
    const supRes = await uploadSupportAttachment(pdfBlob, 'user-1', 'receipt.pdf', 'application/pdf');
    expect(supRes.success).toBe(true);
    expect(supRes.path).toBe('support-attachments/receipt.pdf');

    expect(postSpy).toHaveBeenCalledWith('/media/presigned-upload', expect.objectContaining({ bucket: 'property-photos' }));
    expect(postSpy).toHaveBeenCalledWith('/media/presigned-upload', expect.objectContaining({ bucket: 'support-attachments' }));
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('sends GuestSupportTicketDto-compliant fields (userName/userEmail) & queries NestJS admin/guest endpoints', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      id: 'tkt-1',
      ticketNumber: 'ASH-TKT-0001',
      userEmail: 'guest@aashvo.in',
      userName: 'Guest Tester',
      category: 'verification',
      subject: 'Need help',
      description: 'Verification pending since morning',
      status: 'open',
      priority: 'medium',
      attachments: [],
      messages: [],
      createdAt: '2026-12-15T10:00:00Z',
      updatedAt: '2026-12-15T10:00:00Z',
    });

    const created = await createGuestSupportTicketInBackend({
      guestEmail: 'guest@aashvo.in',
      guestName: 'Guest Tester',
      category: 'verification',
      subject: 'Need help',
      description: 'Verification pending since morning',
    });
    expect(created.success).toBe(true);
    expect(postSpy).toHaveBeenCalledWith('/support/tickets/guest', {
      userEmail: 'guest@aashvo.in',
      userName: 'Guest Tester',
      category: 'verification',
      subject: 'Need help',
      description: 'Verification pending since morning',
    });

    vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce({
        id: 'tkt-1',
        ticketNumber: 'ASH-TKT-0001',
        userEmail: 'guest@aashvo.in',
        userName: 'Guest Tester',
        category: 'verification',
        subject: 'Need help',
        description: 'Verification pending',
        status: 'open',
        priority: 'medium',
        attachments: [],
        messages: [],
        createdAt: '2026-12-15T10:00:00Z',
        updatedAt: '2026-12-15T10:00:00Z',
      });

    expect((await fetchAllPropertiesForAdminFromBackend()).success).toBe(true);
    expect((await fetchAllSupportTicketsForAdminFromBackend()).success).toBe(true);
    expect((await lookupGuestSupportTicketFromBackend('ash-tkt-0001', 'GUEST@AASHVO.IN')).success).toBe(true);

    vi.spyOn(apiClient, 'patch').mockResolvedValueOnce({
      id: 'rep-1',
      targetType: 'listing',
      targetId: 'prop-1',
      targetTitle: 'Fake Room',
      reasonCode: 'scam_fraud',
      details: 'Asked advance',
      status: 'resolved',
      priority: 'urgent',
      createdAt: '2026-12-15T10:00:00Z',
    });
    const repRes = await resolveSafetyReportInBackend({ reportId: 'rep-1', status: 'resolved' });
    expect(repRes.success).toBe(true);
    expect(repRes.report?.status).toBe('resolved');
  });

  it('routes Rental Trust reads & landlord payment confirmation strictly to NestJS when JWT is present', async () => {
    apiClient.setAccessToken('test-jwt-token');
    const getSpy = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValueOnce({
      id: 'pay-1',
      verificationStatus: 'confirmed_by_landlord',
    });

    const landlord: User = {
      id: 'usr-landlord',
      name: 'Landlord',
      email: 'l@aashvo.test',
      role: 'owner',
      emailVerified: true,
      phoneVerified: true,
    };

    expect((await fetchPaymentsForAgreement('ag-1')).success).toBe(true);
    expect((await fetchReviewsForAgreement('ag-1')).success).toBe(true);
    expect((await confirmPaymentByLandlord('pay-1', landlord, 'ag-1')).success).toBe(true);
    expect(getSpy).toHaveBeenCalledWith('/agreements/ag-1/payments');
    expect(getSpy).toHaveBeenCalledWith('/reviews/agreement/ag-1');
    expect(patchSpy).toHaveBeenCalledWith('/agreements/ag-1/payments/pay-1/confirm');
  });
});

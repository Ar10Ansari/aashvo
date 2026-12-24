import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  Property,
  Flatmate,
  PropertyFilterState,
  User,
  ListingReport,
  ConnectRequest,
  ListingStatus,
  DiscoveryTab,
  SupportTicket,
  SafetyReport,
  TicketStatus,
  TicketPriority,
} from '../types';
import {
  generateTicketNumber,
  determineTicketPriority,
  canTransitionTicketStatus,
  getReportPriorityAndLabel,
  isDuplicateReport,
  dispatchSupportNotification,
  createSupportTicketInBackend,
  createGuestSupportTicketInBackend,
  addTicketMessageInBackend,
  addGuestTicketReplyInBackend,
  updateTicketStatusInBackend,
  fetchMySupportTicketsFromBackend,
  fetchAllSupportTicketsForAdminFromBackend,
  fetchSafetyReportsForAdminFromBackend,
  resolveSafetyReportInBackend,
  submitSafetyReportToBackend,
  createSupportTicketInSupabase,
  createSafetyReportInSupabase,
  fetchSupportTicketsFromSupabase,
  addTicketMessageInSupabase,
  updateTicketStatusInSupabase,
  updateTicketPriorityInSupabase,
  assignTicketInSupabase,
  fetchAllSupportTicketsForAdminFromSupabase,
  fetchSafetyReportsForAdminFromSupabase,
  resolveSafetyReportInSupabase,
} from '../services/supportService';
import { uploadSupportAttachment } from '../services/storageService';
import { supabase, isLiveBackendConfigured } from '../services/supabase';
import {
  fetchPropertiesFromBackend,
  fetchMyPropertiesFromBackend,
  fetchAllPropertiesForAdminFromBackend,
  fetchFlatmatesFromBackend,
  createPropertyInBackend,
  updatePropertyInBackend,
  moderatePropertyInBackend,
  sendInquiryToBackend,
  fetchPropertiesFromSupabase,
  fetchAllPropertiesForAdminFromSupabase,
  fetchFlatmatesFromSupabase,
} from '../services/marketplaceService';
import {
  sanitizeStoredUser,
  canPerformAdminAction,
  isTrustedAdminSession,
} from '../services/authorizationService';
import {
  ensureUserProfileExists,
  parseOAuthErrorFromUrl,
  signOutWithBackend,
} from '../services/authService';
import { apiClient } from '../services/apiClient';
import { bootDiscovery } from '../routing/entryState';
import { replaceAddress } from '../routing/historySync';
import { useRouteLookup, type RouteLookup } from '../routing/useRouteLookup';
import type { AppRoute } from '../utils/appRoutes';
import { marketplaceProfileService } from '../services/marketplaceProfileService';
import type {
  MarketplaceProfileType,
  MarketplaceProfileView,
  ProfileCompletionBreakdown,
} from '@aashvo/contracts';

export type ToastVariant = 'success' | 'error' | 'info';

interface AppContextType {
  properties: Property[];
  flatmates: Flatmate[];
  filters: PropertyFilterState;
  setFilters: React.Dispatch<React.SetStateAction<PropertyFilterState>>;
  resetFilters: () => void;
  activeTab: DiscoveryTab;
  setActiveTab: (tab: DiscoveryTab) => void;
  selectedProperty: Property | null;
  setSelectedProperty: (prop: Property | null) => void;
  selectedFlatmate: Flatmate | null;
  setSelectedFlatmate: (flatmate: Flatmate | null) => void;
  /** A listing or profile asked for by its address that is loading or could not be shown. */
  routeLookup: RouteLookup | null;
  /** Shows the page an address names: home, a listing or a flatmate profile. */
  showRoute: (route: AppRoute) => void;
  closeRouteLookup: () => void;
  retryRouteLookup: () => void;
  isDeadRoutePath: (path: string) => boolean;
  isListPropertyOpen: boolean;
  setIsListPropertyOpen: (open: boolean) => void;
  isAdminOpen: boolean;
  setIsAdminOpen: (open: boolean) => void;
  isAuthOpen: boolean;
  setIsAuthOpen: (open: boolean) => void;
  authModalMode: 'signin' | 'signup' | 'forgot' | 'recovery';
  setAuthModalMode: (mode: 'signin' | 'signup' | 'forgot' | 'recovery') => void;
  openAuthModal: (mode?: 'signin' | 'signup' | 'forgot' | 'recovery') => void;
  isHelpOpen: boolean;
  setIsHelpOpen: (open: boolean) => void;
  isRentalTrustOpen: boolean;
  setIsRentalTrustOpen: (open: boolean) => void;
  isConnectOpen: boolean;
  setIsConnectOpen: (open: boolean) => void;
  connectInitialTab: 'discover' | 'matches' | 'chat' | 'settings';
  openConnectModal: (tab?: 'discover' | 'matches' | 'chat' | 'settings') => void;
  isMyActivityOpen: boolean;
  setIsMyActivityOpen: (open: boolean) => void;
  myActivityInitialTab: 'visits' | 'agreements' | 'checklists' | 'verifications';
  openMyActivityModal: (tab?: 'visits' | 'agreements' | 'checklists' | 'verifications') => void;
  isCalculatorOpen: boolean;
  setIsCalculatorOpen: (open: boolean) => void;
  isSavedOpen: boolean;
  setIsSavedOpen: (open: boolean) => void;
  comparedPropertyIds: string[];
  toggleCompareProperty: (propertyId: string) => void;
  clearCompareProperties: () => void;
  isCompareModalOpen: boolean;
  setIsCompareModalOpen: (open: boolean) => void;
  isLegalModalOpen: boolean;
  setIsLegalModalOpen: (open: boolean) => void;
  legalModalTab: 'privacy' | 'terms' | 'safety';
  openLegalModal: (tab?: 'privacy' | 'terms' | 'safety') => void;
  // Marketplace Profiles & Progressive Onboarding
  marketplaceProfiles: MarketplaceProfileView[];
  activeMarketplaceProfile: MarketplaceProfileView | null;
  switchMarketplaceProfile: (type: MarketplaceProfileType) => Promise<MarketplaceProfileView>;
  refreshMarketplaceProfiles: () => Promise<void>;
  isMyProfileOpen: boolean;
  setIsMyProfileOpen: (open: boolean) => void;
  openMyProfileModal: () => void;
  isOnboardingOpen: boolean;
  setIsOnboardingOpen: (open: boolean) => void;
  openOnboardingModal: (initialStep?: number) => void;
  onboardingInitialStep: number;
  profileCompletion: ProfileCompletionBreakdown | null;
  refreshProfileCompletion: () => Promise<void>;
  reportingTarget: { type: 'listing' | 'flatmate' | 'user'; id: string; title: string } | null;
  setReportingTarget: (
    target: { type: 'listing' | 'flatmate' | 'user'; id: string; title: string } | null,
  ) => void;
  currentUser: User | null;
  setCurrentUser: (user: User | null) => void;
  loginAs: (role: 'renter' | 'owner' | 'broker', name?: string) => void;
  logout: () => void;
  reports: ListingReport[];
  submitReport: (listingId: string, listingTitle: string, reason: string, notes: string) => void;
  resolveReport: (reportId: string) => void;
  // Enhanced Safety Reports
  safetyReports: SafetyReport[];
  submitSafetyReport: (
    report: Omit<SafetyReport, 'id' | 'createdAt' | 'status' | 'reasonLabel' | 'priority'>,
  ) => Promise<{
    success: boolean;
    message: string;
    reportId?: string;
  }>;
  resolveSafetyReport: (
    reportId: string,
    action: 'resolved' | 'dismissed',
    adminNotes?: string,
  ) => Promise<boolean>;
  // Support Tickets System
  supportTickets: SupportTicket[];
  createSupportTicket: (
    ticket: Omit<
      SupportTicket,
      | 'id'
      | 'ticketNumber'
      | 'createdAt'
      | 'updatedAt'
      | 'messages'
      | 'auditEvents'
      | 'status'
      | 'priority'
    > & {
      priority?: TicketPriority;
      turnstileToken?: string | null;
    },
    initialMessage?: string,
  ) => Promise<SupportTicket>;
  addTicketMessage: (
    ticketId: string,
    message: string,
    isInternal?: boolean,
    senderRole?: 'user' | 'support' | 'admin',
    guestContext?: { ticketNumber?: string; userEmail?: string; senderName?: string },
  ) => Promise<boolean>;
  updateTicketStatus: (
    ticketId: string,
    newStatus: TicketStatus,
    adminNotes?: string,
  ) => Promise<boolean>;
  updateTicketPriority: (ticketId: string, newPriority: TicketPriority) => Promise<boolean>;
  assignTicket: (ticketId: string, adminId: string, adminName: string) => Promise<boolean>;
  updatePropertyStatus: (
    id: string,
    status: ListingStatus,
    options?: { skipBackendSync?: boolean },
  ) => void;
  addProperty: (
    property: Omit<Property, 'id' | 'status' | 'lastVerifiedDate'>,
    options?: { asDraft?: boolean },
  ) => Promise<boolean>;
  connectRequests: ConnectRequest[];
  submitConnectRequest: (
    req: Omit<ConnectRequest, 'id' | 'createdAt'>,
  ) => Promise<{ success: boolean; error?: string }>;
  isLoadingData: boolean;
  /** Plain-language message when listings and/or flatmate profiles could not be loaded. */
  dataLoadError: string | null;
  /** Which public resource failed to load, so screens never present a failed load as an empty marketplace. */
  dataLoadFailures: MarketplaceLoadFailures;
  retryDataLoad: () => void;
  toast: string | null;
  toastVariant: ToastVariant;
  /** Errors are announced assertively and stay up longer; the variant defaults to 'success'. */
  showToast: (msg: string, variant?: ToastVariant) => void;
  dismissToast: () => void;
}

const defaultFilters: PropertyFilterState = {
  searchQuery: '',
  locality: 'All Localities',
  city: 'All Cities',
  roomType: 'all',
  maxBudget: 60000,
  furnishing: 'all',
  providerType: 'all',
  genderPreference: 'all',
};

export interface MarketplaceLoadFailures {
  properties: boolean;
  flatmates: boolean;
}

const NO_LOAD_FAILURES: MarketplaceLoadFailures = { properties: false, flatmates: false };

function describeMarketplaceLoadFailure(failures: MarketplaceLoadFailures): string | null {
  if (failures.properties && failures.flatmates) {
    return "Aashvo isn't responding right now, so listings and flatmate profiles are unavailable. Check your connection or try again in a moment.";
  }
  if (failures.properties) {
    return "Aashvo didn't return property listings. Check your connection or try again in a moment.";
  }
  if (failures.flatmates) {
    return "Aashvo didn't return flatmate profiles. Check your connection or try again in a moment.";
  }
  return null;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [properties, setProperties] = useState<Property[]>([]);
  const [flatmates, setFlatmates] = useState<Flatmate[]>([]);
  const [reports, setReports] = useState<ListingReport[]>([]);
  const [connectRequests, setConnectRequests] = useState<ConnectRequest[]>([]);
  // The public marketplace load always runs on mount, so start in the loading state
  // rather than flashing an "empty marketplace" frame before the first fetch begins.
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);
  const [dataLoadError, setDataLoadError] = useState<string | null>(null);
  const [dataLoadFailures, setDataLoadFailures] =
    useState<MarketplaceLoadFailures>(NO_LOAD_FAILURES);
  // A shared or reloaded address says which view to start with.
  const [filters, setFilters] = useState<PropertyFilterState>(() => ({
    ...defaultFilters,
    ...bootDiscovery().filters,
  }));
  const [activeTab, setActiveTab] = useState<DiscoveryTab>(() => bootDiscovery().tab);
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [selectedFlatmate, setSelectedFlatmate] = useState<Flatmate | null>(null);
  const [isListPropertyOpen, setIsListPropertyOpen] = useState<boolean>(false);
  const [isAdminOpen, setIsAdminOpen] = useState<boolean>(false);
  const [isAuthOpen, setIsAuthOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup' | 'forgot' | 'recovery'>(
    'signin',
  );
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [isRentalTrustOpen, setIsRentalTrustOpen] = useState<boolean>(false);
  const [isConnectOpen, setIsConnectOpen] = useState<boolean>(false);
  const [connectInitialTab, setConnectInitialTab] = useState<
    'discover' | 'matches' | 'chat' | 'settings'
  >('discover');
  const [isMyActivityOpen, setIsMyActivityOpen] = useState<boolean>(false);
  const [myActivityInitialTab, setMyActivityInitialTab] = useState<
    'visits' | 'agreements' | 'checklists' | 'verifications'
  >('visits');
  const [isCalculatorOpen, setIsCalculatorOpen] = useState<boolean>(false);
  const [isSavedOpen, setIsSavedOpen] = useState<boolean>(false);
  const [comparedPropertyIds, setComparedPropertyIds] = useState<string[]>([]);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState<boolean>(false);
  const [isLegalModalOpen, setIsLegalModalOpen] = useState<boolean>(false);
  const [legalModalTab, setLegalModalTab] = useState<'privacy' | 'terms' | 'safety'>('privacy');
  const [toast, setToast] = useState<string | null>(null);
  const [toastVariant, setToastVariant] = useState<ToastVariant>('success');
  const [toastSeq, setToastSeq] = useState(0);

  // Marketplace Profiles & Onboarding State
  const [marketplaceProfiles, setMarketplaceProfiles] = useState<MarketplaceProfileView[]>([]);
  const [isMyProfileOpen, setIsMyProfileOpen] = useState<boolean>(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(false);
  const [onboardingInitialStep, setOnboardingInitialStep] = useState<number>(1);
  const [profileCompletion, setProfileCompletion] = useState<ProfileCompletionBreakdown | null>(
    null,
  );

  const activeMarketplaceProfile =
    marketplaceProfiles.find((p) => p.isCurrentActive) || marketplaceProfiles[0] || null;

  const refreshMarketplaceProfiles = async () => {
    try {
      const profiles = await marketplaceProfileService.getMyMarketplaceProfiles();
      setMarketplaceProfiles(profiles);
      const comp = await marketplaceProfileService.getProfileCompletion();
      setProfileCompletion(comp);
    } catch {
      // Ignored
    }
  };

  const refreshProfileCompletion = async () => {
    try {
      const comp = await marketplaceProfileService.getProfileCompletion();
      setProfileCompletion(comp);
    } catch {
      // Ignored
    }
  };

  const switchMarketplaceProfile = async (
    type: MarketplaceProfileType,
  ): Promise<MarketplaceProfileView> => {
    const updated = await marketplaceProfileService.switchMarketplaceProfile(type);
    await refreshMarketplaceProfiles();
    return updated;
  };

  const openMyProfileModal = () => {
    setIsMyProfileOpen(true);
  };

  const openOnboardingModal = (initialStep?: number) => {
    if (initialStep !== undefined) {
      setOnboardingInitialStep(initialStep);
    }
    setIsOnboardingOpen(true);
  };

  const [reportingTarget, setReportingTarget] = useState<{
    type: 'listing' | 'flatmate' | 'user';
    id: string;
    title: string;
  } | null>(null);

  // 1. Support Tickets State
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);

  // 2. Safety Reports State
  const [safetyReports, setSafetyReports] = useState<SafetyReport[]>([]);

  // Synchronize support and safety states to localStorage
  useEffect(() => {
    if (isLiveBackendConfigured) return;
    localStorage.setItem('aashvo_support_tickets', JSON.stringify(supportTickets));
  }, [supportTickets]);

  useEffect(() => {
    if (isLiveBackendConfigured) return;
    localStorage.setItem('aashvo_safety_reports', JSON.stringify(safetyReports));
  }, [safetyReports]);

  // Support Ticket Handlers
  const createSupportTicket = async (
    ticketData: Omit<
      SupportTicket,
      | 'id'
      | 'ticketNumber'
      | 'createdAt'
      | 'updatedAt'
      | 'messages'
      | 'auditEvents'
      | 'status'
      | 'priority'
    > & {
      priority?: TicketPriority;
      turnstileToken?: string | null;
    },
    initialMessage?: string,
  ): Promise<SupportTicket> => {
    const ticketNumber = generateTicketNumber();
    const now = new Date().toISOString();
    const priority =
      ticketData.priority ||
      determineTicketPriority(ticketData.category, ticketData.subject, ticketData.description);

    const initialThreadMessage = initialMessage
      ? [
          {
            id: `msg-${Date.now()}`,
            ticketId: `tkt-${Date.now()}`,
            senderId: ticketData.userId,
            senderName: ticketData.userName,
            senderRole: 'user' as const,
            message: initialMessage,
            isInternal: false,
            createdAt: now,
          },
        ]
      : [];

    const newTicket: SupportTicket = {
      ...ticketData,
      id: `tkt-${Date.now()}`,
      ticketNumber,
      priority,
      status: 'open',
      attachments: ticketData.attachments || [],
      createdAt: now,
      updatedAt: now,
      messages: initialThreadMessage,
      auditEvents: [
        {
          id: `aud-${Date.now()}`,
          ticketId: `tkt-${Date.now()}`,
          actorId: ticketData.userId,
          actorName: ticketData.userName,
          action: 'ticket_created',
          notes: `Created via Help Centre (${ticketData.category})`,
          createdAt: now,
        },
      ],
    };

    // 1. Authoritative NestJS REST endpoint (including media attachment upload when signed in)
    if (!currentUser?.isDemo) {
      try {
        const uploadedAttachmentUrls: string[] = [];
        if (ticketData.attachments && ticketData.attachments.length > 0 && currentUser) {
          for (const attachment of ticketData.attachments) {
            if (attachment.url?.startsWith('data:')) {
              const resp = await fetch(attachment.url);
              const blob = await resp.blob();
              const uploaded = await uploadSupportAttachment(
                blob,
                currentUser.id,
                attachment.name,
                attachment.type,
              );
              if (!uploaded.success) {
                throw new Error(uploaded.error || `Failed to upload ${attachment.name}`);
              }
              if (uploaded.publicUrl) {
                uploadedAttachmentUrls.push(uploaded.publicUrl);
              } else if (uploaded.path) {
                uploadedAttachmentUrls.push(`https://assets.aashvo.in/${uploaded.path}`);
              }
            } else if (attachment.url?.startsWith('http')) {
              uploadedAttachmentUrls.push(attachment.url);
            }
          }
        }

        const isGuest = !currentUser;
        const backendResult = isGuest
          ? await createGuestSupportTicketInBackend({
              userEmail: ticketData.userEmail,
              userName: ticketData.userName,
              userPhone: ticketData.userPhone,
              category: ticketData.category,
              subject: ticketData.subject,
              description: ticketData.description,
              referenceListingId: ticketData.referenceListingId,
              attachments: uploadedAttachmentUrls,
              turnstileToken: ticketData.turnstileToken,
            })
          : await createSupportTicketInBackend({
              category: ticketData.category,
              subject: ticketData.subject,
              description: ticketData.description,
              priority,
              referenceListingId: ticketData.referenceListingId,
              referenceUserId: ticketData.referenceUserId,
              attachments: uploadedAttachmentUrls,
            });

        if (backendResult.success && backendResult.ticket) {
          setSupportTickets((prev) => [backendResult.ticket!, ...prev]);
          dispatchSupportNotification('ticket_created', {
            ticketNumber: backendResult.ticket.ticketNumber,
            recipientEmail: backendResult.ticket.userEmail,
            subject: backendResult.ticket.subject,
          });
          showToast(
            `Support ticket ${backendResult.ticket.ticketNumber} created! Our team will respond shortly.`,
          );
          return backendResult.ticket;
        }

        if (import.meta.env.PROD || apiClient.getAccessToken()) {
          throw new Error(backendResult.error || 'Support ticket could not be persisted.');
        }
      } catch (err) {
        if (import.meta.env.PROD || apiClient.getAccessToken()) {
          throw err instanceof Error ? err : new Error('Support ticket could not be persisted.');
        }
      }
    }

    if (
      !apiClient.getAccessToken() &&
      !import.meta.env.PROD &&
      isLiveBackendConfigured &&
      supabase &&
      !currentUser?.isDemo
    ) {
      const result = await createSupportTicketInSupabase(
        { ...ticketData, priority },
        initialMessage,
      );
      if (!result.success || !result.ticket) {
        throw new Error(result.error || 'Support ticket could not be persisted.');
      }
      setSupportTickets((prev) => [result.ticket!, ...prev]);
      dispatchSupportNotification('ticket_created', {
        ticketNumber: result.ticket.ticketNumber,
        recipientEmail: result.ticket.userEmail,
        subject: result.ticket.subject,
      });
      showToast(
        `Support ticket ${result.ticket.ticketNumber} created! Our team will respond shortly.`,
      );
      return result.ticket;
    }

    if (import.meta.env.PROD) {
      throw new Error('Live backend is unavailable. Cannot submit support ticket in production.');
    }

    setSupportTickets((prev) => [newTicket, ...prev]);

    dispatchSupportNotification('ticket_created', {
      ticketNumber,
      recipientEmail: ticketData.userEmail,
      subject: ticketData.subject,
    });

    showToast(`Support ticket ${ticketNumber} created! Our team will respond shortly.`);
    return newTicket;
  };

  const addTicketMessage = async (
    ticketId: string,
    message: string,
    isInternal: boolean = false,
    senderRole: 'user' | 'support' | 'admin' = 'user',
    guestContext?: { ticketNumber?: string; userEmail?: string; senderName?: string },
  ): Promise<boolean> => {
    const now = new Date().toISOString();
    const senderName =
      guestContext?.senderName ||
      currentUser?.name ||
      (senderRole === 'admin' ? 'Aashvo Admin' : 'User');
    const senderId = currentUser?.isDemo ? undefined : currentUser?.id;
    const targetTicket = supportTickets.find((t) => t.id === ticketId);

    // 1. Authoritative NestJS REST endpoint (authenticated reply or verified guest reply)
    if (
      !currentUser?.isDemo &&
      (apiClient.getAccessToken() || (guestContext?.ticketNumber && guestContext?.userEmail))
    ) {
      const isGuestReply =
        !apiClient.getAccessToken() &&
        Boolean(guestContext?.ticketNumber && guestContext?.userEmail);
      const backendRes = isGuestReply
        ? await addGuestTicketReplyInBackend({
            ticketNumber: guestContext!.ticketNumber!,
            userEmail: guestContext!.userEmail!,
            senderName,
            message,
          })
        : await addTicketMessageInBackend(ticketId, message);

      if (backendRes.success && backendRes.message) {
        setSupportTickets((prev) =>
          prev.map((ticket) => {
            if (ticket.id !== ticketId) return ticket;
            const nextStatus =
              senderRole === 'user' && ticket.status === 'awaiting_user'
                ? 'in_review'
                : ticket.status;
            return {
              ...ticket,
              status: nextStatus,
              updatedAt: now,
              messages: [...ticket.messages, backendRes.message!],
            };
          }),
        );
        showToast(isInternal ? 'Internal note saved.' : 'Reply sent successfully.');
        return true;
      }

      if (apiClient.getAccessToken() || import.meta.env.PROD) {
        showToast(`Failed to send reply: ${backendRes.error || 'Please try again.'}`, 'error');
        return false;
      }
    }

    if (
      !apiClient.getAccessToken() &&
      !import.meta.env.PROD &&
      isLiveBackendConfigured &&
      supabase &&
      !currentUser?.isDemo
    ) {
      const res = await addTicketMessageInSupabase({
        ticketId,
        ticketNumber: guestContext?.ticketNumber || targetTicket?.ticketNumber,
        userEmail: guestContext?.userEmail || targetTicket?.userEmail,
        senderId,
        senderName,
        senderRole,
        message,
        isInternal,
        currentTicketStatus: targetTicket?.status,
      });

      if (!res.success || !res.message) {
        showToast(`Failed to send reply: ${res.error || 'Please try again.'}`, 'error');
        return false;
      }

      setSupportTickets((prev) =>
        prev.map((ticket) => {
          if (ticket.id !== ticketId) return ticket;
          const nextStatus =
            senderRole === 'user' && ticket.status === 'awaiting_user'
              ? 'in_review'
              : ticket.status;
          return {
            ...ticket,
            status: nextStatus,
            updatedAt: now,
            messages: [...ticket.messages, res.message!],
            auditEvents: res.auditEvent
              ? [...(ticket.auditEvents || []), res.auditEvent]
              : ticket.auditEvents,
          };
        }),
      );

      showToast(isInternal ? 'Internal note saved.' : 'Reply sent successfully.');
      return true;
    }

    if (import.meta.env.PROD) {
      showToast('Live backend unavailable. Cannot post reply in production.', 'error');
      return false;
    }

    setSupportTickets((prev) =>
      prev.map((ticket) => {
        if (ticket.id !== ticketId) return ticket;

        const newMessage = {
          id: `msg-${Date.now()}`,
          ticketId,
          senderId,
          senderName,
          senderRole,
          message,
          isInternal,
          createdAt: now,
        };

        const newAudit = isInternal
          ? [
              {
                id: `aud-${Date.now()}`,
                ticketId,
                actorId: senderId,
                actorName: senderName,
                action: 'internal_note_added',
                notes: message.slice(0, 100),
                createdAt: now,
              },
            ]
          : [];

        // If user replies while awaiting_user, transition to in_review
        let nextStatus = ticket.status;
        if (senderRole === 'user' && ticket.status === 'awaiting_user') {
          nextStatus = 'in_review';
        }

        return {
          ...ticket,
          status: nextStatus,
          updatedAt: now,
          messages: [...ticket.messages, newMessage],
          auditEvents: [...(ticket.auditEvents || []), ...newAudit],
        };
      }),
    );

    showToast(isInternal ? 'Internal note added to ticket history.' : 'Reply sent successfully.');
    return true;
  };

  const updateTicketStatus = async (
    ticketId: string,
    newStatus: TicketStatus,
    adminNotes?: string,
  ): Promise<boolean> => {
    const ticket = supportTickets.find((t) => t.id === ticketId);
    if (!ticket) return false;

    // Staff transitions require trusted admin session
    if (newStatus === 'in_review' || newStatus === 'resolved' || newStatus === 'closed') {
      const authCheck = canPerformAdminAction(currentUser, 'update_ticket_status');
      if (!authCheck.allowed) {
        showToast(`Unauthorized: ${authCheck.reason}`, 'error');
        return false;
      }
    }

    if (!canTransitionTicketStatus(ticket.status, newStatus)) {
      showToast(
        `Invalid status transition from ${ticket.status.toUpperCase()} to ${newStatus.toUpperCase()}`,
        'error',
      );
      return false;
    }

    const now = new Date().toISOString();
    const adminName = currentUser?.name || 'Aashvo Safety Admin';
    const adminId = currentUser?.id;

    if (apiClient.getAccessToken()) {
      const backendRes = await updateTicketStatusInBackend(ticketId, newStatus);
      if (!backendRes.success) {
        showToast(
          `Ticket status update failed: ${backendRes.error || 'Server rejected change'}`,
          'error',
        );
        return false;
      }
    } else if (!import.meta.env.PROD && isLiveBackendConfigured && supabase) {
      if (!adminId) {
        showToast('Authentication required to update ticket status.', 'error');
        return false;
      }
      const res = await updateTicketStatusInSupabase({
        ticketId,
        oldStatus: ticket.status,
        newStatus,
        actorId: adminId,
        actorName: adminName,
        notes: adminNotes,
      });
      if (!res.success) {
        showToast(`Ticket status update failed: ${res.error || 'Server rejected change'}`, 'error');
        return false;
      }
    } else if (import.meta.env.PROD) {
      showToast('Authentication required to update ticket status.', 'error');
      return false;
    }

    setSupportTickets((prev) =>
      prev.map((t) => {
        if (t.id !== ticketId) return t;

        const auditEvent = {
          id: `aud-${Date.now()}`,
          ticketId,
          actorId: adminId,
          actorName: adminName,
          action: 'status_changed',
          oldValue: t.status,
          newValue: newStatus,
          notes: adminNotes || `Status updated to ${newStatus}`,
          createdAt: now,
        };

        return {
          ...t,
          status: newStatus,
          updatedAt: now,
          resolvedAt: newStatus === 'resolved' ? now : t.resolvedAt,
          resolvedBy: newStatus === 'resolved' ? adminId : t.resolvedBy,
          auditEvents: [...(t.auditEvents || []), auditEvent],
        };
      }),
    );

    dispatchSupportNotification('status_changed', {
      ticketNumber: ticket.ticketNumber,
      recipientEmail: ticket.userEmail,
      newStatus,
    });

    showToast(`Ticket status updated to ${newStatus.toUpperCase()}`);
    return true;
  };

  const updateTicketPriority = async (
    ticketId: string,
    newPriority: TicketPriority,
  ): Promise<boolean> => {
    const authCheck = canPerformAdminAction(currentUser, 'update_ticket_priority');
    if (!authCheck.allowed) {
      showToast(`Unauthorized: ${authCheck.reason}`, 'error');
      return false;
    }

    const ticket = supportTickets.find((t) => t.id === ticketId);
    if (!ticket) return false;

    const now = new Date().toISOString();
    if (apiClient.getAccessToken()) {
      const backendRes = await updateTicketStatusInBackend(
        ticketId,
        undefined,
        undefined,
        newPriority,
      );
      if (!backendRes.success) {
        showToast(
          `Priority update failed: ${backendRes.error || 'Server rejected change'}`,
          'error',
        );
        return false;
      }
    } else if (!import.meta.env.PROD && isLiveBackendConfigured && supabase && currentUser) {
      const res = await updateTicketPriorityInSupabase({
        ticketId,
        oldPriority: ticket.priority,
        newPriority,
        actorId: currentUser.id,
        actorName: currentUser.name,
      });
      if (!res.success) {
        showToast(`Priority update failed: ${res.error || 'Server rejected change'}`, 'error');
        return false;
      }
    } else if (import.meta.env.PROD) {
      showToast('Authentication required to update ticket priority.', 'error');
      return false;
    }

    setSupportTickets((prev) =>
      prev.map((t) => {
        if (t.id !== ticketId) return t;
        const auditEvent = {
          id: `aud-${Date.now()}`,
          ticketId,
          actorId: currentUser?.id,
          actorName: currentUser?.name || 'Admin',
          action: 'priority_changed',
          oldValue: t.priority,
          newValue: newPriority,
          createdAt: now,
        };
        return {
          ...t,
          priority: newPriority,
          updatedAt: now,
          auditEvents: [...(t.auditEvents || []), auditEvent],
        };
      }),
    );
    showToast(`Ticket priority changed to ${newPriority.toUpperCase()}`);
    return true;
  };

  const assignTicket = async (
    ticketId: string,
    adminId: string,
    adminName: string,
  ): Promise<boolean> => {
    const authCheck = canPerformAdminAction(currentUser, 'assign_ticket');
    if (!authCheck.allowed) {
      showToast(`Unauthorized: ${authCheck.reason}`, 'error');
      return false;
    }

    const ticket = supportTickets.find((t) => t.id === ticketId);
    if (!ticket) return false;

    const now = new Date().toISOString();
    if (apiClient.getAccessToken()) {
      const backendRes = await updateTicketStatusInBackend(ticketId, undefined, adminId);
      if (!backendRes.success) {
        showToast(
          `Ticket assignment failed: ${backendRes.error || 'Server rejected change'}`,
          'error',
        );
        return false;
      }
    } else if (!import.meta.env.PROD && isLiveBackendConfigured && supabase && currentUser) {
      const res = await assignTicketInSupabase({
        ticketId,
        oldAssigneeName: ticket.assignedName,
        assigneeId: adminId,
        assigneeName: adminName,
        actorId: currentUser.id,
        actorName: currentUser.name,
      });
      if (!res.success) {
        showToast(`Ticket assignment failed: ${res.error || 'Server rejected change'}`, 'error');
        return false;
      }
    } else if (import.meta.env.PROD) {
      showToast('Authentication required to assign support ticket.', 'error');
      return false;
    }

    setSupportTickets((prev) =>
      prev.map((t) => {
        if (t.id !== ticketId) return t;
        const auditEvent = {
          id: `aud-${Date.now()}`,
          ticketId,
          actorId: currentUser?.id,
          actorName: currentUser?.name || 'Admin',
          action: 'assigned',
          oldValue: t.assignedName,
          newValue: adminName,
          createdAt: now,
        };
        return {
          ...t,
          assignedTo: adminId,
          assignedName: adminName,
          updatedAt: now,
          auditEvents: [...(t.auditEvents || []), auditEvent],
        };
      }),
    );
    showToast(`Ticket assigned to ${adminName}`);
    return true;
  };

  // Safety Reports Handlers
  const submitSafetyReport = async (
    reportData: Omit<SafetyReport, 'id' | 'createdAt' | 'status' | 'reasonLabel' | 'priority'>,
  ): Promise<{ success: boolean; message: string; reportId?: string }> => {
    const reporterIdentifier = reportData.reporterId || reportData.reporterEmail || '';

    // Check duplicate submissions within 24h
    if (isDuplicateReport(safetyReports, reporterIdentifier, reportData.targetId)) {
      return {
        success: false,
        message:
          'A report for this listing/user was already submitted recently. Our moderation team is actively reviewing it.',
      };
    }

    const { priority, label } = getReportPriorityAndLabel(reportData.reasonCode);
    const reportId = `srep-${Date.now()}`;

    const newReport: SafetyReport = {
      ...reportData,
      id: reportId,
      reasonLabel: label,
      priority,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    // 1. Authoritative NestJS REST endpoint
    if (!currentUser?.isDemo) {
      try {
        const backendResult = await submitSafetyReportToBackend({
          targetType: reportData.targetType,
          targetId: reportData.targetId,
          targetTitle: reportData.targetTitle,
          reasonCode: reportData.reasonCode,
          details: reportData.details,
          reporterEmail: reportData.reporterEmail,
          reporterName: reportData.reporterName,
        });

        if (backendResult.success) {
          const persistedReport = { ...newReport, id: backendResult.reportId || reportId };
          setSafetyReports((prev) => [persistedReport, ...prev]);
          if (reportData.targetType === 'listing') {
            submitReport(reportData.targetId, reportData.targetTitle, label, reportData.details);
          }
          return {
            success: true,
            reportId: backendResult.reportId || reportId,
            message:
              'Report received and queued for investigation. Thank you for keeping Aashvo safe.',
          };
        }
      } catch {
        // continue to Supabase fallback
      }
    }

    if (isLiveBackendConfigured && supabase && !currentUser?.isDemo) {
      const result = await createSafetyReportInSupabase(reportData);
      if (!result.success) {
        return {
          success: false,
          message: result.error || 'Report could not be persisted. Please try again.',
        };
      }

      const persistedReport = { ...newReport, id: result.reportId || reportId };
      setSafetyReports((prev) => [persistedReport, ...prev]);
      if (reportData.targetType === 'listing') {
        submitReport(reportData.targetId, reportData.targetTitle, label, reportData.details);
      }
      showToast(
        'Report submitted for confidential safety review. Thank you for protecting Aashvo.',
      );
      return {
        success: true,
        message:
          'Report received. Our safety team will review this in accordance with community guidelines.',
        reportId: persistedReport.id,
      };
    }

    setSafetyReports((prev) => [newReport, ...prev]);

    // Also maintain legacy reports for backward compatibility
    if (reportData.targetType === 'listing') {
      submitReport(reportData.targetId, reportData.targetTitle, label, reportData.details);
    }

    showToast('Report submitted for confidential safety review. Thank you for protecting Aashvo.');
    return {
      success: true,
      message:
        'Report received. Our safety team will review this in accordance with community guidelines.',
      reportId,
    };
  };

  const resolveSafetyReport = async (
    reportId: string,
    action: 'resolved' | 'dismissed',
    adminNotes?: string,
  ): Promise<boolean> => {
    const authCheck = canPerformAdminAction(currentUser, 'resolve_safety_report');
    if (!authCheck.allowed) {
      showToast(`Unauthorized: ${authCheck.reason}`, 'error');
      return false;
    }

    const now = new Date().toISOString();
    if (apiClient.getAccessToken()) {
      const backendRes = await resolveSafetyReportInBackend({
        reportId,
        status: action,
        adminNotes,
      });
      if (!backendRes.success) {
        showToast(
          `Failed to update report: ${backendRes.error || 'Server rejected update'}`,
          'error',
        );
        return false;
      }
    } else if (!import.meta.env.PROD && isLiveBackendConfigured && supabase && currentUser) {
      const res = await resolveSafetyReportInSupabase({
        reportId,
        status: action,
        adminNotes,
        reviewerId: currentUser.id,
      });
      if (!res.success) {
        showToast(`Failed to update report: ${res.error || 'Server rejected update'}`, 'error');
        return false;
      }
    } else if (import.meta.env.PROD) {
      showToast('Authentication required to update safety report.', 'error');
      return false;
    }

    setSafetyReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              status: action,
              adminNotes: adminNotes || r.adminNotes,
              reviewedAt: now,
              reviewedBy: currentUser?.name || 'Staff',
            }
          : r,
      ),
    );

    showToast(`Report marked as ${action.toUpperCase()}`);
    return true;
  };

  // Authenticated user state (defaults to null for unauthenticated visitors)
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    if (isLiveBackendConfigured) return null;
    const saved = localStorage.getItem('aashvo_current_user');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const sanitized = sanitizeStoredUser(parsed);
        if (sanitized) return sanitized;
      } catch {
        // Fallback to null
      }
    }
    // Strict Guest Default: Unauthenticated visitors must NEVER be silently logged in
    return null;
  });

  // Sync state to localStorage
  useEffect(() => {
    if (isLiveBackendConfigured) return;
    localStorage.setItem('aashvo_properties', JSON.stringify(properties));
  }, [properties]);

  useEffect(() => {
    if (isLiveBackendConfigured) return;
    localStorage.setItem('aashvo_reports', JSON.stringify(reports));
  }, [reports]);

  useEffect(() => {
    if (isLiveBackendConfigured) return;
    localStorage.setItem('aashvo_connect_requests', JSON.stringify(connectRequests));
  }, [connectRequests]);

  useEffect(() => {
    if (isLiveBackendConfigured) return;
    localStorage.setItem('aashvo_flatmates', JSON.stringify(flatmates));
  }, [flatmates]);

  useEffect(() => {
    if (isLiveBackendConfigured) return;
    if (currentUser) {
      localStorage.setItem('aashvo_current_user', JSON.stringify(currentUser));
    } else {
      localStorage.removeItem('aashvo_current_user');
    }
  }, [currentUser]);

  useEffect(() => {
    if (currentUser) {
      refreshMarketplaceProfiles();
    }
  }, [currentUser]);

  const loadPublicMarketplaceData = async () => {
    setIsLoadingData(true);
    setDataLoadError(null);
    setDataLoadFailures(NO_LOAD_FAILURES);

    // A resource counts as loaded only when the REST API or its Supabase fallback
    // answered successfully. An unreachable backend must never look like an empty marketplace.
    let propertiesLoaded = false;
    let flatmatesLoaded = false;

    try {
      // 1. Fetch live properties and flatmates from NestJS REST API
      const [propRes, flatmateRes] = await Promise.all([
        fetchPropertiesFromBackend().catch(() => ({
          success: false,
          properties: [] as Property[],
        })),
        fetchFlatmatesFromBackend().catch(() => ({ success: false, flatmates: [] as Flatmate[] })),
      ]);

      let loadedProps: Property[] = [];
      if (propRes.success && propRes.properties) {
        loadedProps = propRes.properties;
        propertiesLoaded = true;
      } else if (isLiveBackendConfigured && supabase) {
        const fallback = await fetchPropertiesFromSupabase().catch(() => ({
          success: false,
          properties: [] as Property[],
        }));
        if (fallback.success && fallback.properties) {
          loadedProps = fallback.properties;
          propertiesLoaded = true;
        }
      }

      // If user is authenticated, also load their owned listings (including pending review & drafts)
      if (currentUser) {
        try {
          const myPropsRes = await fetchMyPropertiesFromBackend();
          if (myPropsRes.success && myPropsRes.properties && myPropsRes.properties.length > 0) {
            const existingIds = new Set(loadedProps.map((p) => p.id));
            const myNewProps = myPropsRes.properties.filter((p) => !existingIds.has(p.id));
            loadedProps = [...myNewProps, ...loadedProps];
          }
        } catch {
          // Non-blocking if /properties/mine is not available
        }
      }

      if (propertiesLoaded) {
        setProperties(loadedProps);
      } else if (loadedProps.length > 0) {
        // Public listings failed but the signed-in owner's listings arrived:
        // keep whatever was already on screen and add the owner's listings to it.
        const ownedProps = loadedProps;
        setProperties((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          return [...ownedProps.filter((p) => !existingIds.has(p.id)), ...prev];
        });
      }

      if (flatmateRes.success && flatmateRes.flatmates) {
        setFlatmates(flatmateRes.flatmates);
        flatmatesLoaded = true;
      } else if (isLiveBackendConfigured && supabase) {
        const fallbackFlat = await fetchFlatmatesFromSupabase().catch(() => ({
          success: false,
          flatmates: [] as Flatmate[],
        }));
        if (fallbackFlat.success && fallbackFlat.flatmates) {
          setFlatmates(fallbackFlat.flatmates);
          flatmatesLoaded = true;
        }
      }
    } catch {
      // Unexpected failure: anything not confirmed as loaded is reported below.
    } finally {
      // Partial success stays usable: only the resource that failed (backend AND fallback) is flagged.
      const failures: MarketplaceLoadFailures = {
        properties: !propertiesLoaded,
        flatmates: !flatmatesLoaded,
      };
      setDataLoadFailures(failures);
      setDataLoadError(describeMarketplaceLoadFailure(failures));
      setIsLoadingData(false);
    }
  };

  const retryDataLoad = () => {
    loadPublicMarketplaceData();
  };

  // Hydrate live database properties and flatmate profiles if Supabase is connected
  useEffect(() => {
    loadPublicMarketplaceData();
  }, []);

  // Hydrate authenticated user session from backend on mount/refresh
  useEffect(() => {
    if (apiClient.getAccessToken()) {
      apiClient
        .get<{
          id: string;
          email: string;
          fullName?: string;
          role?: string;
          emailVerified?: boolean;
          phoneVerified?: boolean;
          accountStatus?: string;
        }>('/profiles/me')
        .then((profile) => {
          if (profile && profile.id) {
            const restoredUser: User = {
              id: profile.id,
              name: profile.fullName || profile.email.split('@')[0],
              email: profile.email,
              role: (profile.role as User['role']) || 'renter',
              emailVerified: profile.emailVerified ?? false,
              phoneVerified: profile.phoneVerified ?? false,
              accountStatus: profile.accountStatus === 'active' ? 'active' : 'suspended',
              authProvider: 'email',
            };
            setCurrentUser(restoredUser);
            localStorage.setItem('aashvo_current_user', JSON.stringify(restoredUser));
          }
        })
        .catch(() => {
          // Token expired, clear invalid session
          apiClient.setAccessToken(null);
          setCurrentUser(null);
          localStorage.removeItem('aashvo_current_user');
        });
    }
  }, []);

  // Hydrate user support tickets, or full admin moderation queues via authoritative NestJS backend
  useEffect(() => {
    if (!currentUser || currentUser.isDemo) return;

    if (apiClient.getAccessToken()) {
      if (isTrustedAdminSession(currentUser)) {
        Promise.all([
          fetchAllSupportTicketsForAdminFromBackend(),
          fetchSafetyReportsForAdminFromBackend(),
          fetchAllPropertiesForAdminFromBackend(),
        ])
          .then(([ticketsRes, reportsRes, adminPropsRes]) => {
            if (ticketsRes.success) setSupportTickets(ticketsRes.tickets || []);
            if (reportsRes.success) setSafetyReports(reportsRes.reports || []);
            if (adminPropsRes.success && adminPropsRes.properties) {
              setProperties(adminPropsRes.properties);
            }
          })
          .catch((err) => {
            console.warn('[API Admin Hydration Notice]', err);
          });
        return;
      }

      fetchMySupportTicketsFromBackend()
        .then((res) => {
          if (res.success) setSupportTickets(res.tickets || []);
        })
        .catch((err) => {
          console.warn('[API Support Hydration Notice]', err);
        });
      return;
    }

    if (!import.meta.env.PROD && isLiveBackendConfigured && supabase) {
      if (isTrustedAdminSession(currentUser)) {
        Promise.all([
          fetchAllSupportTicketsForAdminFromSupabase(),
          fetchSafetyReportsForAdminFromSupabase(),
          fetchAllPropertiesForAdminFromSupabase(),
        ])
          .then(([ticketsRes, reportsRes, adminPropsRes]) => {
            if (ticketsRes.success) setSupportTickets(ticketsRes.tickets || []);
            if (reportsRes.success) setSafetyReports(reportsRes.reports || []);
            if (adminPropsRes.success) setProperties(adminPropsRes.properties || []);
          })
          .catch((err) => {
            console.warn('[Supabase Admin Hydration Notice]', err);
          });
        return;
      }

      fetchSupportTicketsFromSupabase(currentUser.email, currentUser.id)
        .then((res) => {
          if (res.success) setSupportTickets(res.tickets || []);
        })
        .catch((err) => {
          console.warn('[Supabase Support Hydration Notice]', err);
        });
    }
  }, [currentUser]);

  // Check for URL OAuth callbacks/errors and password recovery hashes on mount
  useEffect(() => {
    const oauthError =
      parseOAuthErrorFromUrl(window.location.search) ||
      parseOAuthErrorFromUrl(window.location.hash);
    if (oauthError.hasError) {
      showToast(oauthError.errorDescription || 'Authentication was cancelled or failed.', 'error');
      replaceAddress(window.location.pathname);
    }

    if (window.location.hash.includes('type=recovery')) {
      setAuthModalMode('recovery');
      setIsAuthOpen(true);
      showToast('Password recovery token detected. Please set your new password.', 'info');
    }
  }, []);

  // Listen for Supabase session and auth changes
  useEffect(() => {
    if (!isLiveBackendConfigured || !supabase) return;

    supabase.auth
      .getSession()
      .then(async ({ data: { session } }) => {
        if (session?.user) {
          const user = await ensureUserProfileExists(session.user);
          setCurrentUser(user);
        }
      })
      .catch((err) => {
        console.warn('[Supabase Session Check Notice]', err);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setAuthModalMode('recovery');
        setIsAuthOpen(true);
        showToast('Password recovery link confirmed. Please enter your new password.', 'info');
      } else if (event === 'SIGNED_OUT') {
        setCurrentUser(null);
        localStorage.removeItem('aashvo_current_user');
      } else if (session?.user) {
        const user = await ensureUserProfileExists(session.user);
        setCurrentUser(user);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // The effect owns the timer, so it is cleared on unmount and restarted by every new
  // toast (the counter restarts it even when the same message is shown again).
  // Errors stay longer: they have to be read and acted on.
  useEffect(() => {
    if (toast === null) return;
    const timer = setTimeout(() => setToast(null), toastVariant === 'error' ? 7000 : 4000);
    return () => clearTimeout(timer);
  }, [toast, toastVariant, toastSeq]);

  const showToast = (msg: string, variant: ToastVariant = 'success') => {
    setToast(msg);
    setToastVariant(variant);
    setToastSeq((n) => n + 1);
  };

  const dismissToast = () => setToast(null);

  const resetFilters = () => {
    setFilters(defaultFilters);
    showToast('Filters reset to default');
  };

  const loginAs = (_role: 'renter' | 'owner' | 'broker', _name?: string) => {
    // Demo persona logins decommissioned for production release
    console.warn('[Security Notice] Demo persona logins are decommissioned in production.');
  };

  const logout = () => {
    if (isLiveBackendConfigured && supabase) {
      supabase.auth.signOut().catch(() => {});
    }
    signOutWithBackend().catch(() => {});
    apiClient.setAccessToken(null);
    setCurrentUser(null);
    localStorage.removeItem('aashvo_current_user');
    showToast('Signed out successfully');
  };

  const submitReport = (listingId: string, listingTitle: string, reason: string, notes: string) => {
    const newReport: ListingReport = {
      id: `rep-${Date.now()}`,
      listingId,
      listingTitle,
      reason,
      notes,
      createdAt: new Date().toISOString(),
      status: 'pending',
    };
    setReports((prev) => [newReport, ...prev]);
    showToast('Report submitted for editorial review. Thank you for keeping Aashvo safe.');
  };

  const resolveReport = (reportId: string) => {
    const authCheck = canPerformAdminAction(currentUser, 'resolve_report');
    if (!authCheck.allowed) {
      showToast(`Unauthorized: ${authCheck.reason}`, 'error');
      return;
    }

    setReports((prev) =>
      prev.map((r) => (r.id === reportId ? { ...r, status: 'resolved' as const } : r)),
    );
    showToast('Report marked as resolved by safety team.');
  };

  const updatePropertyStatus = (
    id: string,
    status: ListingStatus,
    options?: { skipBackendSync?: boolean },
  ) => {
    const authCheck = canPerformAdminAction(currentUser, 'update_property_status');
    if (!authCheck.allowed) {
      showToast(`Unauthorized: ${authCheck.reason}`, 'error');
      return;
    }

    const previousProperty = properties.find((p) => p.id === id);
    const previousStatus = previousProperty?.status;

    setProperties((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, status, lastVerifiedDate: new Date().toISOString() } : p,
      ),
    );

    if (options?.skipBackendSync) {
      return;
    }

    const syncPromise =
      status === 'active' || status === 'paused' || status === 'rejected'
        ? moderatePropertyInBackend(id, status)
        : updatePropertyInBackend(id, { status });

    syncPromise
      .then((res) => {
        if (res.success) {
          showToast(`Listing status updated to ${status.toUpperCase()}`);
        } else {
          if (previousStatus) {
            setProperties((prev) =>
              prev.map((p) => (p.id === id ? { ...p, status: previousStatus } : p)),
            );
          }
          showToast(
            `Status update failed: ${res.error || 'Server authorization rejected change'}`,
            'error',
          );
        }
      })
      .catch((err) => {
        if (previousStatus) {
          setProperties((prev) =>
            prev.map((p) => (p.id === id ? { ...p, status: previousStatus } : p)),
          );
        }
        showToast(
          err instanceof Error ? err.message : 'Network error updating listing status.',
          'error',
        );
      });
  };

  const addProperty = async (
    newPropData: Omit<Property, 'id' | 'status' | 'lastVerifiedDate'>,
    options?: { asDraft?: boolean },
  ): Promise<boolean> => {
    if (!currentUser) {
      showToast('Please sign in with a verified account to publish a listing.', 'error');
      return false;
    }

    try {
      const res = await createPropertyInBackend(newPropData, options);
      if (res.success && res.property) {
        setProperties((prev) => [res.property!, ...prev]);
        setIsListPropertyOpen(false);
        const isDraft = options?.asDraft || res.property.status === 'paused';
        showToast(
          isDraft
            ? 'Listing saved as draft.'
            : 'Property submitted to moderation queue for verification.',
        );
        return true;
      }

      const errorMessage =
        res.errors?.join(' ') || 'Listing submission failed. Please verify all required fields.';
      showToast(errorMessage, 'error');
      return false;
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Property creation failed.';
      showToast(errorMessage, 'error');
      return false;
    }
  };

  const submitConnectRequest = async (
    reqData: Omit<ConnectRequest, 'id' | 'createdAt'>,
  ): Promise<{ success: boolean; error?: string }> => {
    if (!currentUser) {
      const error = 'Please sign in before sending an inquiry.';
      showToast(error, 'error');
      return { success: false, error };
    }

    // Owners act on these contact details, so an inquiry is never sent with invented ones.
    // 'user@example.com' is the old placeholder a caller may still pass: it counts as missing.
    const realContact = (value?: string | null): string => {
      const trimmed = (value || '').trim();
      return trimmed.toLowerCase() === 'user@example.com' ? '' : trimmed;
    };
    const senderPhone = realContact(reqData.senderPhone) || realContact(currentUser.phone);
    const senderEmail = realContact(reqData.senderEmail) || realContact(currentUser.email);
    const missing = [!senderPhone && 'phone number', !senderEmail && 'email address']
      .filter(Boolean)
      .join(' and ');
    if (missing) {
      const error = `Please add your ${missing} in your profile before sending an inquiry.`;
      showToast(error, 'error');
      return { success: false, error };
    }

    try {
      const isFlatmate = reqData.targetType === 'flatmate';
      const res = await sendInquiryToBackend({
        targetId: reqData.targetId,
        targetType: isFlatmate ? 'flatmate' : 'property',
        senderName: reqData.senderName || currentUser.name || 'User',
        senderPhone,
        senderEmail,
        message: reqData.message,
        moveInDate: reqData.moveInDate,
      });

      if (!res.success) {
        const error = res.error || 'Failed to dispatch inquiry.';
        showToast(`Inquiry dispatch failed: ${error}`, 'error');
        return { success: false, error };
      }

      const newReq: ConnectRequest = {
        ...reqData,
        id: res.inquiry?.id || `req-${Date.now()}`,
        createdAt: res.inquiry?.createdAt || new Date().toISOString(),
      };

      setConnectRequests((prev) => [newReq, ...prev]);
      showToast(
        isFlatmate
          ? 'Direct connection request dispatched to flatmate!'
          : 'Direct inquiry dispatched to host!',
      );
      return { success: true };
    } catch (err: unknown) {
      const error = err instanceof Error ? err.message : 'Inquiry dispatch failed.';
      showToast(error, 'error');
      return { success: false, error };
    }
  };

  const routeLookupApi = useRouteLookup({
    properties,
    flatmates,
    isLoadingData,
    userId: currentUser?.id ?? null,
    selectedProperty,
    selectedFlatmate,
    setSelectedProperty,
    setSelectedFlatmate,
  });

  return (
    <AppContext.Provider
      value={{
        properties,
        flatmates,
        filters,
        setFilters,
        resetFilters,
        activeTab,
        setActiveTab,
        selectedProperty,
        setSelectedProperty,
        selectedFlatmate,
        setSelectedFlatmate,
        ...routeLookupApi,
        isListPropertyOpen,
        setIsListPropertyOpen,
        isAdminOpen,
        setIsAdminOpen,
        isAuthOpen,
        setIsAuthOpen,
        authModalMode,
        setAuthModalMode,
        openAuthModal: (mode: 'signin' | 'signup' | 'forgot' | 'recovery' = 'signin') => {
          setAuthModalMode(mode);
          setIsAuthOpen(true);
        },
        isHelpOpen,
        setIsHelpOpen,
        isRentalTrustOpen,
        setIsRentalTrustOpen,
        isConnectOpen,
        setIsConnectOpen,
        connectInitialTab,
        openConnectModal: (tab?: 'discover' | 'matches' | 'chat' | 'settings') => {
          if (tab) setConnectInitialTab(tab);
          setIsConnectOpen(true);
        },
        isMyActivityOpen,
        setIsMyActivityOpen,
        myActivityInitialTab,
        openMyActivityModal: (tab?: 'visits' | 'agreements' | 'checklists' | 'verifications') => {
          if (tab) setMyActivityInitialTab(tab);
          setIsMyActivityOpen(true);
        },
        isCalculatorOpen,
        setIsCalculatorOpen,
        isSavedOpen,
        setIsSavedOpen,
        comparedPropertyIds,
        toggleCompareProperty: (propertyId: string) => {
          setComparedPropertyIds((prev) => {
            if (prev.includes(propertyId)) {
              showToast('Removed listing from comparison.');
              return prev.filter((id) => id !== propertyId);
            }
            if (prev.length >= 3) {
              showToast('You can compare up to 3 listings side by side.', 'info');
              return prev;
            }
            showToast('Added listing to side-by-side comparison.');
            return [...prev, propertyId];
          });
        },
        clearCompareProperties: () => setComparedPropertyIds([]),
        isCompareModalOpen,
        setIsCompareModalOpen,
        isLegalModalOpen,
        setIsLegalModalOpen,
        legalModalTab,
        openLegalModal: (tab: 'privacy' | 'terms' | 'safety' = 'privacy') => {
          setLegalModalTab(tab);
          setIsLegalModalOpen(true);
        },
        marketplaceProfiles,
        activeMarketplaceProfile,
        switchMarketplaceProfile,
        refreshMarketplaceProfiles,
        isMyProfileOpen,
        setIsMyProfileOpen,
        openMyProfileModal,
        isOnboardingOpen,
        setIsOnboardingOpen,
        openOnboardingModal,
        onboardingInitialStep,
        profileCompletion,
        refreshProfileCompletion,
        reportingTarget,
        setReportingTarget,
        currentUser,
        setCurrentUser,
        loginAs,
        logout,
        reports,
        submitReport,
        resolveReport,
        safetyReports,
        submitSafetyReport,
        resolveSafetyReport,
        supportTickets,
        createSupportTicket,
        addTicketMessage,
        updateTicketStatus,
        updateTicketPriority,
        assignTicket,
        updatePropertyStatus,
        addProperty,
        connectRequests,
        submitConnectRequest,
        isLoadingData,
        dataLoadError,
        dataLoadFailures,
        retryDataLoad,
        toast,
        toastVariant,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};

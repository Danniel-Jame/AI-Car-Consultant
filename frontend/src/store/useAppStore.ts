import { create } from 'zustand';
import { deleteBackendSession } from '../api/chatApi';
import { request } from '../lib/api';

// Types and Interfaces
export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface CustomerProfile {
  budgetMaxVND: number | null;
  passengerCount: number | null;
  usageModes: string[];
  dailyDistanceKm: number | null;
  priorities: string[];
  phone?: string | null;
  fullName?: string | null;
  email?: string | null;
  city?: string | null;
}

export interface UiContext {
  page: string;
  vehicleId: string | null;
  variantId: string | null;
  /** Compare/recommendation selection for "xe này / những xe này" scoping. */
  variantIds?: string[];
  /** Catalog search text, when useful. */
  search?: string;
  /** Interactive-showroom part selection (vehicle_detail explore mode). */
  selectedPart?: { part_id: string; name: string } | null;
}

export interface Vehicle {
  id: string;
  name: string;
  price_vnd: number;
  segment: string;
}

export interface RecommendationResult {
  id: string;
  items: any[];
}

export interface SavedConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  sessionId: string | null;
  messages: Message[];
  customerProfile: CustomerProfile;
}

export interface AppState {
  owner: string;
  conversationVersion: number;
  switchOwner: (owner: string) => void;
  /** Merge an anonymous guest conversation into a just-logged-in owner. */
  adoptGuestOnLogin: (owner: string) => void;
  resetConversation: () => void;
  /** Clear ephemeral chat UI (messages/session/draft) for current owner. */
  resetChatState: () => void;
  /** Clear all user-scoped frontend state (chat + profile + shortlist). */
  resetUserScopedState: () => void;
  
  // Past Conversation History & Active Session
  conversations: SavedConversation[];
  activeConversationId: string | null;
  startNewConversation: () => void;
  loadConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
  archiveActiveConversation: () => void;

  // 1. Session State
  sessionId: string | null;
  currentStage: 'explore' | 'profiling' | 'recommendation' | 'handoff';
  
  // 2. Chat History
  messages: Message[];
  
  // 3. Customer Profile
  customerProfile: CustomerProfile;
  
  // 4. Page Context (FR-03)
  uiContext: UiContext;
  
  // 5. Data & Results
  catalog: Vehicle[];
  shortlistedVehicleIds: string[];
  recommendations: RecommendationResult | null;
  
  // UI State
  isAiDrawerOpen: boolean;

  // Actions
  addMessage: (message: Message) => void;
  updateProfile: (profile: Partial<CustomerProfile>) => void;
  updateUiContext: (context: Partial<UiContext>) => void;
  setStage: (stage: AppState['currentStage']) => void;
  toggleAiDrawer: (open?: boolean) => void;
  addToShortlist: (vehicleId: string) => void;
  removeFromShortlist: (vehicleId: string) => void;
  clearShortlist: () => void;
  setSessionId: (sessionId: string | null) => void;
  resetCustomerProfile: () => Promise<void>;
  resetAll: () => void;
}

// Keys for localStorage persistence
const PROFILE_KEY = 'vinfast_profile';
const MESSAGES_KEY = 'vinfast_messages';
const SHORTLIST_KEY = 'vinfast_shortlist';
const STAGE_KEY = 'vinfast_stage';
const SESSION_KEY = 'vinfast_session';
const CONVERSATIONS_KEY = 'vinfast_conversations';
const ACTIVE_CONV_KEY = 'vinfast_active_conv';

function loadPersistedConversations(owner: string): SavedConversation[] {
  try {
    const raw = localStorage.getItem(`${CONVERSATIONS_KEY}:${owner}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistConversations(owner: string, convs: SavedConversation[]) {
  try {
    localStorage.setItem(`${CONVERSATIONS_KEY}:${owner}`, JSON.stringify(convs));
  } catch {
    // ignore
  }
}

function isSessionStale(messages: Message[] | null): boolean {
  if (!messages || messages.length === 0) return false;
  const lastMsg = messages[messages.length - 1];
  if (!lastMsg || !lastMsg.timestamp) return false;
  const lastTime = new Date(lastMsg.timestamp).getTime();
  if (isNaN(lastTime)) return false;
  // If inactive for > 12 hours, treat as stale
  return (Date.now() - lastTime) > (12 * 60 * 60 * 1000);
}

// Load persisted state from localStorage
function loadPersistedState(owner: string) {
  try {
    const profile = localStorage.getItem(`${PROFILE_KEY}:${owner}`);
    const messages = localStorage.getItem(`${MESSAGES_KEY}:${owner}`);
    const shortlist = localStorage.getItem(`${SHORTLIST_KEY}:${owner}`);
    const stage = localStorage.getItem(`${STAGE_KEY}:${owner}`);
    const session = localStorage.getItem(`${SESSION_KEY}:${owner}`);
    const activeConvId = localStorage.getItem(`${ACTIVE_CONV_KEY}:${owner}`);
    return {
      customerProfile: profile ? (JSON.parse(profile) as CustomerProfile) : null,
      messages: messages ? (JSON.parse(messages) as Message[]) : null,
      shortlistedVehicleIds: shortlist ? (JSON.parse(shortlist) as string[]) : null,
      currentStage: stage ? JSON.parse(stage) : null,
      sessionId: session ? (JSON.parse(session) as string) : null,
      activeConversationId: activeConvId ? (JSON.parse(activeConvId) as string) : null,
    };
  } catch {
    return {};
  }
}

const emptyProfile = (): CustomerProfile => ({
  budgetMaxVND: null,
  passengerCount: null,
  usageModes: [],
  dailyDistanceKm: null,
  priorities: [],
  phone: null,
  fullName: null,
  email: null,
  city: null,
});

function formatTitle(messages: Message[]): string {
  const firstUser = messages.find((m) => m.role === 'user');
  if (!firstUser) return 'Tư vấn xe';
  const clean = firstUser.content.trim().replace(/\s+/g, ' ');
  return clean.length > 38 ? `${clean.slice(0, 36)}...` : clean;
}

// Initial bootstrap for guest
const initialGuestSaved = loadPersistedState('guest');
const initialGuestConvs = loadPersistedConversations('guest');
let initialGuestMessages = initialGuestSaved.messages ?? [];
let initialGuestSessionId = initialGuestSaved.sessionId ?? null;
let initialGuestActiveId = initialGuestSaved.activeConversationId ?? null;

// If previous guest session is older than 12h, archive to conversations and start fresh!
if (initialGuestMessages.length > 0 && isSessionStale(initialGuestMessages)) {
  const title = formatTitle(initialGuestMessages);
  const archivedId = initialGuestActiveId || `conv_${Date.now()}`;
  if (!initialGuestConvs.some((c) => c.id === archivedId)) {
    initialGuestConvs.unshift({
      id: archivedId,
      title,
      createdAt: initialGuestMessages[0]?.timestamp || new Date().toISOString(),
      updatedAt: initialGuestMessages[initialGuestMessages.length - 1]?.timestamp || new Date().toISOString(),
      sessionId: initialGuestSessionId,
      messages: initialGuestMessages,
      customerProfile: initialGuestSaved.customerProfile ?? emptyProfile(),
    });
    persistConversations('guest', initialGuestConvs);
  }
  initialGuestMessages = [];
  initialGuestSessionId = null;
  initialGuestActiveId = null;
  try {
    localStorage.removeItem(`${MESSAGES_KEY}:guest`);
    localStorage.removeItem(`${SESSION_KEY}:guest`);
    localStorage.removeItem(`${ACTIVE_CONV_KEY}:guest`);
  } catch {}
}

export const useAppStore = create<AppState>((set, get) => ({
  owner: 'guest',
  conversationVersion: 0,
  conversations: initialGuestConvs,
  activeConversationId: initialGuestActiveId,

  archiveActiveConversation: () => {
    const { owner, messages, sessionId, customerProfile, activeConversationId, conversations } = get();
    if (messages.length === 0) return;
    const convId = activeConversationId || `conv_${Date.now()}`;
    const title = formatTitle(messages);
    const existingIdx = conversations.findIndex((c) => c.id === convId);
    let updated: SavedConversation[];
    if (existingIdx >= 0) {
      updated = conversations.map((c, i) =>
        i === existingIdx
          ? {
              ...c,
              title: c.title === 'Tư vấn xe' ? title : c.title,
              updatedAt: new Date().toISOString(),
              sessionId,
              messages,
              customerProfile,
            }
          : c,
      );
    } else {
      updated = [
        {
          id: convId,
          title,
          createdAt: messages[0]?.timestamp || new Date().toISOString(),
          updatedAt: messages[messages.length - 1]?.timestamp || new Date().toISOString(),
          sessionId,
          messages,
          customerProfile,
        },
        ...conversations,
      ];
    }
    set({ conversations: updated });
    persistConversations(owner, updated);
  },

  startNewConversation: () => {
    // 1. Archive current active conversation if non-empty
    get().archiveActiveConversation();
    const owner = get().owner;
    // 2. Clear active messages, session id, and active id
    try {
      localStorage.removeItem(`${MESSAGES_KEY}:${owner}`);
      localStorage.removeItem(`${SESSION_KEY}:${owner}`);
      localStorage.removeItem(`${ACTIVE_CONV_KEY}:${owner}`);
      localStorage.removeItem(`${PROFILE_KEY}:${owner}`);
    } catch {}
    set({
      sessionId: null,
      messages: [],
      activeConversationId: null,
      customerProfile: emptyProfile(),
      currentStage: 'explore',
      recommendations: null,
      conversationVersion: get().conversationVersion + 1,
    });
  },

  loadConversation: (id: string) => {
    // Archive currently active conversation first
    get().archiveActiveConversation();
    const conv = get().conversations.find((c) => c.id === id);
    if (!conv) return;
    const owner = get().owner;
    set({
      activeConversationId: conv.id,
      messages: conv.messages,
      sessionId: conv.sessionId,
      customerProfile: conv.customerProfile || emptyProfile(),
      recommendations: null,
      conversationVersion: get().conversationVersion + 1,
    });
    try {
      localStorage.setItem(`${MESSAGES_KEY}:${owner}`, JSON.stringify(conv.messages));
      localStorage.setItem(`${ACTIVE_CONV_KEY}:${owner}`, JSON.stringify(conv.id));
      if (conv.sessionId) {
        localStorage.setItem(`${SESSION_KEY}:${owner}`, JSON.stringify(conv.sessionId));
      } else {
        localStorage.removeItem(`${SESSION_KEY}:${owner}`);
      }
    } catch {}
  },

  deleteConversation: (id: string) => {
    const { owner, conversations, activeConversationId } = get();
    const target = conversations.find((c) => c.id === id);
    const updated = conversations.filter((c) => c.id !== id);
    persistConversations(owner, updated);
    if (target?.sessionId) {
      void deleteBackendSession(target.sessionId);
    }
    if (activeConversationId === id) {
      set({ conversations: updated });
      get().startNewConversation();
    } else {
      set({ conversations: updated });
    }
  },

  switchOwner: (owner) => {
    if (owner === get().owner) return;
    // 1. Archive current conversation before switching
    get().archiveActiveConversation();

    const savedConvs = loadPersistedConversations(owner);
    const saved = loadPersistedState(owner);

    // Requirement: Whenever user logs in anew, start a fresh conversation!
    // If the account has old unarchived messages, archive them into conversations first.
    if (saved.messages && saved.messages.length > 0) {
      const currentMessages = saved.messages;
      const alreadySaved = savedConvs.some(
        (c) =>
          (saved.sessionId && c.sessionId === saved.sessionId) ||
          (c.messages.length === currentMessages.length && c.messages[0]?.content === currentMessages[0]?.content),
      );
      if (!alreadySaved) {
        const title = formatTitle(currentMessages);
        savedConvs.unshift({
          id: saved.activeConversationId || `conv_${Date.now()}`,
          title,
          createdAt: currentMessages[0]?.timestamp || new Date().toISOString(),
          updatedAt: currentMessages[currentMessages.length - 1]?.timestamp || new Date().toISOString(),
          sessionId: saved.sessionId ?? null,
          messages: saved.messages,
          customerProfile: saved.customerProfile ?? emptyProfile(),
        });
        persistConversations(owner, savedConvs);
      }
      try {
        localStorage.removeItem(`${MESSAGES_KEY}:${owner}`);
        localStorage.removeItem(`${SESSION_KEY}:${owner}`);
        localStorage.removeItem(`${ACTIVE_CONV_KEY}:${owner}`);
      } catch {}
    }

    // Initialize fresh active chat for this login
    set({
      owner,
      conversationVersion: get().conversationVersion + 1,
      conversations: savedConvs,
      activeConversationId: null,
      sessionId: null,
      messages: [],
      customerProfile: emptyProfile(),
      currentStage: 'explore',
      shortlistedVehicleIds: saved.shortlistedVehicleIds ?? [],
      recommendations: null,
    });
  },

  adoptGuestOnLogin: (owner) => {
    if (owner === 'guest') return;
    const guestConvs = loadPersistedConversations('guest');
    const guestSaved = loadPersistedState('guest');
    const targetConvs = loadPersistedConversations(owner);

    // If guest had conversations, transfer them to logged-in owner
    if (guestConvs.length > 0) {
      const combined = [...guestConvs, ...targetConvs];
      persistConversations(owner, combined);
      try {
        localStorage.removeItem(`${CONVERSATIONS_KEY}:guest`);
      } catch {}
      set({ conversations: combined });
    }

    // If guest had active messages, archive them into owner's conversations
    const guestMessages = Array.isArray(guestSaved.messages) ? guestSaved.messages : [];
    if (guestMessages.length > 0) {
      const title = formatTitle(guestMessages);
      const convId = `conv_${Date.now()}`;
      const updatedConvs = [
        {
          id: convId,
          title,
          createdAt: guestMessages[0]?.timestamp || new Date().toISOString(),
          updatedAt: guestMessages[guestMessages.length - 1]?.timestamp || new Date().toISOString(),
          sessionId: guestSaved.sessionId ?? null,
          messages: guestMessages,
          customerProfile: guestSaved.customerProfile ?? emptyProfile(),
        },
        ...get().conversations,
      ];
      set({ conversations: updatedConvs });
      persistConversations(owner, updatedConvs);
      for (const key of [PROFILE_KEY, MESSAGES_KEY, SESSION_KEY, STAGE_KEY, ACTIVE_CONV_KEY]) {
        try {
          localStorage.removeItem(`${key}:guest`);
        } catch {}
      }
    }
  },

  resetConversation: () => {
    for (const key of [PROFILE_KEY, MESSAGES_KEY, SESSION_KEY, STAGE_KEY, ACTIVE_CONV_KEY]) {
      try {
        localStorage.removeItem(`${key}:${get().owner}`);
      } catch {}
    }
    set({
      sessionId: null,
      messages: [],
      activeConversationId: null,
      customerProfile: emptyProfile(),
      currentStage: 'explore',
      recommendations: null,
      conversationVersion: get().conversationVersion + 1,
    });
  },

  resetChatState: () => {
    for (const key of [MESSAGES_KEY, SESSION_KEY, ACTIVE_CONV_KEY]) {
      try {
        localStorage.removeItem(`${key}:${get().owner}`);
      } catch {}
    }
    set({
      sessionId: null,
      messages: [],
      activeConversationId: null,
      recommendations: null,
      conversationVersion: get().conversationVersion + 1,
    });
  },

  resetUserScopedState: () => {
    const owner = get().owner;
    for (const key of [PROFILE_KEY, MESSAGES_KEY, SHORTLIST_KEY, STAGE_KEY, SESSION_KEY, ACTIVE_CONV_KEY, CONVERSATIONS_KEY]) {
      try {
        localStorage.removeItem(`${key}:${owner}`);
      } catch {}
    }
    set({
      sessionId: null,
      messages: [],
      activeConversationId: null,
      conversations: [],
      customerProfile: emptyProfile(),
      currentStage: 'explore',
      shortlistedVehicleIds: [],
      recommendations: null,
      conversationVersion: get().conversationVersion + 1,
    });
  },

  sessionId: initialGuestSessionId,
  currentStage: (initialGuestSaved.currentStage as AppState['currentStage']) ?? 'explore',
  messages: initialGuestMessages,
  customerProfile: initialGuestSaved.customerProfile ?? emptyProfile(),
  uiContext: {
    page: 'home',
    vehicleId: null,
    variantId: null,
    variantIds: [],
    search: '',
  },
  catalog: [],
  shortlistedVehicleIds: initialGuestSaved.shortlistedVehicleIds ?? [],
  recommendations: null,
  isAiDrawerOpen: false,

  addMessage: (message) => {
    const messages = [...get().messages, message];
    let activeId = get().activeConversationId;
    if (!activeId) {
      activeId = `conv_${Date.now()}`;
    }
    const { owner, conversations, sessionId, customerProfile } = get();
    const title = formatTitle(messages);
    const existingIdx = conversations.findIndex((c) => c.id === activeId);
    let updatedConvs: SavedConversation[];
    if (existingIdx >= 0) {
      updatedConvs = conversations.map((c, i) =>
        i === existingIdx
          ? {
              ...c,
              title: c.title === 'Tư vấn xe' ? title : c.title,
              updatedAt: new Date().toISOString(),
              sessionId,
              messages,
              customerProfile,
            }
          : c,
      );
    } else {
      updatedConvs = [
        {
          id: activeId,
          title,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          sessionId,
          messages,
          customerProfile,
        },
        ...conversations,
      ];
    }

    set({ messages, activeConversationId: activeId, conversations: updatedConvs });
    try {
      localStorage.setItem(`${MESSAGES_KEY}:${owner}`, JSON.stringify(messages));
      localStorage.setItem(`${ACTIVE_CONV_KEY}:${owner}`, JSON.stringify(activeId));
      persistConversations(owner, updatedConvs);
    } catch {}
  },

  updateProfile: (profile) => {
    const customerProfile = { ...get().customerProfile, ...profile };
    set({ customerProfile });
    try {
      localStorage.setItem(`${PROFILE_KEY}:${get().owner}`, JSON.stringify(customerProfile));
    } catch {}
    // Sync to active conversation
    const activeId = get().activeConversationId;
    if (activeId) {
      const updated = get().conversations.map((c) =>
        c.id === activeId ? { ...c, customerProfile, updatedAt: new Date().toISOString() } : c,
      );
      set({ conversations: updated });
      persistConversations(get().owner, updated);
    }
  },

  updateUiContext: (context) =>
    set((state) => ({
      uiContext: { ...state.uiContext, ...context },
    })),

  setStage: (stage) => {
    set({ currentStage: stage });
    try {
      localStorage.setItem(`${STAGE_KEY}:${get().owner}`, JSON.stringify(stage));
    } catch {}
  },

  toggleAiDrawer: (open) =>
    set((state) => ({
      isAiDrawerOpen: open !== undefined ? open : !state.isAiDrawerOpen,
    })),

  addToShortlist: (vehicleId) => {
    const current = get().shortlistedVehicleIds;
    if (!current.includes(vehicleId)) {
      const updated = [...current, vehicleId];
      set({ shortlistedVehicleIds: updated });
      try {
        localStorage.setItem(`${SHORTLIST_KEY}:${get().owner}`, JSON.stringify(updated));
      } catch {}
    }
  },

  removeFromShortlist: (vehicleId) => {
    const updated = get().shortlistedVehicleIds.filter((id) => id !== vehicleId);
    set({ shortlistedVehicleIds: updated });
    try {
      localStorage.setItem(`${SHORTLIST_KEY}:${get().owner}`, JSON.stringify(updated));
    } catch {}
  },

  clearShortlist: () => {
    set({ shortlistedVehicleIds: [] });
    try {
      localStorage.setItem(`${SHORTLIST_KEY}:${get().owner}`, JSON.stringify([]));
    } catch {}
  },

  setSessionId: (sessionId) => {
    set({ sessionId });
    try {
      localStorage.setItem(`${SESSION_KEY}:${get().owner}`, JSON.stringify(sessionId));
    } catch {}
    // Sync to active conversation
    const activeId = get().activeConversationId;
    if (activeId) {
      const updated = get().conversations.map((c) =>
        c.id === activeId ? { ...c, sessionId, updatedAt: new Date().toISOString() } : c,
      );
      set({ conversations: updated });
      persistConversations(get().owner, updated);
    }
  },

  resetCustomerProfile: async () => {
    const owner = get().owner;
    try {
      localStorage.removeItem(`${PROFILE_KEY}:${owner}`);
    } catch {}
    if (owner !== 'guest') {
      try {
        await request('/profile/reset', { method: 'POST' });
      } catch {}
    }
    set({
      customerProfile: emptyProfile(),
      recommendations: null,
      conversationVersion: get().conversationVersion + 1,
    });
  },

  resetAll: () => {
    const owner = get().owner;
    for (const key of [PROFILE_KEY, MESSAGES_KEY, SHORTLIST_KEY, STAGE_KEY, SESSION_KEY, ACTIVE_CONV_KEY, CONVERSATIONS_KEY]) {
      try {
        localStorage.removeItem(`${key}:${owner}`);
      } catch {}
    }
    set({
      sessionId: null,
      currentStage: 'explore',
      messages: [],
      activeConversationId: null,
      conversations: [],
      customerProfile: emptyProfile(),
      shortlistedVehicleIds: [],
      recommendations: null,
      conversationVersion: get().conversationVersion + 1,
    });
  },
}));

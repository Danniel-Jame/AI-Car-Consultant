import { create } from 'zustand';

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

export interface AppState {
  owner: string;
  conversationVersion: number;
  switchOwner: (owner: string) => void;
  /** Merge an anonymous guest conversation into a just-logged-in owner.
   *  Only fills an owner that has no stored messages yet, then clears the
   *  guest slot so the next login cannot inherit it (account isolation).
   *  Guest has no backend session (stateless), so only messages + profile
   *  move — never a session id. */
  adoptGuestOnLogin: (owner: string) => void;
  resetConversation: () => void;
  /** Clear ephemeral chat UI (messages/session/draft) for current owner. */
  resetChatState: () => void;
  /** Clear all user-scoped frontend state (chat + profile + shortlist). */
  resetUserScopedState: () => void;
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
  resetAll: () => void;
}

// Keys for localStorage persistence
const PROFILE_KEY = 'vinfast_profile';
const MESSAGES_KEY = 'vinfast_messages';
const SHORTLIST_KEY = 'vinfast_shortlist';
const STAGE_KEY = 'vinfast_stage';
const SESSION_KEY = 'vinfast_session';

// Load persisted state from localStorage
function loadPersistedState(owner: string) {
  try {
    const profile = localStorage.getItem(`${PROFILE_KEY}:${owner}`);
    const messages = localStorage.getItem(`${MESSAGES_KEY}:${owner}`);
    const shortlist = localStorage.getItem(`${SHORTLIST_KEY}:${owner}`);
    const stage = localStorage.getItem(`${STAGE_KEY}:${owner}`);
    const session = localStorage.getItem(`${SESSION_KEY}:${owner}`);
    return {
      customerProfile: profile ? JSON.parse(profile) : null,
      messages: messages ? JSON.parse(messages) : null,
      shortlistedVehicleIds: shortlist ? JSON.parse(shortlist) : null,
      currentStage: stage ? JSON.parse(stage) : null,
      sessionId: session ? JSON.parse(session) : null,
    };
  } catch {
    return {};
  }
}

const emptyProfile = (): CustomerProfile => ({ budgetMaxVND: null, passengerCount: null, usageModes: [], dailyDistanceKm: null, priorities: [] });
// Legacy keys have no owner and cannot safely be restored into any account.
const persisted = loadPersistedState('guest');

// Store definition
export const useAppStore = create<AppState>((set, get) => ({
  owner: 'guest',
  conversationVersion: 0,
  switchOwner: (owner) => {
    if (owner === get().owner) return;
    const saved = loadPersistedState(owner);
    set({ owner, conversationVersion: get().conversationVersion + 1,
      sessionId: saved.sessionId ?? null, messages: saved.messages ?? [],
      customerProfile: saved.customerProfile ?? emptyProfile(),
      currentStage: saved.currentStage ?? 'explore',
      shortlistedVehicleIds: saved.shortlistedVehicleIds ?? [], recommendations: null,
    });
  },
  adoptGuestOnLogin: (owner) => {
    if (owner === 'guest') return;
    const guest = loadPersistedState('guest');
    const target = loadPersistedState(owner);
    const guestMessages = Array.isArray(guest.messages) ? guest.messages : [];
    const targetMessages = Array.isArray(target.messages) ? target.messages : [];
    if (guestMessages.length === 0 || targetMessages.length > 0) return;
    try {
      localStorage.setItem(`${MESSAGES_KEY}:${owner}`, JSON.stringify(guestMessages));
      if (!target.customerProfile && guest.customerProfile) {
        localStorage.setItem(`${PROFILE_KEY}:${owner}`, JSON.stringify(guest.customerProfile));
      }
      if (!target.sessionId && guest.sessionId) {
        localStorage.setItem(`${SESSION_KEY}:${owner}`, JSON.stringify(guest.sessionId));
      }
      for (const key of [PROFILE_KEY, MESSAGES_KEY, SESSION_KEY, STAGE_KEY]) {
        localStorage.removeItem(`${key}:guest`);
      }
    } catch {
      // private mode — state merge stays in memory only
    }
  },
  resetConversation: () => {
    for (const key of [PROFILE_KEY, MESSAGES_KEY, SESSION_KEY, STAGE_KEY]) {
      localStorage.removeItem(`${key}:${get().owner}`);
    }
    set({ sessionId: null, messages: [], customerProfile: emptyProfile(),
      currentStage: 'explore', recommendations: null,
      conversationVersion: get().conversationVersion + 1 });
  },
  resetChatState: () => {
    for (const key of [MESSAGES_KEY, SESSION_KEY]) {
      try { localStorage.removeItem(`${key}:${get().owner}`); } catch { /* private mode */ }
    }
    set({ sessionId: null, messages: [], recommendations: null,
      conversationVersion: get().conversationVersion + 1 });
  },
  resetUserScopedState: () => {
    const owner = get().owner;
    for (const key of [PROFILE_KEY, MESSAGES_KEY, SHORTLIST_KEY, STAGE_KEY, SESSION_KEY]) {
      try { localStorage.removeItem(`${key}:${owner}`); } catch { /* private mode */ }
    }
    set({ sessionId: null, messages: [], customerProfile: emptyProfile(),
      currentStage: 'explore', shortlistedVehicleIds: [], recommendations: null,
      conversationVersion: get().conversationVersion + 1 });
  },
  sessionId: persisted.sessionId ?? null,
  currentStage: (persisted.currentStage as AppState['currentStage']) ?? 'explore',
  messages: persisted.messages ?? [],
  customerProfile: persisted.customerProfile ?? {
    budgetMaxVND: null,
    passengerCount: null,
    usageModes: [],
    dailyDistanceKm: null,
    priorities: []
  },
  uiContext: {
    page: 'home',
    vehicleId: null,
    variantId: null,
    variantIds: [],
    search: '',
  },
  catalog: [],
  shortlistedVehicleIds: persisted.shortlistedVehicleIds ?? [],
  recommendations: null,
  isAiDrawerOpen: false,

  addMessage: (message) => {
    const messages = [...get().messages, message];
    set({ messages });
    localStorage.setItem(`${MESSAGES_KEY}:${get().owner}`, JSON.stringify(messages));
  },
  
  updateProfile: (profile) => {
    const customerProfile = { ...get().customerProfile, ...profile };
    set({ customerProfile });
    localStorage.setItem(`${PROFILE_KEY}:${get().owner}`, JSON.stringify(customerProfile));
  },
  
  updateUiContext: (context) => set((state) => ({ 
    uiContext: { ...state.uiContext, ...context } 
  })),
  
  setStage: (stage) => {
    set({ currentStage: stage });
    localStorage.setItem(`${STAGE_KEY}:${get().owner}`, JSON.stringify(stage));
  },
  
  toggleAiDrawer: (open) => set((state) => ({ 
    isAiDrawerOpen: open !== undefined ? open : !state.isAiDrawerOpen 
  })),
  
  addToShortlist: (vehicleId) => {
    const current = get().shortlistedVehicleIds;
    if (!current.includes(vehicleId)) {
      const updated = [...current, vehicleId];
      set({ shortlistedVehicleIds: updated });
      localStorage.setItem(`${SHORTLIST_KEY}:${get().owner}`, JSON.stringify(updated));
    }
  },
  
  removeFromShortlist: (vehicleId) => {
    const updated = get().shortlistedVehicleIds.filter(id => id !== vehicleId);
    set({ shortlistedVehicleIds: updated });
    localStorage.setItem(`${SHORTLIST_KEY}:${get().owner}`, JSON.stringify(updated));
  },
  
  clearShortlist: () => {
    set({ shortlistedVehicleIds: [] });
    localStorage.setItem(`${SHORTLIST_KEY}:${get().owner}`, JSON.stringify([]));
  },
  
  setSessionId: (sessionId) => {
    set({ sessionId });
    localStorage.setItem(`${SESSION_KEY}:${get().owner}`, JSON.stringify(sessionId));
  },

  resetAll: () => {
    const owner = get().owner;
    for (const key of [PROFILE_KEY, MESSAGES_KEY, SHORTLIST_KEY, STAGE_KEY, SESSION_KEY]) {
      try { localStorage.removeItem(`${key}:${owner}`); } catch { /* private mode */ }
    }
    set({
      sessionId: null,
      currentStage: 'explore',
      messages: [],
      customerProfile: {
        budgetMaxVND: null,
        passengerCount: null,
        usageModes: [],
        dailyDistanceKm: null,
        priorities: []
      },
      shortlistedVehicleIds: [],
      recommendations: null,
      conversationVersion: get().conversationVersion + 1,
    });
  },
}));

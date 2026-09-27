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
function loadPersistedState() {
  try {
    const profile = localStorage.getItem(PROFILE_KEY);
    const messages = localStorage.getItem(MESSAGES_KEY);
    const shortlist = localStorage.getItem(SHORTLIST_KEY);
    const stage = localStorage.getItem(STAGE_KEY);
    const session = localStorage.getItem(SESSION_KEY);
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

const persisted = loadPersistedState();

// Store definition
export const useAppStore = create<AppState>((set, get) => ({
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
    variantId: null
  },
  catalog: [],
  shortlistedVehicleIds: persisted.shortlistedVehicleIds ?? [],
  recommendations: null,
  isAiDrawerOpen: false,

  addMessage: (message) => {
    const messages = [...get().messages, message];
    set({ messages });
    localStorage.setItem(MESSAGES_KEY, JSON.stringify(messages));
  },
  
  updateProfile: (profile) => {
    const customerProfile = { ...get().customerProfile, ...profile };
    set({ customerProfile });
    localStorage.setItem(PROFILE_KEY, JSON.stringify(customerProfile));
  },
  
  updateUiContext: (context) => set((state) => ({ 
    uiContext: { ...state.uiContext, ...context } 
  })),
  
  setStage: (stage) => {
    set({ currentStage: stage });
    localStorage.setItem(STAGE_KEY, JSON.stringify(stage));
  },
  
  toggleAiDrawer: (open) => set((state) => ({ 
    isAiDrawerOpen: open !== undefined ? open : !state.isAiDrawerOpen 
  })),
  
  addToShortlist: (vehicleId) => {
    const current = get().shortlistedVehicleIds;
    if (!current.includes(vehicleId)) {
      const updated = [...current, vehicleId];
      set({ shortlistedVehicleIds: updated });
      localStorage.setItem(SHORTLIST_KEY, JSON.stringify(updated));
    }
  },
  
  removeFromShortlist: (vehicleId) => {
    const updated = get().shortlistedVehicleIds.filter(id => id !== vehicleId);
    set({ shortlistedVehicleIds: updated });
    localStorage.setItem(SHORTLIST_KEY, JSON.stringify(updated));
  },
  
  clearShortlist: () => {
    set({ shortlistedVehicleIds: [] });
    localStorage.setItem(SHORTLIST_KEY, JSON.stringify([]));
  },
  
  setSessionId: (sessionId) => {
    set({ sessionId });
    localStorage.setItem(SESSION_KEY, JSON.stringify(sessionId));
  },

  resetAll: () => {
    localStorage.removeItem(PROFILE_KEY);
    localStorage.removeItem(MESSAGES_KEY);
    localStorage.removeItem(SHORTLIST_KEY);
    localStorage.removeItem(STAGE_KEY);
    localStorage.removeItem(SESSION_KEY);
    set({
      sessionId: 'session_' + Date.now(),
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
    });
  },
}));

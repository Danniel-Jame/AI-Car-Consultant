import { create } from 'zustand';

// Types and Interfaces
export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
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
}

// Store definition
export const useAppStore = create<AppState>((set) => ({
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
  uiContext: {
    page: 'home',
    vehicleId: null,
    variantId: null
  },
  catalog: [],
  shortlistedVehicleIds: [],
  recommendations: null,
  isAiDrawerOpen: false,

  addMessage: (message) => set((state) => ({ messages: [...state.messages, message] })),
  updateProfile: (profile) => set((state) => ({ customerProfile: { ...state.customerProfile, ...profile } })),
  updateUiContext: (context) => set((state) => ({ uiContext: { ...state.uiContext, ...context } })),
  setStage: (stage) => set({ currentStage: stage }),
  toggleAiDrawer: (open) => set((state) => ({ isAiDrawerOpen: open !== undefined ? open : !state.isAiDrawerOpen }))
}));

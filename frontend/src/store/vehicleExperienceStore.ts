/**
 * Vehicle experience store — VehicleExperienceContext (brief §VEHICLE
 * INTELLIGENCE STATE). SEPARATE from the Sales Advisor chat store
 * (`useAppStore`): no messages, no profile, no recommendation state.
 *
 * Frontend owns selection/highlight/camera/focus/UI state; the Vehicle
 * Intelligence API only receives structured context. Raw Three.js object
 * references must never enter this store (none exist today).
 */
import { create } from 'zustand';

export type ExperienceMode = 'image' | 'explore' | 'interior' | 'semantic';

export interface VehicleExperienceContext {
  vehicleId: string | null;
  variantId: string | null;
  mediaMode: ExperienceMode;
  selectedPartId: string | null;
  selectedPartCategory: string | null;
  comparisonVehicleId: string | null;
  comparisonVariantId: string | null;
  /** Session-scoped id for behavior correlation (not the chat session). */
  experienceSessionId: string;
}

interface VehicleExperienceState extends VehicleExperienceContext {
  setContext: (patch: Partial<VehicleExperienceContext>) => void;
  selectPart: (partId: string | null, category?: string | null) => void;
  resetExperience: (vehicleId: string | null, variantId: string | null) => void;
}

function newExperienceSessionId(): string {
  try {
    return `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  } catch {
    return `exp-${Date.now()}`;
  }
}

export const useVehicleExperience = create<VehicleExperienceState>((set) => ({
  vehicleId: null,
  variantId: null,
  mediaMode: 'image',
  selectedPartId: null,
  selectedPartCategory: null,
  comparisonVehicleId: null,
  comparisonVariantId: null,
  experienceSessionId: newExperienceSessionId(),

  setContext: (patch) => set((state) => ({ ...state, ...patch })),

  selectPart: (partId, category = null) =>
    set((state) => ({
      ...state,
      selectedPartId: partId,
      selectedPartCategory: partId ? (category ?? state.selectedPartCategory) : null,
    })),

  resetExperience: (vehicleId, variantId) =>
    set({
      vehicleId,
      variantId,
      mediaMode: 'image',
      selectedPartId: null,
      selectedPartCategory: null,
      comparisonVehicleId: null,
      comparisonVariantId: null,
      experienceSessionId: newExperienceSessionId(),
    }),
}));

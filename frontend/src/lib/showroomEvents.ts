/**
 * Showroom behavior events — semantic interaction layer for the Behavior
 * Intelligence system (§§36–39).
 *
 * Only meaningful user intent is emitted (open/close/click/question).
 * Never mousemove, never per-frame. Payloads carry identity + context,
 * never sensitive data (no phone/email/address/note content).
 *
 * Events POST to `/behavior/events` fire-and-forget AND accumulate in a
 * bounded local buffer (offline fallback + debugging via
 * `getShowroomEvents()`).
 */
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/authStore';
import { request } from './api';

export type ShowroomEventType =
  | 'vehicle_explore_open'
  | 'vehicle_explore_close'
  | 'vehicle_interior_open'
  | 'vehicle_part_click'
  | 'vehicle_part_ai_question'
  | 'vehicle_view_change';

export interface ShowroomEvent {
  event: ShowroomEventType;
  session_id: string | null;
  user_id: string | null;
  vehicle_id: string;
  variant_id: string | null;
  part_id: string | null;
  experience_mode: 'image' | 'explore' | 'interior';
  timestamp: string;
  metadata: Record<string, unknown>;
}

const BUFFER_KEY = 'p088_showroom_events';
const BUFFER_CAP = 200;

const buffer: ShowroomEvent[] = [];

function readPersisted(): ShowroomEvent[] {
  try {
    const raw = sessionStorage.getItem(BUFFER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let hydrated = false;

export function emitShowroomEvent(
  type: ShowroomEventType,
  payload: {
    vehicle_id: string;
    variant_id?: string | null;
    part_id?: string | null;
    experience_mode: ShowroomEvent['experience_mode'];
    metadata?: Record<string, unknown>;
  },
): ShowroomEvent {
  if (!hydrated) {
    hydrated = true;
    for (const e of readPersisted()) buffer.push(e);
  }
  const event: ShowroomEvent = {
    event: type,
    session_id: useAppStore.getState().sessionId,
    user_id: useAuthStore.getState().user?.id ?? null,
    vehicle_id: payload.vehicle_id,
    variant_id: payload.variant_id ?? null,
    part_id: payload.part_id ?? null,
    experience_mode: payload.experience_mode,
    timestamp: new Date().toISOString(),
    metadata: payload.metadata ?? {},
  };
  buffer.push(event);
  while (buffer.length > BUFFER_CAP) buffer.shift();
  try {
    sessionStorage.setItem(BUFFER_KEY, JSON.stringify(buffer));
  } catch {
    // ignore quota errors — memory buffer still serves this session
  }
  // Fire-and-forget upload; Behavior Intelligence must never block UI
  // or break the showroom when the backend is unreachable.
  void request('/behavior/events', {
    method: 'POST',
    auth: false,
    timeoutMs: 8000,
    body: {
      event: event.event,
      session_id: event.session_id,
      vehicle_id: event.vehicle_id,
      variant_id: event.variant_id,
      part_id: event.part_id,
      experience_mode: event.experience_mode,
      metadata: event.metadata,
    },
  }).catch(() => undefined);
  return event;
}

export function getShowroomEvents(): ShowroomEvent[] {
  if (!hydrated) {
    hydrated = true;
    for (const e of readPersisted()) buffer.push(e);
  }
  return [...buffer];
}

export function clearShowroomEvents(): void {
  buffer.length = 0;
  try {
    sessionStorage.removeItem(BUFFER_KEY);
  } catch {
    // ignore
  }
}

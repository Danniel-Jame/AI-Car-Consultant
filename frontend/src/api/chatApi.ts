/**
 * Chat API Client
 * Handles chat interactions with the AI Copilot agent
 */

import type { CustomerProfile } from '../store/useAppStore';

// API Base URL - use Vite proxy in dev (see vite.config.ts), absolute in prod
const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export interface ChatApiResponse {
  response: string;
  intent?: string;
  extracted_profile?: Partial<CustomerProfile>;
  recommendations?: Recommendation[];
  conflicts?: Conflict[];
  needs_clarification?: boolean;
  guardrail_blocked?: boolean;
}

export interface Recommendation {
  vehicle_id: string;
  variant_id: string;
  score: number;
  price_vnd: number;
  seat_count: number;
  range_km: number | null;
  match_reasons: string[];
  trade_offs: string[];
}

export interface Conflict {
  constraint: string;
  message: string;
}

// === Raw BE shapes (defensive) ===============================================

interface RawRec {
  vehicle_id?: string;
  variant_id?: string;
  score?: number;
  price_vnd?: number | string;
  seat_count?: number;
  range_km?: number | null;
  features?: unknown;
  match_reasons?: string[];
  trade_offs?: string[];
}

const adaptChatRec = (r: RawRec): Recommendation => ({
  vehicle_id: r.vehicle_id ?? '',
  variant_id: r.variant_id ?? '',
  score: r.score ?? 0,
  price_vnd:
    typeof r.price_vnd === 'string' ? Number(r.price_vnd) : r.price_vnd ?? 0,
  seat_count: r.seat_count ?? 5,
  range_km: typeof r.range_km === 'string' ? Number(r.range_km) : r.range_km ?? null,
  match_reasons: r.match_reasons ?? [],
  trade_offs: r.trade_offs ?? [],
});

let cachedToken: string | null = null;

async function getAuthToken(): Promise<string | null> {
  if (cachedToken) return cachedToken;
  try {
    const stored = localStorage.getItem('auth_token');
    if (stored) {
      cachedToken = stored;
      return cachedToken;
    }
  } catch {
    // ignore
  }

  try {
    const username = `guest_${Math.random().toString(36).substring(2, 9)}`;
    const password = 'demo-password-123';
    await fetch(`${API_BASE}/auth/register/customer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });

    const formData = new URLSearchParams();
    formData.append('username', username);
    formData.append('password', password);
    const tokenRes = await fetch(`${API_BASE}/auth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData,
    });

    if (tokenRes.ok) {
      const data = await tokenRes.json();
      cachedToken = data.access_token;
      try {
        if (cachedToken) localStorage.setItem('auth_token', cachedToken);
      } catch {
        // ignore
      }
      return cachedToken;
    }
  } catch (err) {
    console.warn('Could not auto-authenticate customer:', err);
  }
  return null;
}

/**
 * Send chat message to AI Copilot agent
 * Falls back to mock responses when backend is unavailable
 */
export async function sendChatMessage(
  message: string,
  currentProfile: CustomerProfile,
  options?: {
    uiContext?: Record<string, unknown>;
    sessionId?: string;
    history?: Array<{ role: string; content: string }>;
  }
): Promise<ChatApiResponse> {
  const payload: Record<string, unknown> = {
    message,
  };

  if (options?.history && options.history.length > 0) {
    payload.history = options.history;
  }
  if (options?.uiContext !== undefined) {
    payload.ui_context = options.uiContext;
  }
  if (options?.sessionId) {
    payload.session_id = options.sessionId;
  }
  const profile = profileToApiFormat(currentProfile);
  if (profile !== null) {
    payload.current_profile = profile;
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000); // 60s timeout

    const token = await getAuthToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    let response = await fetch(`${API_BASE}/chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (response.status === 401) {
      cachedToken = null;
      try {
        localStorage.removeItem('auth_token');
      } catch {
        // ignore
      }
      const freshToken = await getAuthToken();
      if (freshToken) {
        headers['Authorization'] = `Bearer ${freshToken}`;
        response = await fetch(`${API_BASE}/chat`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      }
    }

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HTTP ${response.status}: ${errorText || response.statusText}`);
    }

    const data = await response.json();

    // Convert API response to app format (defensive against BE schema drift)
    return {
      response: data.response ?? '',
      intent: data.intent,
      extracted_profile: apiProfileToAppFormat(data.extracted_profile),
      recommendations: Array.isArray(data.recommendations)
        ? data.recommendations.map(adaptChatRec)
        : undefined,
      conflicts: data.conflicts,
      needs_clarification: data.needs_clarification,
      guardrail_blocked: data.guardrail_blocked,
    };
  } catch (error) {
    // Fallback to mock responses when backend is unavailable
    console.warn('Backend unavailable, using mock responses:', error);
    return getMockResponse(message, currentProfile);
  }
}

/**
 * Convert app profile format to API format
 */
function profileToApiFormat(profile: CustomerProfile): Record<string, unknown> | null {
  // Only send non-null values
  const result: Record<string, unknown> = {};

  if (profile.budgetMaxVND !== null) {
    result.budget_max_vnd = profile.budgetMaxVND;
  }
  if (profile.passengerCount !== null) {
    result.seat_count = profile.passengerCount;
  }
  if (profile.usageModes.length > 0) {
    const validModes = profile.usageModes.filter((m) => m && m.length > 0);
    if (validModes.length > 0) {
      result.usage = validModes[0];
      result.usage_modes = validModes;
    }
  }
  if (profile.dailyDistanceKm !== null) {
    result.daily_distance_km = profile.dailyDistanceKm;
  }
  if (profile.priorities.length > 0) {
    result.required_features = profile.priorities;
  }

  return Object.keys(result).length > 0 ? result : null;
}

/**
 * Convert API profile format to app format
 */
function apiProfileToAppFormat(apiProfile: Record<string, unknown> | null | undefined): Partial<CustomerProfile> | undefined {
  if (!apiProfile) return undefined;

  const result: Partial<CustomerProfile> = {};

  if (apiProfile.budget_max_vnd !== undefined) {
    result.budgetMaxVND = apiProfile.budget_max_vnd as number;
  }
  if (apiProfile.seat_count !== undefined) {
    result.passengerCount = apiProfile.seat_count as number;
  }
  if (apiProfile.usage !== undefined) {
    result.usageModes = [apiProfile.usage as string];
  }
  if (apiProfile.usage_modes !== undefined) {
    result.usageModes = apiProfile.usage_modes as string[];
  }
  if (apiProfile.daily_distance_km !== undefined) {
    result.dailyDistanceKm = apiProfile.daily_distance_km as number;
  }
  if (apiProfile.required_features !== undefined) {
    result.priorities = apiProfile.required_features as string[];
  }

  return result;
}

/**
 * Mock responses when backend is unavailable
 * @deprecated Use real backend for production
 */
function getMockResponse(
  message: string,
  currentProfile: CustomerProfile
): ChatApiResponse {
  const lowerMsg = message.toLowerCase();

  // Simulate AI thinking delay
  return new Promise((resolve) => {
    setTimeout(() => {
      let response = "Xin lỗi, hiện tại server đang bận. Bạn có thể thử lại sau không?";
      const extractedProfile: Partial<CustomerProfile> = {};

      // Basic extraction simulation
      if (lowerMsg.includes("4 người") || lowerMsg.includes("4 nguoi")) {
        extractedProfile.passengerCount = 4;
        response = "Mình đã ghi nhận gia đình 4 người. Bạn thường đi khoảng bao nhiêu km mỗi ngày?";
      }

      if (lowerMsg.includes("800 triệu") || lowerMsg.includes("800 trieu") || lowerMsg.includes("800tr")) {
        extractedProfile.budgetMaxVND = 800_000_000;
        response = "Với ngân sách khoảng 800 triệu, bạn có muốn xem các dòng xe nào không?";
      }

      if (lowerMsg.includes("5 người") || lowerMsg.includes("5 nguoi")) {
        extractedProfile.passengerCount = 5;
      }

      if (lowerMsg.includes("7 chỗ") || lowerMsg.includes("7 cho")) {
        extractedProfile.passengerCount = 7;
        response = "Mình đã ghi nhận bạn cần xe 7 chỗ. Bạn có ngân sách dự kiến là bao nhiêu?";
      }

      if (lowerMsg.includes("đi làm") || lowerMsg.includes("nội đô") || lowerMsg.includes("phố")) {
        extractedProfile.usageModes = [...new Set([...currentProfile.usageModes, "city", "urban"])];
        response = "Mình đã ghi nhận bạn cần xe đi trong thành phố. Bạn có muốn ưu tiên xe tiết kiệm năng lượng không?";
      }

      if (lowerMsg.includes("về quê") || lowerMsg.includes("đường dài") || lowerMsg.includes("tỉnh")) {
        extractedProfile.usageModes = [...new Set([...currentProfile.usageModes, "long_distance"])];
        response = "Mình đã ghi nhận bạn hay đi xa. Bạn có muốn ưu tiên tầm hoạt động (range) lớn không?";
      }

      if (lowerMsg.includes("gia đình") || lowerMsg.includes("cả nhà")) {
        extractedProfile.usageModes = [...new Set([...currentProfile.usageModes, "family"])];
      }

      if (lowerMsg.includes("tư vấn") && (lowerMsg.includes("người") || lowerMsg.includes("chuyên"))) {
        response = "Cảm ơn bạn! Tôi sẽ chuyển yêu cầu đến đội ngũ tư vấn viên. Bạn có thể để lại số điện thoại để chúng tôi liên hệ nhé!";
      }

      resolve({
        response,
        extracted_profile: extractedProfile,
        needs_clarification: Object.keys(extractedProfile).length === 0,
      });
    }, 800);
  }) as unknown as ChatApiResponse;
}

// Backwards compatibility alias
export const mockSendChatMessage = sendChatMessage;

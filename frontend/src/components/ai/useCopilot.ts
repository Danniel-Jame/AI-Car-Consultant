/**
 * Copilot conversation logic — backend session persisted, profile synced.
 * UI-agnostic: FloatingChat renders it compactly.
 */
import { useState } from 'react';
import { useAppStore, type CustomerProfile } from '../../store/useAppStore';
import { sendChatMessage } from '../../api/chatApi';
import { ApiError, apiErrorMessage } from '../../lib/api';
import type { CustomerProfile as ApiProfile, RecommendationCandidate } from '../../types/api';

/** App (camelCase) profile → backend (snake_case) contract. */
export function toBackendProfile(p: CustomerProfile): ApiProfile {
  const out: ApiProfile = {};
  if (p.budgetMaxVND !== null) out.budget_max_vnd = p.budgetMaxVND;
  if (p.passengerCount !== null) out.seat_count = p.passengerCount;
  if (p.usageModes.length > 0) {
    out.usage_modes = p.usageModes;
    const known = ['family', 'city', 'urban', 'long_distance', 'mixed', 'weekend_trip'] as const;
    const first = p.usageModes.find((m): m is (typeof known)[number] =>
      (known as readonly string[]).includes(m),
    );
    if (first) out.usage = first;
  }
  if (p.dailyDistanceKm !== null) out.daily_distance_km = p.dailyDistanceKm;
  if (p.priorities.length > 0) out.required_features = p.priorities;
  return out;
}

/** Backend extracted profile → app store shape. */
export function toAppProfilePatch(e: Record<string, unknown>): Partial<CustomerProfile> {
  const patch: Partial<CustomerProfile> = {};
  if (typeof e.budget_max_vnd === 'number') patch.budgetMaxVND = e.budget_max_vnd;
  if (typeof e.seat_count === 'number') patch.passengerCount = e.seat_count;
  if (typeof e.daily_distance_km === 'number') patch.dailyDistanceKm = e.daily_distance_km;
  if (typeof e.usage === 'string') patch.usageModes = [e.usage];
  if (Array.isArray(e.usage_modes)) patch.usageModes = e.usage_modes as string[];
  if (Array.isArray(e.required_features)) patch.priorities = e.required_features as string[];
  return patch;
}

export function useCopilot() {
  const messages = useAppStore((s) => s.messages);
  const addMessage = useAppStore((s) => s.addMessage);
  const customerProfile = useAppStore((s) => s.customerProfile);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const uiContext = useAppStore((s) => s.uiContext);
  const setSessionId = useAppStore((s) => s.setSessionId);
  const isOpen = useAppStore((s) => s.isAiDrawerOpen);
  const setOpen = useAppStore((s) => s.toggleAiDrawer);

  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [recommendations, setRecommendations] = useState<RecommendationCandidate[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);
  const [serverMsgIds, setServerMsgIds] = useState<Record<string, string>>({});
  const [unread, setUnread] = useState(0);

  async function send(text?: string) {
    const userMsgText = (text ?? inputText).trim();
    if (!userMsgText || isTyping) return;
    setInputText('');
    setChatError(null);
    addMessage({
      id: Date.now().toString(),
      role: 'user',
      content: userMsgText,
      timestamp: new Date().toISOString(),
    });
    setIsTyping(true);
    try {
      const history = useAppStore.getState().messages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const response = await sendChatMessage(userMsgText, {
        sessionId: useAppStore.getState().sessionId || undefined,
        currentProfile: toBackendProfile(customerProfile),
        uiContext: uiContext as unknown as Record<string, unknown>,
        history,
      });
      if (response.session_id) setSessionId(response.session_id);
      if (response.extracted_profile) {
        updateProfile(toAppProfilePatch(response.extracted_profile as unknown as Record<string, unknown>));
      }
      if (response.recommendations && response.recommendations.length > 0) {
        setRecommendations(response.recommendations);
      }
      const localId = (Date.now() + 1).toString();
      if (response.message_id) {
        setServerMsgIds((prev) => ({ ...prev, [localId]: response.message_id as string }));
      }
      addMessage({
        id: localId,
        role: 'assistant',
        content: response.response,
        timestamp: new Date().toISOString(),
      });
      if (!useAppStore.getState().isAiDrawerOpen) setUnread((n) => n + 1);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404 && useAppStore.getState().sessionId) {
        setSessionId(null);
        setIsTyping(false);
        await send(userMsgText);
        return;
      }
      setChatError(apiErrorMessage(error));
    } finally {
      setIsTyping(false);
    }
  }

  function reset() {
    setSessionId(null);
    setInputText('');
    setRecommendations([]);
    setChatError(null);
    setUnread(0);
  }

  function open() {
    setUnread(0);
    setOpen(true);
  }

  return {
    messages,
    customerProfile,
    uiContext,
    inputText,
    setInputText,
    isTyping,
    recommendations,
    chatError,
    setChatError,
    serverMsgIds,
    unread,
    isOpen,
    open,
    close: () => setOpen(false),
    send,
    reset,
  };
}

export type Copilot = ReturnType<typeof useCopilot>;

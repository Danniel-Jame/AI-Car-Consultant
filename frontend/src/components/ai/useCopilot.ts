/**
 * Copilot conversation logic — backend session persisted, profile synced.
 * UI-agnostic: FloatingChat renders it compactly.
 *
 * Guest quota: anonymous users get GUEST_AI_MESSAGE_LIMIT successful turns
 * (server-enforced, GUEST_CHAT_LIMIT_REACHED → gated login state). The count is
 * never shown; once it is used up the composer turns into a persistent sign-in bar,
 * restored from /chat/guest-quota on every mount so a reload or new chat keeps it.
 * Handoff: response_mode=handoff surfaces lead/test-drive actions.
 */
import { useEffect, useRef, useState } from 'react';
import { useAppStore, type CustomerProfile } from '../../store/useAppStore';
import { GUEST_AI_MESSAGE_LIMIT, fetchGuestQuota, getGuestClientId, sendChatMessage } from '../../api/chatApi';
import { ApiError, apiErrorMessage } from '../../lib/api';
import i18n from '../../i18n/config';
import { useAuthStore } from '../../store/authStore';
import type { ChatAction, CustomerProfile as ApiProfile, RecommendationCandidate } from '../../types/api';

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
  if (p.phone) out.phone = p.phone;
  if (p.fullName) out.full_name = p.fullName;
  if (p.city) out.city = p.city;
  if (p.email) out.email = p.email;
  return out;
}

/** Backend extracted profile → app store shape. */
export function toAppProfilePatch(e: Record<string, unknown>): Partial<CustomerProfile> {
  const patch: Partial<CustomerProfile> = {};
  if (typeof e.budget_max_vnd === 'number') patch.budgetMaxVND = e.budget_max_vnd;
  if (typeof e.seat_count === 'number') patch.passengerCount = e.seat_count;
  else if (typeof e.family_size === 'number') patch.passengerCount = e.family_size;
  if (typeof e.daily_distance_km === 'number') patch.dailyDistanceKm = e.daily_distance_km;
  if (typeof e.usage === 'string') patch.usageModes = [e.usage];
  if (Array.isArray(e.usage_modes)) patch.usageModes = e.usage_modes as string[];
  if (Array.isArray(e.priorities)) patch.priorities = e.priorities as string[];
  if (Array.isArray(e.required_features)) patch.priorities = e.required_features as string[];
  if (typeof e.phone === 'string') patch.phone = e.phone;
  if (typeof e.full_name === 'string') patch.fullName = e.full_name;
  if (typeof e.city === 'string') patch.city = e.city;
  if (typeof e.email === 'string') patch.email = e.email;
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
  const conversations = useAppStore((s) => s.conversations);
  const activeConversationId = useAppStore((s) => s.activeConversationId);
  const startNewConversation = useAppStore((s) => s.startNewConversation);
  const loadConversation = useAppStore((s) => s.loadConversation);
  const deleteConversation = useAppStore((s) => s.deleteConversation);

  const [inputText, setInputText] = useState(() => {
    try {
      return sessionStorage.getItem('p088_chat_draft') ?? '';
    } catch {
      return '';
    }
  });
  const [isTyping, setIsTyping] = useState(false);
  const [recommendations, setRecommendations] = useState<RecommendationCandidate[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [authExpired, setAuthExpired] = useState(false);
  const [guestGated, setGuestGated] = useState(false);
  const [guestRemaining, setGuestRemaining] = useState<number | null>(null);
  const [handoffActions, setHandoffActions] = useState<ChatAction[]>([]);
  const [serverMsgIds, setServerMsgIds] = useState<Record<string, string>>({});
  const [unread, setUnread] = useState(0);
  const pending = useRef(false);
  const owner = useAppStore((s) => s.owner);
  const conversationVersion = useAppStore((s) => s.conversationVersion);

  // Identity isolation: ephemeral copilot state (recommendations, drafts,
  // badges) must never leak across accounts. The store remounts FloatingChat
  // on switchOwner, but this clears state even if the hook instance survives.
  useEffect(() => {
    setRecommendations([]);
    setServerMsgIds({});
    setChatError(null);
    setSessionExpired(false);
    setAuthExpired(false);
    setHandoffActions([]);
    setUnread(0);
    try {
      setInputText(sessionStorage.getItem('p088_chat_draft') ?? '');
    } catch {
      setInputText('');
    }
    setIsTyping(false);
    pending.current = false;
  }, [owner, conversationVersion]);

  // Guests: the quota lives on the server per browser, so ask it rather than trust local state.
  const token = useAuthStore((s) => s.token);
  useEffect(() => {
    // Signed in: the gate never applies (see the returned `guestGated`).
    if (token) return;
    let live = true;
    fetchGuestQuota(getGuestClientId())
      .then((q) => {
        if (!live) return;
        setGuestRemaining(q.remaining);
        setGuestGated(q.remaining <= 0);
      })
      .catch(() => {
        // Quota unknown: the next send learns it from the server.
      });
    return () => {
      live = false;
    };
  }, [token, owner, conversationVersion]);

  // Persist unsent draft so expiry recovery can restore it.
  useEffect(() => {
    try {
      if (inputText) sessionStorage.setItem('p088_chat_draft', inputText);
      else sessionStorage.removeItem('p088_chat_draft');
    } catch {
      // ignore
    }
  }, [inputText]);

  async function send(text?: string) {
    const userMsgText = (text ?? inputText).trim();
    if (!userMsgText || pending.current || useAuthStore.getState().status === 'loading') return;
    if (guestGated && !useAuthStore.getState().token) return;
    pending.current = true;
    const version = useAppStore.getState().conversationVersion;
    const token = useAuthStore.getState().token;
    const isCurrent = () => version === useAppStore.getState().conversationVersion && token === useAuthStore.getState().token;
    const history = useAppStore.getState().messages.slice(-8).map(({ role, content }) => ({ role, content }));
    setInputText('');
    try {
      sessionStorage.removeItem('p088_chat_draft');
    } catch {
      // ignore
    }
    setChatError(null);
    addMessage({
      id: Date.now().toString(),
      role: 'user',
      content: userMsgText,
      timestamp: new Date().toISOString(),
    });
    setIsTyping(true);
    try {
      const isGuest = !useAuthStore.getState().token;
      const freshProfile = useAppStore.getState().customerProfile;
      const response = await sendChatMessage(userMsgText, {
        sessionId: useAppStore.getState().sessionId || undefined,
        currentProfile: toBackendProfile(freshProfile),
        uiContext: uiContext as unknown as Record<string, unknown>,
        history,
        guestClientId: isGuest ? getGuestClientId() : undefined,
      });
      if (!isCurrent()) return;
      if (response.session_id) setSessionId(response.session_id);
      if (typeof response.guest_remaining_turns === 'number') {
        setGuestRemaining(response.guest_remaining_turns);
        if (isGuest && response.guest_remaining_turns <= 0) setGuestGated(true);
      }
      if (response.intent === 'profile_reset' || (response as unknown as { profile_cleared?: boolean }).profile_cleared) {
        void useAppStore.getState().resetCustomerProfile();
      } else if (response.customer_profile) {
        updateProfile(toAppProfilePatch(response.customer_profile as unknown as Record<string, unknown>));
      }
      if (response.customer_contact) {
        const c = response.customer_contact;
        useAuthStore.setState((s) => ({
          user: s.user ? {
            ...s.user,
            ...(c.phone ? { phone: c.phone } : {}),
            ...(c.full_name ? { full_name: c.full_name } : {}),
            ...(c.city ? { city: c.city } : {}),
            ...(c.email ? { email: c.email } : {}),
          } : null,
        }));
      }
      if (response.recommendations && response.recommendations.length > 0) {
        setRecommendations(response.recommendations);
      } else {
        setRecommendations([]);
      }
      if (response.actions && response.actions.length > 0) {
        setHandoffActions(response.actions.filter((a) =>
          a.type === 'handoff_lead' || a.type === 'handoff_test_drive' ||
          a.type === 'open_tco' || a.type === 'open_compare' || a.type === 'open_vehicle' ||
          a.type === 'open_my_leads'));
      } else {
        setHandoffActions([]);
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
      if (!isCurrent()) return;
      if (error instanceof ApiError && error.status === 401) {
        // Token expired: central handler already moved auth to expired;
        // restore the attempted text as draft, single attempt only.
        useAuthStore.getState().handleUnauthorized();
        setAuthExpired(true);
        setInputText(userMsgText);
        setChatError(i18n.t('err.sessionExpired'));
        return;
      }
      if (error instanceof ApiError && (error.code === 'GUEST_CHAT_LIMIT_REACHED' || error.status === 403)) {
        // The sign-in bar replaces the composer; keep the unanswered question as the draft.
        setGuestGated(true);
        setGuestRemaining(0);
        setInputText(userMsgText);
        return;
      }
      if (error instanceof ApiError && error.status === 404 && useAppStore.getState().sessionId) {
        // Backend chat session expired after idle: clear binding, offer restart.
        setSessionId(null);
        setSessionExpired(true);
        setChatError('Phiên trò chuyện đã hết hạn sau thời gian chờ. Bắt đầu phiên mới để tiếp tục.');
        return;
      }
      if (error instanceof ApiError && (error.status === 403 || error.status === 404) && useAppStore.getState().sessionId) {
        setSessionId(null);
      }
      setChatError(apiErrorMessage(error));
    } finally {
      pending.current = false;
      if (isCurrent()) setIsTyping(false);
    }
  }

  function reset() {
    startNewConversation();
    setInputText('');
    setRecommendations([]);
    setChatError(null);
    setSessionExpired(false);
    setAuthExpired(false);
    setHandoffActions([]);
    setUnread(0);
  }

  function handleLoadConversation(id: string) {
    loadConversation(id);
    setInputText('');
    setRecommendations([]);
    setChatError(null);
    setSessionExpired(false);
    setAuthExpired(false);
    setHandoffActions([]);
    setUnread(0);
  }

  function open() {
    setUnread(0);
    setOpen(true);
  }

  const isGuest = !token;

  return {
    messages,
    customerProfile,
    uiContext,
    conversations,
    activeConversationId,
    startNewConversation: reset,
    loadConversation: handleLoadConversation,
    deleteConversation,
    inputText,
    setInputText,
    isTyping,
    recommendations,
    chatError,
    setChatError,
    sessionExpired,
    authExpired,
    guestGated: guestGated && isGuest,
    guestRemaining: guestRemaining ?? GUEST_AI_MESSAGE_LIMIT,
    handoffActions,
    clearHandoffActions: () => setHandoffActions([]),
    serverMsgIds,
    unread,
    isOpen,
    open,
    close: () => setOpen(false),
    send,
    reset,
    resetCustomerProfile: useAppStore((s) => s.resetCustomerProfile),
  };
}

export type Copilot = ReturnType<typeof useCopilot>;

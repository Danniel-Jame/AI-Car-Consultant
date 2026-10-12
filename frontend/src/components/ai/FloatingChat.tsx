/**
 * Floating ViVi AI Copilot: World-class automotive assistant.
 * Powered by GPT-6 Luna with luxury glassmorphism, contextual quick actions,
 * car previews, and smart conversation starters.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuthStore } from '../../store/authStore';
import { useAppStore } from '../../store/useAppStore';
import { ChatMessage } from '../features/ChatMessage';
import { ChatInput } from '../features/ChatInput';
import { RecommendationCard } from '../features/RecommendationCard';
import { formatPriceVnd } from '../../lib/format';
import { useCopilot } from './useCopilot';
import './FloatingChat.css';

interface StarterAction {
  id: string;
  icon: string;
  title: string;
  desc: string;
  send?: string;
  to?: string;
}

const STARTER_ACTIONS: StarterAction[] = [
  {
    id: 'budget',
    icon: '⚡',
    title: 'Tư vấn theo ngân sách',
    desc: 'Tôi có ngân sách 500 triệu, cần tư vấn xe 5 chỗ đi làm hàng ngày',
    send: 'Tôi có ngân sách 500 triệu, cần tư vấn xe 5 chỗ đi làm hàng ngày',
  },
  {
    id: 'tco',
    icon: '🔋',
    title: 'Chi phí sở hữu & nuôi xe',
    desc: 'VF 5 Plus và Herio Green thì chi phí sở hữu và sạc điện như nào?',
    send: 'VF 5 Plus và Herio Green thì chi phí sở hữu và sạc điện như nào?',
  },
  {
    id: 'compare',
    icon: '⚖️',
    title: 'So sánh chi tiết thông số',
    desc: 'So sánh sự khác biệt giữa VF 6 và VF 7 về tầm hoạt động và tiện nghi',
    send: 'So sánh sự khác biệt giữa VF 6 và VF 7 về tầm hoạt động và tiện nghi',
  },
  {
    id: 'testdrive',
    icon: '🚗',
    title: 'Đăng ký lái thử Showroom',
    desc: 'Tôi muốn đăng ký lái thử mẫu xe VinFast tại Showroom gần nhất',
    send: 'Tôi muốn đăng ký lái thử mẫu xe VinFast tại Showroom gần nhất',
  },
  {
    id: 'reset',
    icon: '🧹',
    title: 'Làm mới hồ sơ & nhu cầu',
    desc: 'Xóa ngân sách và tiêu chí cũ để AI tư vấn lại từ đầu hoàn toàn mới',
    send: 'reset hồ sơ',
  },
];

const FOLLOW_UP_SUGGESTIONS = [
  'Làm mới hồ sơ chọn xe khác',
  'Chi phí nuôi xe mẫu này thế nào?',
  'So sánh với mẫu xe cùng phân khúc',
  'Chính sách thuê pin vs mua pin',
  'Đăng ký lái thử tại showroom',
];

export function FloatingChat() {
  const { t } = useTranslation();
  const copilot = useCopilot();
  const authStatus = useAuthStore((s) => s.status);
  const navigate = useNavigate();
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const profile = copilot.customerProfile;
  const hasActiveProfile = Boolean(
    profile.budgetMaxVND ||
    profile.passengerCount ||
    (profile.usageModes && profile.usageModes.length > 0) ||
    (profile.priorities && profile.priorities.length > 0)
  );

  const handleResetProfile = async () => {
    await copilot.resetCustomerProfile();
    setToast('✨ Đã làm mới hồ sơ cá nhân và xóa các ràng buộc cũ!');
    setTimeout(() => setToast(null), 3500);
  };

  function goAction(path: string) {
    copilot.close();
    copilot.clearHandoffActions();
    navigate(path);
  }

  function contextVehicle(): string | undefined {
    return copilot.recommendations[0]?.vehicle_id ?? useAppStore.getState().uiContext.vehicleId ?? undefined;
  }

  function contextVariant(): string | undefined {
    return copilot.recommendations[0]?.variant_id ?? useAppStore.getState().uiContext.variantId ?? undefined;
  }

  const { isOpen, close, messages, isTyping, unread } = copilot;
  const authExpiredState = useAuthStore((s) => s.status) === 'expired';

  useEffect(() => {
    if (!isOpen) setIsHistoryOpen(false);
  }, [isOpen]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, isTyping, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    if (window.matchMedia('(min-width: 641px)').matches) {
      const timer = setTimeout(() => inputRef.current?.focus(), 250);
      return () => {
        document.removeEventListener('keydown', onKey);
        clearTimeout(timer);
      };
    }
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, close]);

  useEffect(() => {
    const handleAskAi = (e: Event) => {
      const customEvent = e as CustomEvent<{ prompt?: string }>;
      const prompt = customEvent.detail?.prompt;
      if (prompt) {
        copilot.open();
        copilot.send(prompt);
      }
    };
    window.addEventListener('p088:ask-ai', handleAskAi);
    return () => window.removeEventListener('p088:ask-ai', handleAskAi);
  }, [copilot]);

  return (
    <>
      {/* Closed state: Luxury Floating ViVi Bot Launcher */}
      {!isOpen && (
        <motion.div
          className="fchat-fab-wrap"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="fchat-fab__aura" aria-hidden="true" />
          <motion.button
            type="button"
            className="fchat-fab"
            onClick={copilot.open}
            aria-label={t('chat.open', { defaultValue: 'Mở ViVi Copilot' })}
            title="ViVi AI Copilot • VinFast"
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.94 }}
          >
            {/* VinFast V-Wing Icon */}
            <svg className="fchat-fab__wing" viewBox="0 0 32 32" fill="none">
              <path
                d="M4 8L16 26L28 8L22 8L16 18L10 8L4 8Z"
                fill="url(#vf-fab-grad)"
              />
              <defs>
                <linearGradient id="vf-fab-grad" x1="4" y1="8" x2="28" y2="26" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#38bdf8" />
                  <stop offset="1" stopColor="#ffffff" />
                </linearGradient>
              </defs>
            </svg>

            {unread > 0 && (
              <span className="fchat-fab__badge" aria-label={t('chat.newMessages', { n: unread })}>
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </motion.button>
          
          <div className="fchat-fab__tooltip">
            <span className="fchat-fab__tooltip-sparkle">✦</span>
            <span>Trợ lý P088</span>
          </div>
        </motion.div>
      )}

      {/* Open state: Next-Gen Copilot Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.section
            className={`fchat ${isExpanded ? 'fchat--expanded' : ''}`}
            role="dialog"
            aria-modal="false"
            aria-label={t('chat.dialogLabel', { defaultValue: 'Hộp thoại Trợ lý P088' })}
            initial={{ opacity: 0, y: 28, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 28, scale: 0.96 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* Header */}
            <header className="fchat__head">
              <div className="fchat__avatar-wrap">
                <div className="fchat__avatar">
                  <svg viewBox="0 0 24 24" fill="none" className="fchat__avatar-svg">
                    <path
                      d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"
                      fill="#38bdf8"
                    />
                  </svg>
                </div>
                <span className="fchat__status-pulse" />
              </div>

              <div className="fchat__title">
                <div className="fchat__title-row">
                  <strong>{t('chat.title', { defaultValue: 'Trợ lý P088' })}</strong>
                  <span className="fchat__model-tag">GPT-6 Luna</span>
                </div>
                <small className="fchat__subtitle">
                  <span className="fchat__dot" aria-hidden="true" />
                  {t('chat.online', { defaultValue: 'Tư vấn xe VinFast' })}
                </small>
              </div>

              <div className="fchat__controls">
                {/* Conversation History Drawer Button */}
                <button
                  type="button"
                  aria-label="Lịch sử trò chuyện"
                  title="Lịch sử các cuộc trò chuyện"
                  className={`fchat__ctrl-btn ${isHistoryOpen ? 'fchat__ctrl-btn--active' : ''}`}
                  onClick={() => setIsHistoryOpen(!isHistoryOpen)}
                >
                  <svg viewBox="0 0 20 20" fill="none" className="fchat__ctrl-icon">
                    <path
                      d="M10 5V10L13 12M19 10C19 14.9706 14.9706 19 10 19C5.02944 19 1 14.9706 1 10C1 5.02944 5.02944 1 10 1C14.9706 1 19 5.02944 19 10Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>

                {/* Reset / New Chat */}
                <button
                  type="button"
                  aria-label="Cuộc trò chuyện mới"
                  title="Bắt đầu cuộc trò chuyện mới"
                  className="fchat__ctrl-btn"
                  onClick={() => {
                    copilot.startNewConversation();
                    setIsHistoryOpen(false);
                  }}
                >
                  <svg viewBox="0 0 20 20" fill="none" className="fchat__ctrl-icon">
                    <path d="M10 4V16M4 10H16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>

                {/* Reset Profile (Làm mới hồ sơ) */}
                <button
                  type="button"
                  aria-label="Làm mới hồ sơ tư vấn"
                  title="Làm mới hồ sơ & xóa toàn bộ tiêu chí đã lưu (Reset Profile)"
                  className="fchat__ctrl-btn fchat__ctrl-btn--reset"
                  onClick={handleResetProfile}
                >
                  <svg viewBox="0 0 20 20" fill="none" className="fchat__ctrl-icon">
                    <path
                      d="M3.5 10a6.5 6.5 0 1 1 1.9 4.6M3.5 10V6M3.5 10H7.5"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>

                {/* Expand / Collapse Window */}
                <button
                  type="button"
                  aria-label={isExpanded ? 'Thu nhỏ' : 'Mở rộng'}
                  title={isExpanded ? 'Thu nhỏ cửa sổ' : 'Mở rộng cửa sổ'}
                  className="fchat__ctrl-btn"
                  onClick={() => setIsExpanded(!isExpanded)}
                >
                  <svg viewBox="0 0 20 20" fill="none" className="fchat__ctrl-icon">
                    {isExpanded ? (
                      <path
                        d="M7 3V7H3M13 3V7H17M7 17V13H3M13 17V13H17"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ) : (
                      <path
                        d="M3 7V3H7M17 7V3H13M3 13V17H7M17 13V17H13"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                  </svg>
                </button>

                {/* Close */}
                <button
                  type="button"
                  aria-label={t('chat.closeChat', { defaultValue: 'Đóng' })}
                  title="Đóng chat"
                  className="fchat__ctrl-btn"
                  onClick={copilot.close}
                >
                  ✕
                </button>
              </div>
            </header>

            {/* Glowing Accent Border Line */}
            <div className="fchat__aurora-line" aria-hidden="true" />

            {/* Active Profile Telemetry HUD Bar */}
            {hasActiveProfile && (
              <div className="fchat__hud-bar">
                <div className="fchat__hud-left">
                  <span className="fchat__hud-radar" aria-hidden="true">🎯</span>
                  <span className="fchat__hud-label">Hồ sơ đã lưu:</span>
                  <div className="fchat__hud-chips">
                    {profile.budgetMaxVND && (
                      <span className="fchat__hud-chip">
                        💰 {formatPriceVnd(profile.budgetMaxVND)}
                      </span>
                    )}
                    {profile.passengerCount && (
                      <span className="fchat__hud-chip">
                        👥 {profile.passengerCount} chỗ
                      </span>
                    )}
                    {profile.usageModes?.[0] && (
                      <span className="fchat__hud-chip">
                        🚗 {profile.usageModes[0]}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className="fchat__hud-reset-btn"
                  title="Xóa tiêu chí này để tư vấn xe tự do"
                  onClick={handleResetProfile}
                >
                  <span>↺</span> Làm mới
                </button>
              </div>
            )}

            {/* Toast Notification */}
            <AnimatePresence>
              {toast && (
                <motion.div
                  className="fchat__toast"
                  initial={{ opacity: 0, y: -10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                >
                  <span>{toast}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Conversation History Drawer */}
            <AnimatePresence>
              {isHistoryOpen && (
                <motion.div
                  className="fchat__history-drawer"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="fchat__history-head">
                    <span className="fchat__history-title">
                      <span>📜</span> Lịch sử hội thoại ({copilot.conversations.length})
                    </span>
                    <button
                      type="button"
                      className="fchat__history-new-btn"
                      onClick={() => {
                        copilot.startNewConversation();
                        setIsHistoryOpen(false);
                      }}
                    >
                      <span>+</span> Hội thoại mới
                    </button>
                  </div>

                  <div className="fchat__history-list">
                    {copilot.conversations.length === 0 ? (
                      <div className="fchat__history-empty">
                        <span>💬</span>
                        <p>Chưa có cuộc trò chuyện nào được lưu.</p>
                        <small>Các cuộc tư vấn của bạn sẽ tự động xuất hiện ở đây.</small>
                      </div>
                    ) : (
                      copilot.conversations.map((conv) => {
                        const isActive = conv.id === copilot.activeConversationId;
                        const dateStr = new Date(conv.updatedAt || conv.createdAt).toLocaleDateString('vi-VN', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        });
                        return (
                          <div
                            key={conv.id}
                            role="button"
                            tabIndex={0}
                            className={`fchat__history-item ${isActive ? 'fchat__history-item--active' : ''}`}
                            onClick={() => {
                              copilot.loadConversation(conv.id);
                              setIsHistoryOpen(false);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                copilot.loadConversation(conv.id);
                                setIsHistoryOpen(false);
                              }
                            }}
                          >
                            <div className="fchat__history-item-main">
                              <div className="fchat__history-item-top">
                                <span className="fchat__history-item-title">{conv.title}</span>
                                {isActive && <span className="fchat__history-active-tag">Đang mở</span>}
                              </div>
                              <div className="fchat__history-item-meta">
                                <span>{dateStr}</span>
                                <span>•</span>
                                <span>{conv.messages.length} tin nhắn</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              className="fchat__history-del-btn"
                              title="Xoá cuộc trò chuyện"
                              aria-label="Xoá cuộc trò chuyện"
                              onClick={(e) => {
                                e.stopPropagation();
                                copilot.deleteConversation(conv.id);
                              }}
                            >
                              <svg viewBox="0 0 20 20" fill="none" className="fchat__del-icon">
                                <path
                                  d="M4 6H16M8 6V4H12V6M5 6L6 16H14L15 6"
                                  stroke="currentColor"
                                  strokeWidth="1.6"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Body */}
            <div className="fchat__body" ref={bodyRef}>
              {copilot.guestNotice && (
                <div className="fchat__notice-pill">
                  <span>ℹ</span>
                  <span>{copilot.guestNotice}</span>
                </div>
              )}

              {copilot.guestRemaining !== null && !copilot.guestGated && copilot.guestRemaining < 5 && (
                <div className="fchat__remaining-pill">
                  ⚡ Còn {copilot.guestRemaining} lượt tư vấn miễn phí hôm nay
                </div>
              )}

              {/* Empty / Welcome Hero Screen */}
              {messages.length === 0 && (
                <div className="fchat__welcome-hero">
                  <div className="fchat__hero-avatar-ring" aria-hidden="true">
                    <div className="fchat__hero-avatar-inner">
                      <svg viewBox="0 0 24 24" fill="none" className="fchat__hero-avatar-icon">
                        <path
                          d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"
                          fill="currentColor"
                        />
                      </svg>
                    </div>
                  </div>

                  <div className="fchat__hero-badge">
                    <span className="fchat__hero-sparkle">✦</span>
                    <span>Hệ thống tư vấn thông minh</span>
                  </div>

                  <h3 className="fchat__hero-headline">
                    Xin chào! Em là P088
                  </h3>
                  <p className="fchat__hero-subhead">
                    Em sẵn sàng tư vấn chọn xe theo ngân sách, tính chi phí sạc pin & nuôi xe, so sánh thông số và đặt lịch lái thử ngay.
                  </p>

                  <div className="fchat__starters-grid">
                    {STARTER_ACTIONS.map((starter) => (
                      <button
                        key={starter.id}
                        type="button"
                        disabled={isTyping || authStatus === 'loading'}
                        className="fchat__starter-card"
                        onClick={() => {
                          if (starter.to) {
                            copilot.close();
                            navigate(starter.to);
                          } else if (starter.send) {
                            void copilot.send(starter.send);
                          }
                        }}
                      >
                        <div className="fchat__starter-icon">{starter.icon}</div>
                        <div className="fchat__starter-text">
                          <div className="fchat__starter-title">{starter.title}</div>
                          <div className="fchat__starter-desc">{starter.desc}</div>
                        </div>
                        <span className="fchat__starter-arrow">→</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Message List */}
              {messages.map((m) => (
                <ChatMessage
                  key={m.id}
                  role={m.role}
                  content={m.content}
                  messageId={copilot.serverMsgIds[m.id] ?? m.id}
                  sessionId={useAppStore.getState().sessionId || undefined}
                />
              ))}

              {isTyping && <ChatMessage role="assistant" content="" isTyping />}

              {/* Recommended Cars */}
              {copilot.recommendations.length > 0 && !isTyping && (
                <div className="fchat__recs">
                  <div className="fchat__recs-header">
                    <span className="fchat__recs-title">
                      🎯 Mẫu xe phù hợp nhất ({copilot.recommendations.length})
                    </span>
                    <span className="fchat__recs-hint">Nhấn để xem chi tiết</span>
                  </div>
                  <div className="fchat__recs-list">
                    {copilot.recommendations.slice(0, 3).map((rec, idx) => (
                      <RecommendationCard
                        key={rec.variant_id}
                        rec={{
                          vehicle_id: rec.vehicle_id,
                          variant_id: rec.variant_id,
                          price_vnd: rec.price_vnd,
                          seat_count: rec.seat_count,
                          range_km: rec.range_km ?? undefined,
                          match_reasons: rec.match_reasons,
                          trade_offs: rec.trade_offs,
                        }}
                        index={idx}
                        onClick={() => {
                          copilot.close();
                          navigate(`/vehicles/${rec.vehicle_id}?variant=${rec.variant_id}`);
                        }}
                        formatPrice={(v) => formatPriceVnd(v)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Handoff Next Steps */}
              {copilot.handoffActions.length > 0 && (
                <div className="fchat__handoff-box">
                  <span className="fchat__handoff-label">Hành động gợi ý:</span>
                  <div className="fchat__handoff-actions">
                    {copilot.handoffActions.some((a) => a.type === 'handoff_lead') && (
                      <button
                        type="button"
                        className="fchat__handoff-btn fchat__handoff-btn--primary"
                        onClick={() => {
                          const params = new URLSearchParams();
                          const vehicle = contextVehicle();
                          const variant = contextVariant();
                          if (vehicle) params.set('vehicle', vehicle);
                          if (variant) params.set('variant', variant);
                          const qs = params.toString();
                          goAction(`/contact${qs ? `?${qs}` : ''}`);
                        }}
                      >
                        <span>💬</span> Nhờ tư vấn viên liên hệ
                      </button>
                    )}
                    {copilot.handoffActions.some((a) => a.type === 'handoff_test_drive') && (
                      <button
                        type="button"
                        className="fchat__handoff-btn fchat__handoff-btn--accent"
                        onClick={() => {
                          const variant = contextVariant();
                          goAction(`/test-drive${variant ? `?variant=${encodeURIComponent(variant)}` : ''}`);
                        }}
                      >
                        <span>🚗</span> Đặt lịch lái thử
                      </button>
                    )}
                    {copilot.handoffActions
                      .filter((a) => a.type === 'open_tco' || a.type === 'open_compare' || a.type === 'open_vehicle')
                      .map((a, i) => {
                        const payload = (a.payload ?? {}) as Record<string, unknown>;
                        const variant =
                          typeof payload.variant_id === 'string' && payload.variant_id
                            ? payload.variant_id
                            : contextVariant();
                        let to: string | null = null;
                        if (a.type === 'open_tco' && variant) to = `/tco?variant=${encodeURIComponent(variant)}`;
                        if (a.type === 'open_compare') {
                          const ids = useAppStore.getState().uiContext.variantIds ?? [];
                          to = ids.length >= 2 ? `/compare?ids=${ids.slice(0, 3).map(encodeURIComponent).join(',')}` : '/compare';
                        }
                        if (a.type === 'open_vehicle') {
                          const rec = copilot.recommendations.find((r) => r.variant_id === variant);
                          if (rec) to = `/vehicles/${rec.vehicle_id}?variant=${encodeURIComponent(rec.variant_id)}`;
                          else if (variant) to = `/compare?ids=${encodeURIComponent(variant)}`;
                        }
                        if (!to) return null;
                        return (
                          <button
                            key={`${a.type}-${i}`}
                            type="button"
                            className="fchat__handoff-btn"
                            onClick={() => goAction(to as string)}
                          >
                            <span>📊</span> {a.label ?? 'Xem chi tiết'}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Chat Error Handling */}
              {copilot.chatError && (
                <div role="alert" className="fchat__error-card">
                  <div className="fchat__error-msg">{copilot.chatError}</div>
                  <div className="fchat__error-btns">
                    {copilot.sessionExpired && (
                      <button type="button" className="fchat__btn-sm" onClick={copilot.reset}>
                        {t('chat.newChat', { defaultValue: 'Bắt đầu đoạn chat mới' })}
                      </button>
                    )}
                    {(copilot.authExpired || authExpiredState) && (
                      <button
                        type="button"
                        className="fchat__btn-sm"
                        onClick={() => {
                          copilot.close();
                          navigate('/login');
                        }}
                      >
                        Đăng nhập lại
                      </button>
                    )}
                    {copilot.guestGated && (
                      <>
                        <button
                          type="button"
                          className="fchat__btn-sm"
                          onClick={() => {
                            copilot.close();
                            navigate('/login');
                          }}
                        >
                          {t('common.login', { defaultValue: 'Đăng nhập' })}
                        </button>
                        <button
                          type="button"
                          className="fchat__btn-sm"
                          onClick={() => {
                            copilot.close();
                            navigate('/register');
                          }}
                        >
                          {t('common.register', { defaultValue: 'Đăng ký' })}
                        </button>
                      </>
                    )}
                    <button type="button" className="fchat__btn-sm fchat__btn-sm--ghost" onClick={() => copilot.setChatError(null)}>
                      Đóng thông báo
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Quick Suggestions Chips above Composer (if conversation is active) */}
            {messages.length > 0 && !isTyping && (
              <div className="fchat__quick-suggestions">
                {FOLLOW_UP_SUGGESTIONS.map((sug, i) => (
                  <button
                    key={i}
                    type="button"
                    className="fchat__sug-chip"
                    onClick={() => void copilot.send(sug)}
                    disabled={isTyping || authStatus === 'loading'}
                  >
                    {sug}
                  </button>
                ))}
              </div>
            )}

            {/* Composer Footer */}
            <footer className="fchat__compose">
              <ChatInput
                value={copilot.inputText}
                onChange={copilot.setInputText}
                onSend={() => void copilot.send()}
                disabled={isTyping || authStatus === 'loading' || copilot.guestGated}
              />
              <div className="fchat__compose-foot">
                <span className="fchat__tech-label">
                  ⚡ Trợ lý tư vấn xe điện · Hệ thống P088 (GPT-6 Luna)
                </span>
              </div>
            </footer>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}

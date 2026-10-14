/**
 * Floating Vera concierge dialog. Shares one conversation with the full-page
 * chat (/chat) through CopilotProvider; hidden while that page is open.
 */
import { usageLabel } from '../../lib/catalogLabels';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import { formatPriceVnd } from '../../lib/format';
import { useCopilotContext } from './CopilotProvider';
import { ChatComposer, ChatThreadBody } from './ChatThread';
import { CONCIERGE_NAME, ConciergeMark } from './ConciergeMark';
import { useAuthStore } from '../../store/authStore';
import './FloatingChat.css';

export function FloatingChat() {
  const { t } = useTranslation();
  const copilot = useCopilotContext();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const user = useAuthStore((s) => s.user);

  const profile = copilot.customerProfile;
  const userPhone = user?.phone || profile.phone;
  const hasActiveProfile = Boolean(
    profile.budgetMaxVND ||
    profile.passengerCount ||
    (profile.usageModes && profile.usageModes.length > 0) ||
    (profile.priorities && profile.priorities.length > 0) ||
    userPhone
  );

  const handleResetProfile = async () => {
    await copilot.resetCustomerProfile();
    setToast('Đã làm mới hồ sơ cá nhân và xóa các ràng buộc cũ!');
    setTimeout(() => setToast(null), 3500);
  };

  const { isOpen, close, unread } = copilot;

  useEffect(() => {
    if (!isOpen) setIsHistoryOpen(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, close]);

  // The full-page chat owns the conversation view on /chat.
  if (pathname === '/chat') return null;

  return (
    <>
      {/* Closed state: porcelain launcher with Vera's mark */}
      {!isOpen && (
        <motion.div
          className="fchat-fab-wrap"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        >
          <motion.button
            type="button"
            className="fchat-fab"
            onClick={copilot.open}
            aria-label={t('chat.open', { defaultValue: `Mở trợ lý ${CONCIERGE_NAME}` })}
            title={`${CONCIERGE_NAME} · Concierge AI VinFast`}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
          >
            <ConciergeMark size={38} className="fchat-fab__mark" />
            <span className="fchat-fab__label">
              <small>Concierge AI</small>
              <strong>Hỏi {CONCIERGE_NAME}</strong>
            </span>

            {unread > 0 && (
              <span className="fchat-fab__badge" aria-label={t('chat.newMessages', { n: unread })}>
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </motion.button>
        </motion.div>
      )}

      {/* Open state: Next-Gen Copilot Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.section
            className="fchat"
            role="dialog"
            aria-modal="false"
            aria-label={t('chat.dialogLabel', { defaultValue: `Trợ lý tư vấn ${CONCIERGE_NAME}` })}
            initial={{ opacity: 0, y: 28, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 28, scale: 0.96 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* Header */}
            <header className="fchat__head">
              <div className="fchat__avatar-wrap">
                <ConciergeMark size={40} />
                <span className="fchat__status-pulse" />
              </div>

              <div className="fchat__title">
                <div className="fchat__title-row">
                  <strong>{t('chat.title', { defaultValue: CONCIERGE_NAME })}</strong>
                </div>
                <small className="fchat__subtitle">
                  {t('chat.online', { defaultValue: 'Concierge AI · VinFast' })}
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

                {/* Full-page chat */}
                <button
                  type="button"
                  aria-label="Mở trang chat toàn màn hình"
                  title="Mở trang chat toàn màn hình"
                  className="fchat__ctrl-btn"
                  onClick={() => {
                    close();
                    navigate('/chat');
                  }}
                >
                  <svg viewBox="0 0 20 20" fill="none" className="fchat__ctrl-icon">
                    <path d="M11 3h6v6M17 3l-7 7M9 4H4v12h12v-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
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
                  <svg viewBox="0 0 20 20" fill="none" className="fchat__ctrl-icon">
                    <path d="M5 5L15 15M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            </header>

            {/* Glowing Accent Border Line */}
            <div className="fchat__aurora-line" aria-hidden="true" />

            {/* Active Profile Telemetry HUD Bar */}
            {hasActiveProfile && (
              <div className="fchat__hud-bar">
                <div className="fchat__hud-left">
                  <span className="fchat__hud-label">Hồ sơ tư vấn:</span>
                  <div className="fchat__hud-chips">
                    {userPhone && (
                      <span className="fchat__hud-chip" title="Số điện thoại đã lưu trong Hồ sơ tư vấn">
                        📞 {userPhone}
                      </span>
                    )}
                    {profile.budgetMaxVND && (
                      <span className="fchat__hud-chip">
                        {formatPriceVnd(profile.budgetMaxVND)}
                      </span>
                    )}
                    {profile.passengerCount && (
                      <span className="fchat__hud-chip">
                        {profile.passengerCount} chỗ
                      </span>
                    )}
                    {profile.usageModes?.[0] && (
                      <span className="fchat__hud-chip">
                        {usageLabel(profile.usageModes[0])}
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
                  Làm mới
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
                      Lịch sử hội thoại ({copilot.conversations.length})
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

            <ChatThreadBody onLeave={close} />
            <ChatComposer onLeave={close} />
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}

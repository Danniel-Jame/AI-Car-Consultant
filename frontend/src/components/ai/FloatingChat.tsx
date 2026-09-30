/**
 * Floating Messenger-like AI chat: bottom-right bot button → compact box.
 * Same backend conversation as before (session persisted, profile synced).
 */
import { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuthStore } from '../../store/authStore';
import { useAppStore } from '../../store/useAppStore';
import { Button } from '../ui/Button';
import { ChatMessage } from '../features/ChatMessage';
import { ChatInput } from '../features/ChatInput';
import { RecommendationCard } from '../features/RecommendationCard';
import { formatPriceVnd } from '../../lib/format';
import { useCopilot } from './useCopilot';
import './FloatingChat.css';

const QUICK_ACTIONS = [
  { id: 'fit', label: 'Xe nào phù hợp với tôi?', send: 'Xe nào phù hợp với nhu cầu của tôi?' },
  { id: 'cmp', label: 'So sánh VF 6 và VF 7', send: 'So sánh VF 6 và VF 7' },
  { id: 'tco', label: 'Tính chi phí sở hữu', to: '/tco' },
  { id: 'drive', label: 'Đặt lịch lái thử', send: 'Tôi muốn đặt lịch lái thử' },
];

export function FloatingChat() {
  const copilot = useCopilot();
  const token = useAuthStore((s) => s.token);
  const navigate = useNavigate();
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { isOpen, close, messages, isTyping, unread } = copilot;

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, isTyping, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    // Desktop only: focus composer on open (guideline: autofocus sparingly).
    if (window.matchMedia('(min-width: 641px)').matches) {
      const t = setTimeout(() => inputRef.current?.focus(), 250);
      return () => {
        document.removeEventListener('keydown', onKey);
        clearTimeout(t);
      };
    }
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, close]);

  return (
    <>
      {/* Closed state: floating V button */}
      {!isOpen && (
        <motion.button
          type="button"
          className="fchat-fab"
          onClick={copilot.open}
          aria-label="Mở trợ lý V Showroom"
          title="Trợ lý V Showroom"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.94 }}
        >
          <span aria-hidden="true" className="fchat-fab__mark">V</span>
          {unread > 0 && (
            <span className="fchat-fab__badge" aria-label={`${unread} tin nhắn mới`}>
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </motion.button>
      )}

      {/* Open state: compact chat box */}
      <AnimatePresence>
        {isOpen && (
          <motion.section
            className="fchat"
            role="dialog"
            aria-modal="false"
            aria-label="Trợ lý tư vấn VinFast"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <header className="fchat__head">
              <span className="fchat__avatar" aria-hidden="true">V</span>
              <div className="fchat__title">
                <strong>Trợ lý V Showroom</strong>
                <small>
                  <span className="fchat__dot" aria-hidden="true" />
                  AI tư vấn xe VinFast
                </small>
              </div>
              <div className="fchat__controls">
                <button type="button" aria-label="Thu gọn" onClick={copilot.close}>–</button>
                <button type="button" aria-label="Đóng chat" onClick={copilot.close}>×</button>
              </div>
            </header>

            {!token ? (
              <div className="fchat__gate">
                <strong>Đăng nhập để trò chuyện</strong>
                <p>Phiên tư vấn được lưu theo tài khoản của bạn.</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Link to="/login" onClick={copilot.close}>
                    <Button variant="primary" size="sm">Đăng nhập</Button>
                  </Link>
                  <Link to="/register" onClick={copilot.close}>
                    <Button variant="secondary" size="sm">Đăng ký</Button>
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <div className="fchat__body" ref={bodyRef}>
                  {messages.length === 0 && (
                    <div className="fchat__welcome">
                      <p>Xin chào! Tôi giúp bạn chọn xe theo nhu cầu thực tế.</p>
                      <div className="fchat__quick" role="group" aria-label="Câu hỏi gợi ý">
                        {QUICK_ACTIONS.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            className="fchat__chip"
                            onClick={() => {
                              if (a.to) {
                                copilot.close();
                                navigate(a.to);
                              } else if (a.send) {
                                void copilot.send(a.send);
                              }
                            }}
                          >
                            {a.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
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
                  {copilot.recommendations.length > 0 && !isTyping && (
                    <div className="fchat__recs">
                      <p className="fchat__recs-head">
                        Gợi ý cho bạn · {copilot.recommendations.length} xe
                      </p>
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
                            navigate(`/vehicles/${rec.vehicle_id}`);
                          }}
                          formatPrice={(v) => formatPriceVnd(v)}
                        />
                      ))}
                    </div>
                  )}
                  {copilot.chatError && (
                    <p role="alert" className="fchat__error">
                      {copilot.chatError}{' '}
                      <button type="button" onClick={() => copilot.setChatError(null)}>Đóng</button>
                    </p>
                  )}
                </div>
                <footer className="fchat__compose">
                  <ChatInput
                    value={copilot.inputText}
                    onChange={copilot.setInputText}
                    onSend={() => void copilot.send()}
                  />
                  <button type="button" className="fchat__reset" onClick={copilot.reset}>
                    Cuộc trò chuyện mới
                  </button>
                </footer>
              </>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}

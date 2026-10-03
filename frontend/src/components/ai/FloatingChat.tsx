/**
 * Floating Messenger-like AI chat: bottom-right bot button → compact box.
 * Same backend conversation as before (session persisted, profile synced).
 */
import { useEffect, useRef } from 'react';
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

interface QuickAction {
  id: string;
  labelKey: string;
  sendKey?: string;
  to?: string;
}

const QUICK_ACTION_DEFS: QuickAction[] = [
  { id: 'fit', labelKey: 'chat.fit', sendKey: 'chat.fitSend' },
  { id: 'cmp', labelKey: 'chat.cmp', sendKey: 'chat.cmpSend' },
  { id: 'tco', labelKey: 'chat.tco', to: '/tco' },
  { id: 'drive', labelKey: 'chat.book', sendKey: 'chat.bookSend' },
];

export function FloatingChat() {
  const { t } = useTranslation();
  const QUICK_ACTIONS = QUICK_ACTION_DEFS.map((a) => ({
    ...a,
    label: t(a.labelKey),
    send: a.sendKey ? t(a.sendKey) : undefined,
  }));
  const copilot = useCopilot();
  const authStatus = useAuthStore((s) => s.status);
  const navigate = useNavigate();
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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
          aria-label={t('chat.open')}
          title={t('chat.title')}
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.94 }}
        >
          <span aria-hidden="true" className="fchat-fab__mark">V</span>
          {unread > 0 && (
            <span className="fchat-fab__badge" aria-label={t('chat.newMessages', { n: unread })}>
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
            aria-label={t('chat.dialogLabel')}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <header className="fchat__head">
              <span className="fchat__avatar" aria-hidden="true">V</span>
              <div className="fchat__title">
                <strong>{t('chat.title')}</strong>
                <small>
                  <span className="fchat__dot" aria-hidden="true" />
                  {t('chat.online')}
                </small>
              </div>
              <div className="fchat__controls">
                <button type="button" aria-label={t('chat.minimize')} onClick={copilot.close}>–</button>
                <button type="button" aria-label={t('chat.closeChat')} onClick={copilot.close}>×</button>
              </div>
            </header>

              <>
                <div className="fchat__body" ref={bodyRef}>
                  {copilot.guestNotice && (
                    <p className="fchat__guest-notice" style={{ color: 'var(--text-muted)', fontSize: 13, margin: '0 0 8px' }}>
                      {copilot.guestNotice}
                    </p>
                  )}
                  {copilot.guestRemaining !== null && !copilot.guestGated && copilot.guestRemaining < 5 && (
                    <p style={{ color: '#64748b', fontSize: 13, margin: '0 0 8px' }} aria-live="polite">
                      {t('chat.remaining', { n: copilot.guestRemaining, defaultValue: '{{n}} lượt còn lại' })}
                    </p>
                  )}
                  {messages.length === 0 && (
                    <div className="fchat__welcome">
                      <p>{t('chat.welcome')}</p>
                      <div className="fchat__quick" role="group" aria-label={t('chat.suggestions')}>
                        {QUICK_ACTIONS.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            disabled={isTyping || authStatus === 'loading'}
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
                        {t('chat.recsForYou', { n: copilot.recommendations.length })}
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
                            navigate(`/vehicles/${rec.vehicle_id}?variant=${rec.variant_id}`);
                          }}
                          formatPrice={(v) => formatPriceVnd(v)}
                        />
                      ))}
                    </div>
                  )}
                  {copilot.handoffActions.length > 0 && (
                    <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                      {copilot.handoffActions.some((a) => a.type === 'handoff_lead') && (
                        <button
                          type="button"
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
                          {t('chat.askConsultant', { defaultValue: 'Nhờ tư vấn viên' })}
                        </button>
                      )}
                      {copilot.handoffActions.some((a) => a.type === 'handoff_test_drive') && (
                        <button
                          type="button"
                          onClick={() => {
                            const variant = contextVariant();
                            goAction(`/test-drive${variant ? `?variant=${encodeURIComponent(variant)}` : ''}`);
                          }}
                        >
                          {t('chat.bookDrive', { defaultValue: 'Đặt lịch lái thử' })}
                        </button>
                      )}
                      {copilot.handoffActions
                        .filter((a) => a.type === 'open_tco' || a.type === 'open_compare' || a.type === 'open_vehicle')
                        .map((a, i) => {
                          const payload = (a.payload ?? {}) as Record<string, unknown>;
                          const variant = typeof payload.variant_id === 'string' && payload.variant_id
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
                            <button key={`${a.type}-${i}`} type="button" onClick={() => goAction(to as string)}>
                              {a.label ?? a.type}
                            </button>
                          );
                        })}
                    </div>
                  )}
                  {copilot.chatError && (
                    <div role="alert" className="fchat__error">
                      <p style={{ margin: 0 }}>{copilot.chatError}</p>
                      <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                        {copilot.sessionExpired && (
                          <button type="button" onClick={copilot.reset}>
                            {t('chat.newChat')}
                          </button>
                        )}
                        {(copilot.authExpired || authExpiredState) && (
                          <button
                            type="button"
                            onClick={() => {
                              copilot.close();
                              navigate('/login');
                            }}
                          >
                            {t('chat.relogin', { defaultValue: 'Đăng nhập lại' })}
                          </button>
                        )}
                        {copilot.guestGated && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                copilot.close();
                                navigate('/login');
                              }}
                            >
                              {t('common.login')}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                copilot.close();
                                navigate('/register');
                              }}
                            >
                              {t('common.register')}
                            </button>
                            <button type="button" onClick={() => copilot.setChatError(null)}>
                              {t('chat.keepBrowsing', { defaultValue: 'Vẫn xem xe' })}
                            </button>
                          </>
                        )}
                        <button type="button" onClick={() => copilot.setChatError(null)}>{t('common.close')}</button>
                      </div>
                    </div>
                  )}
                </div>
                <footer className="fchat__compose">
                  <ChatInput
                    value={copilot.inputText}
                    onChange={copilot.setInputText}
                    onSend={() => void copilot.send()}
                    disabled={isTyping || authStatus === 'loading' || copilot.guestGated}
                  />
                  <button type="button" className="fchat__reset" onClick={copilot.reset}>
                    {t('chat.newChat')}
                  </button>
                </footer>
              </>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}

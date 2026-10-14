/**
 * Conversation body shared by the floating dialog and the full-page chat:
 * welcome starters, messages, recommended cars, handoff actions, errors,
 * follow-up chips and the composer.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useAsync } from 'react-use';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../store/authStore';
import { useAppStore } from '../../store/useAppStore';
import { ChatMessage } from '../features/ChatMessage';
import { ChatInput } from '../features/ChatInput';
import { RecommendationCard } from '../features/RecommendationCard';
import { formatPriceVnd, toUILang } from '../../lib/format';
import { listVehicles } from '../../api/catalogApi';
import { useCopilotContext } from './CopilotProvider';
import { CONCIERGE_NAME, ConciergeMark } from './ConciergeMark';

interface StarterAction {
  id: string;
  icon: string;
  title: string;
  desc: string;
  send?: string;
  to?: string;
}

export const STARTER_ACTIONS: StarterAction[] = [
  { id: 'budget', icon: '⚡', title: 'Tư vấn theo ngân sách', desc: 'Tôi có ngân sách 500 triệu, cần tư vấn xe 5 chỗ đi làm hàng ngày', send: 'Tôi có ngân sách 500 triệu, cần tư vấn xe 5 chỗ đi làm hàng ngày' },
  { id: 'tco', icon: '🔋', title: 'Chi phí sở hữu & nuôi xe', desc: 'VF 5 Plus và Herio Green thì chi phí sở hữu và sạc điện như nào?', send: 'VF 5 Plus và Herio Green thì chi phí sở hữu và sạc điện như nào?' },
  { id: 'compare', icon: '⚖️', title: 'So sánh chi tiết thông số', desc: 'So sánh sự khác biệt giữa VF 6 và VF 7 về tầm hoạt động và tiện nghi', send: 'So sánh sự khác biệt giữa VF 6 và VF 7 về tầm hoạt động và tiện nghi' },
  { id: 'testdrive', icon: '🚗', title: 'Đăng ký lái thử Showroom', desc: 'Tôi muốn đăng ký lái thử mẫu xe VinFast tại Showroom gần nhất', send: 'Tôi muốn đăng ký lái thử mẫu xe VinFast tại Showroom gần nhất' },
  { id: 'reset', icon: '🧹', title: 'Làm mới hồ sơ & nhu cầu', desc: 'Xóa ngân sách và tiêu chí cũ để AI tư vấn lại từ đầu hoàn toàn mới', send: 'reset hồ sơ' },
];

/** Hairline glyphs for the starter cards, keyed by starter id (monochrome, brand-neutral). */
const STARTER_GLYPHS: Record<string, string> = {
  budget: 'M3 7h14v9H3zM3 7l2-3h10l2 3M13 11.5h2',
  tco: 'M8 2h4v2h2v14H6V4h2zM10.5 7l-2 4h3l-2 4',
  compare: 'M10 3v14M4 7h12M4 7l-2 5h4zM16 7l-2 5h4z',
  testdrive: 'M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M10 10m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M3.5 9h4.5M12 9h4.5M10 12v5',
  reset: 'M3.5 10a6.5 6.5 0 1 1 1.9 4.6M3.5 10V6M3.5 10H7.5',
};

export const FOLLOW_UP_SUGGESTIONS = [
  'Làm mới hồ sơ chọn xe khác',
  'Chi phí nuôi xe mẫu này thế nào?',
  'So sánh với mẫu xe cùng phân khúc',
  'Chính sách thuê pin vs mua pin',
  'Đăng ký lái thử tại showroom',
];

/** Scrollable thread; `bodyClassName` lets each view size and style it. */
export function ChatThreadBody({ bodyClassName = 'fchat__body', onLeave }: { bodyClassName?: string; onLeave?: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = toUILang(i18n.language);
  const copilot = useCopilotContext();
  const navigate = useNavigate();
  const authStatus = useAuthStore((s) => s.status);
  const authExpiredState = authStatus === 'expired';
  const bodyRef = useRef<HTMLDivElement>(null);
  const { messages, isTyping, isOpen } = copilot;
  const hasRecs = copilot.recommendations.length > 0;

  // Recommendations carry ids only; the catalog supplies the model and exact variant names.
  const catalog = useAsync(
    async () => (hasRecs ? listVehicles({ page_size: 100, include_inactive: true }).catch(() => null) : null),
    [hasRecs],
  );
  const names = useMemo(() => {
    const map = new Map<string, { vehicle: string; variant: string }>();
    for (const v of catalog.value?.items ?? []) {
      for (const x of v.variants) map.set(x.id, { vehicle: v.name, variant: x.name });
    }
    return map;
  }, [catalog.value]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, isTyping, isOpen]);

  function goAction(path: string) {
    onLeave?.();
    copilot.clearHandoffActions();
    navigate(path);
  }
  const contextVehicle = () => copilot.recommendations[0]?.vehicle_id ?? useAppStore.getState().uiContext.vehicleId ?? undefined;
  const contextVariant = () => copilot.recommendations[0]?.variant_id ?? useAppStore.getState().uiContext.variantId ?? undefined;

  return (
    <div className={bodyClassName} ref={bodyRef}>
      {messages.length === 0 && (
        <div className="fchat__welcome-hero">
          <div className="fchat__hero-avatar-ring" aria-hidden="true">
            <ConciergeMark size={68} />
          </div>
          <div className="fchat__hero-badge">
            <span>Concierge AI · VinFast V-Showroom</span>
          </div>
          <h3 className="fchat__hero-headline">Xin chào! Em là {CONCIERGE_NAME}</h3>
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
                  if (starter.to) goAction(starter.to);
                  else if (starter.send) void copilot.send(starter.send);
                }}
              >
                <div className="fchat__starter-icon" aria-hidden="true">
                  {STARTER_GLYPHS[starter.id] ? (
                    <svg viewBox="0 0 20 20" fill="none">
                      <path d={STARTER_GLYPHS[starter.id]} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : starter.icon}
                </div>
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
          <div className="fchat__recs-header">
            <span className="fchat__recs-title">Mẫu xe phù hợp nhất ({copilot.recommendations.length})</span>
            <span className="fchat__recs-hint">Nhấn để xem chi tiết</span>
          </div>
          <div className="fchat__recs-list">
            {copilot.recommendations.slice(0, 3).map((rec, idx) => (
              <RecommendationCard
                key={rec.variant_id}
                rec={{
                  vehicle_id: rec.vehicle_id,
                  variant_id: rec.variant_id,
                  vehicleName: names.get(rec.variant_id)?.vehicle,
                  variantName: names.get(rec.variant_id)?.variant,
                  price_vnd: rec.price_vnd,
                  seat_count: rec.seat_count,
                  range_km: rec.range_km ?? undefined,
                  match_reasons: rec.match_reasons,
                  trade_offs: rec.trade_offs,
                }}
                index={idx}
                onClick={() => goAction(`/vehicles/${rec.vehicle_id}?variant=${rec.variant_id}`)}
                formatPrice={(v) => formatPriceVnd(v, lang)}
              />
            ))}
          </div>
        </div>
      )}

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
                goAction(`/contact?${qs ? `${qs}&` : ''}from=chat`);
              }}
            >
              Nhờ tư vấn viên liên hệ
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
              {t('chat.book')}
              </button>
            )}
            {copilot.handoffActions.some((a) => a.type === 'open_my_leads') && (
              <button
                type="button"
                className="fchat__handoff-btn"
                onClick={() => goAction('/my-leads')}
              >
                Xem hồ sơ tư vấn →
              </button>
            )}
            {copilot.handoffActions
              .filter((a) => a.type === 'open_tco' || a.type === 'open_compare' || a.type === 'open_vehicle')
              .map((a, i) => {
                const payload = (a.payload ?? {}) as Record<string, unknown>;
                const variant = typeof payload.variant_id === 'string' && payload.variant_id ? payload.variant_id : contextVariant();
                let to: string | null = null;
                if (a.type === 'open_tco' && variant) {
                  const qYears = payload.years ? `&years=${encodeURIComponent(String(payload.years))}` : '';
                  const qMonthly = payload.monthly_km ? `&monthly_km=${encodeURIComponent(String(payload.monthly_km))}` : '';
                  to = `/tco?variant=${encodeURIComponent(variant)}&tab=ownership${qYears}${qMonthly}`;
                }
                if (a.type === 'open_compare') {
                  const ids = useAppStore.getState().uiContext.variantIds ?? [];
                  to = ids.length >= 2 ? `/compare?ids=${ids.slice(0, 3).map(encodeURIComponent).join(',')}` : '/compare';
                }
                if (a.type === 'open_vehicle') {
                  if (typeof payload.vehicle_id === 'string' && payload.vehicle_id) {
                    to = variant
                      ? `/vehicles/${payload.vehicle_id}?variant=${encodeURIComponent(variant)}`
                      : `/vehicles/${payload.vehicle_id}`;
                  } else {
                    const rec = copilot.recommendations.find((r) => r.variant_id === variant);
                    if (rec) to = `/vehicles/${rec.vehicle_id}?variant=${encodeURIComponent(rec.variant_id)}`;
                    else if (variant) to = `/vehicles/${variant.split('_')[0]}?variant=${encodeURIComponent(variant)}`;
                  }
                }
                if (!to) return null;
                return (
                  <button key={`${a.type}-${i}`} type="button" className="fchat__handoff-btn" onClick={() => goAction(to as string)}>
                    {a.label ?? t('recs.detail')}
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {copilot.chatError && (
        <div role="alert" className="fchat__error-card">
          <div className="fchat__error-msg">{copilot.chatError}</div>
          <div className="fchat__error-btns">
            {copilot.sessionExpired && (
              <button type="button" className="fchat__btn-sm" onClick={copilot.reset}>
                {t('chat.newChat')}
              </button>
            )}
            {(copilot.authExpired || authExpiredState) && (
              <button type="button" className="fchat__btn-sm" onClick={() => goAction('/login')}>Đăng nhập lại</button>
            )}
            <button type="button" className="fchat__btn-sm fchat__btn-sm--ghost" onClick={() => copilot.setChatError(null)}>Đóng thông báo</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Follow-up chips and the composer; once a guest's free questions are used, a sign-in bar instead. */
export function ChatComposer({ onLeave }: { onLeave?: () => void }) {
  const { t } = useTranslation();
  const copilot = useCopilotContext();
  const navigate = useNavigate();
  const authStatus = useAuthStore((s) => s.status);
  const { messages, isTyping } = copilot;

  if (copilot.guestGated) {
    const go = (path: string) => {
      onLeave?.();
      navigate(path);
    };
    return (
      <footer className="fchat__compose fchat__gate" role="status">
        <p className="fchat__gate-text">{t('chat.loginToContinue')}</p>
        <div className="fchat__gate-actions">
          <button type="button" className="fchat__gate-btn fchat__gate-btn--primary" onClick={() => go('/login')}>
            {t('common.login')}
          </button>
          <button type="button" className="fchat__gate-btn" onClick={() => go('/register')}>
            {t('common.register')}
          </button>
        </div>
      </footer>
    );
  }

  return (
    <>
      {messages.length > 0 && !isTyping && (
        <div className="fchat__quick-suggestions">
          {FOLLOW_UP_SUGGESTIONS.map((sug, i) => (
            <button key={i} type="button" className="fchat__sug-chip" onClick={() => void copilot.send(sug)} disabled={isTyping || authStatus === 'loading'}>
              {sug}
            </button>
          ))}
        </div>
      )}
      <footer className="fchat__compose">
        <ChatInput
          value={copilot.inputText}
          onChange={copilot.setInputText}
          onSend={() => void copilot.send()}
          disabled={isTyping || authStatus === 'loading'}
        />
      </footer>
    </>
  );
}

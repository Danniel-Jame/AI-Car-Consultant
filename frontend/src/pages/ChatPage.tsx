/**
 * Full-page Vera concierge: the same conversation as the floating dialog,
 * with room to read. A VinFast VF 9 at dusk fills the page (slow drift); the
 * sidebar is smoked glass titled "Vera AI" (the header already carries the
 * brand mark), the conversation a bright reading panel with Vera on the left
 * and the customer on the right.
 */
import { usageLabelT } from '../lib/catalogLabels';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useCopilotContext } from '../components/ai/CopilotProvider';
import { ChatComposer, ChatThreadBody } from '../components/ai/ChatThread';
import { CONCIERGE_NAME, ConciergeMark } from '../components/ai/ConciergeMark';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/authStore';
import '../components/ai/FloatingChat.css';
import './ChatPage.css';

export function ChatPage() {
  const { t } = useTranslation();
  const copilot = useCopilotContext();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const updateUiContext = useAppStore((s) => s.updateUiContext);
  const profile = copilot.customerProfile;

  useEffect(() => {
    updateUiContext({ page: 'chat', vehicleId: null, variantId: null, variantIds: [], search: '' });
    // The page is the conversation view: the floating dialog stays closed.
    copilot.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chips = [
    profile.budgetMaxVND ? t('profile.budgetUpTo', { v: Math.round(profile.budgetMaxVND / 1_000_000) }) : null,
    profile.passengerCount ? t('catalog.seatsExact', { v: profile.passengerCount }) : null,
    profile.usageModes?.[0] ? usageLabelT(profile.usageModes[0], t) : null,
  ].filter(Boolean) as string[];

  return (
    <div className="chatpage">
      <div className="chatpage__backdrop" aria-hidden="true">
        <img src="/images/chat/chat-backdrop-vf9-dusk.webp" alt="" decoding="async" />
      </div>
      <aside className="chatpage__side" aria-label="Lịch sử và hồ sơ tư vấn">
        <div className="chatpage__side-hero">
          <img src="/images/chat/chat-backdrop-vf9-dusk.webp" alt="" aria-hidden="true" decoding="async" />
          <h1 className="chatpage__brand">{CONCIERGE_NAME} <span>AI</span></h1>
        </div>
        <div className="chatpage__side-head">
          <span className="chatpage__eyebrow">Concierge · VinFast V-Showroom</span>
          <p>{user?.full_name && user.role === 'customer' ? `Chào ${user.full_name.split(' ').slice(-1)[0]}, hãy hỏi` : 'Hỏi'} bất cứ điều gì về xe VinFast: giá, tầm hoạt động, chi phí sạc hay lịch lái thử.</p>
        </div>

        <button type="button" className="chatpage__new" onClick={() => copilot.startNewConversation()}>
          <span aria-hidden="true">＋</span> {t('chat.newChat')}
        </button>

        <div className="chatpage__history">
          <span className="chatpage__label">Gần đây</span>
          {copilot.conversations.length === 0 ? (
            <p className="chatpage__muted">Các cuộc trò chuyện sẽ được lưu ở đây.</p>
          ) : (
            <ul>
              {copilot.conversations.map((conv) => (
                <li key={conv.id}>
                  <button
                    type="button"
                    className={conv.id === copilot.activeConversationId ? 'is-active' : undefined}
                    onClick={() => copilot.loadConversation(conv.id)}
                  >
                    <strong>{conv.title}</strong>
                    <small>{new Date(conv.updatedAt || conv.createdAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })} · {conv.messages.length} tin nhắn</small>
                  </button>
                  <button type="button" className="chatpage__del" aria-label="Xoá cuộc trò chuyện" onClick={() => copilot.deleteConversation(conv.id)}>×</button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="chatpage__profile">
          <div className="chatpage__profile-head">
            <span className="chatpage__label">Hồ sơ tư vấn</span>
            <button type="button" className="chatpage__link" onClick={() => navigate('/my-leads')}>
              {t('home.seeDetail')}
            </button>
          </div>

          <div className="chatpage__contact-block">
            <div className="chatpage__contact-item">
              <span>{t('lead.name')}:</span>
              <strong>{user?.full_name || profile.fullName || 'Chưa có'}</strong>
            </div>
            <div className="chatpage__contact-item">
              <span>Điện thoại:</span>
              <strong className={user?.phone || profile.phone ? 'is-phone-set' : ''}>
                {user?.phone || profile.phone || 'Chưa có'}
              </strong>
            </div>
          </div>

          {chips.length > 0 && (
            <div className="chatpage__chips-wrap">
              <span className="chatpage__sublabel">Nhu cầu đã lưu:</span>
              <div className="chatpage__chips">{chips.map((c) => <span key={c}>{c}</span>)}</div>
            </div>
          )}

          <button type="button" className="chatpage__link chatpage__link--reset" onClick={() => void copilot.resetCustomerProfile()}>
            Làm mới nhu cầu
          </button>
        </div>

      </aside>

      <section className="chatpage__main" aria-label={`Cuộc trò chuyện với ${CONCIERGE_NAME}`}>
        <header className="chatpage__bar">
          <div className="chatpage__status">
            <span className="chatpage__status-mark">
              <ConciergeMark size={36} />
              <span className="fchat__status-pulse" aria-hidden="true" />
            </span>
            <span className="chatpage__status-text">
              <strong>{CONCIERGE_NAME}</strong>
              <small>Đang trực tuyến</small>
            </span>
          </div>
          <button
            type="button"
            className="chatpage__mini"
            aria-label="Thu nhỏ thành hộp chat"
            title="Thu nhỏ thành hộp chat"
            onClick={() => {
              // Back to the page the visitor came from (or home), with the dialog open.
              if (window.history.state?.idx > 0) navigate(-1);
              else navigate('/');
              window.setTimeout(() => copilot.open(), 60);
            }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" />
            </svg>
          </button>
        </header>
        <ChatThreadBody bodyClassName="fchat__body chatpage__thread" />
        <div className="chatpage__composer">
          <ChatComposer />
        </div>
      </section>
    </div>
  );
}

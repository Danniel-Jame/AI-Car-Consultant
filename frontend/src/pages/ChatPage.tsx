/**
 * Full-page Vera concierge: the same conversation as the floating dialog,
 * with room to read. Porcelain canvas like the rest of the showroom; the only
 * photograph is the showroom card in the sidebar, where its text sits on a
 * dark gradient rather than directly on the image.
 */
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCopilotContext } from '../components/ai/CopilotProvider';
import { ChatComposer, ChatThreadBody } from '../components/ai/ChatThread';
import { CONCIERGE_NAME, ConciergeMark } from '../components/ai/ConciergeMark';
import { formatPriceVnd } from '../lib/format';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/authStore';
import '../components/ai/FloatingChat.css';
import './ChatPage.css';

const QUICK_LINKS = [
  { to: '/catalog', label: 'Khám phá mẫu xe' },
  { to: '/compare', label: 'So sánh xe' },
  { to: '/tco', label: 'Dự toán chi phí' },
  { to: '/test-drive', label: 'Đặt lịch lái thử' },
];

export function ChatPage() {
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
    profile.budgetMaxVND ? `Ngân sách ${formatPriceVnd(profile.budgetMaxVND)}` : null,
    profile.passengerCount ? `${profile.passengerCount} chỗ` : null,
    profile.usageModes?.[0] ? profile.usageModes[0] : null,
  ].filter(Boolean) as string[];

  return (
    <div className="chatpage">
      <aside className="chatpage__side" aria-label="Lịch sử và hồ sơ tư vấn">
        <div className="chatpage__side-head">
          <img className="chatpage__photo" src="/cinematic/vinfast-showroom-trio.webp" alt="" aria-hidden="true" />
          <div className="chatpage__photo-veil" aria-hidden="true" />
          <span className="chatpage__eyebrow">{CONCIERGE_NAME} · Concierge AI</span>
          <h1>Tư vấn xe điện<br />cùng AI</h1>
          <p>{user?.full_name && user.role === 'customer' ? `Chào ${user.full_name.split(' ').slice(-1)[0]}, hãy hỏi` : 'Hỏi'} bất cứ điều gì về xe VinFast: giá, tầm hoạt động, chi phí sạc hay lịch lái thử.</p>
        </div>

        <button type="button" className="chatpage__new" onClick={() => copilot.startNewConversation()}>
          <span aria-hidden="true">＋</span> Cuộc trò chuyện mới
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

        {chips.length > 0 && (
          <div className="chatpage__profile">
            <span className="chatpage__label">Hồ sơ nhu cầu</span>
            <div className="chatpage__chips">{chips.map((c) => <span key={c}>{c}</span>)}</div>
            <button type="button" className="chatpage__link" onClick={() => void copilot.resetCustomerProfile()}>Làm mới hồ sơ</button>
          </div>
        )}

        <nav className="chatpage__links" aria-label="Công cụ mua xe">
          {QUICK_LINKS.map((l) => <Link key={l.to} to={l.to}>{l.label}</Link>)}
        </nav>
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
              <small>Trả lời dựa trên dữ liệu catalog VinFast</small>
            </span>
          </div>
          <button
            type="button"
            className="chatpage__mini"
            onClick={() => {
              // Back to the page the visitor came from (or home), with the dialog open.
              if (window.history.state?.idx > 0) navigate(-1);
              else navigate('/');
              window.setTimeout(() => copilot.open(), 60);
            }}
          >
            Thu nhỏ thành hộp chat
          </button>
        </header>
        <ChatThreadBody bodyClassName="fchat__body chatpage__thread" />
        <div className="chatpage__composer">
          <ChatComposer footnote={false} />
        </div>
      </section>
    </div>
  );
}

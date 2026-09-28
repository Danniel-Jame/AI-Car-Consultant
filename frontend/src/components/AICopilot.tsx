/**
 * VinFast AI Copilot — Premium Car Consultant
 * Refactored: uses Drawer primitive, ChatMessage, ChatInput,
 * ProfileSummary, RecommendationCard.
 *
 * Zero business-logic changes — all flows preserved.
 */

import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';
import { sendChatMessage, type Recommendation } from '../api/chatApi';
import { Drawer } from './ui/Drawer';
import { Button } from './ui/Button';
import { Pill } from './ui/Pill';
import { ChatMessage } from './features/ChatMessage';
import { ChatInput } from './features/ChatInput';
import { ProfileSummary } from './features/ProfileSummary';
import { RecommendationCard } from './features/RecommendationCard';
import { fadeUp } from '../lib/motion';

const QUICK_ACTIONS = [
  { id: 'budget', icon: '💰', label: 'Ngân sách bao nhiêu?', prompt: 'Tôi có ngân sách khoảng 700 triệu' },
  { id: 'family', icon: '👨‍👩‍👧‍👦', label: 'Gia đình 4-5 người', prompt: 'Gia đình tôi 5 người' },
  { id: 'commute', icon: '🏢', label: 'Đi làm hàng ngày', prompt: 'Tôi cần xe đi làm trong thành phố' },
  { id: 'weekend', icon: '🏡', label: 'Cuối tuần về quê', prompt: 'Cuối tuần tôi hay về quê cách 200km' },
  { id: 'compare', icon: '⚖️', label: 'So sánh 2 xe', prompt: 'So sánh VF5 và VF6' },
  { id: 'feature', icon: '🔧', label: 'Tìm tính năng', prompt: 'Tôi cần xe có camera 360' },
];

const VEHICLE_ACCENTS: Record<string, string> = {
  vf3: '#4A90D9',
  vf5: '#2ECC71',
  vf6: '#3498DB',
  vf7: '#9B59B6',
  vf8: '#E74C3C',
  vf9: '#1ABC9C',
  e34: '#F39C12',
};

const formatPrice = (price: number) => {
  if (price >= 1_000_000_000) return `${(price / 1_000_000_000).toFixed(1)} tỷ`;
  return `${(price / 1_000_000).toFixed(0)} triệu`;
};

export const AICopilot = () => {
  const {
    isAiDrawerOpen,
    toggleAiDrawer,
    messages,
    addMessage,
    customerProfile,
    updateProfile,
    updateUiContext,
    resetAll,
  } = useAppStore();

  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [showQuickActions, setShowQuickActions] = useState(true);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const getContextLabel = () => {
    const { uiContext } = useAppStore.getState();
    if (uiContext.page === 'detail') return 'Chi tiết xe';
    if (uiContext.page === 'catalog') return 'Danh mục xe';
    if (uiContext.page === 'profile') return 'Xác nhận hồ sơ';
    return 'Trang chủ';
  };

  const handleQuickAction = async (action: typeof QUICK_ACTIONS[number]) => {
    setInputText(action.prompt);
    setShowQuickActions(false);
    await handleSend(action.prompt);
  };

  const handleRecommendationClick = (rec: Recommendation) => {
    updateUiContext({
      page: 'detail',
      vehicleId: rec.vehicle_id,
      variantId: rec.variant_id,
    });
    toggleAiDrawer(false);
  };

  const handleReset = () => {
    resetAll();
    setShowQuickActions(true);
    setRecommendations([]);
    setInputText('');
  };

  const handleSend = async (text?: string) => {
    const userMsgText = text || inputText.trim();
    if (!userMsgText) return;

    setInputText('');
    setShowQuickActions(false);

    addMessage({
      id: Date.now().toString(),
      role: 'user',
      content: userMsgText,
      timestamp: new Date().toISOString(),
    });

    setIsTyping(true);

    try {
      const chatHistory = useAppStore.getState().messages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const response = await sendChatMessage(userMsgText, customerProfile, {
        uiContext: useAppStore.getState().uiContext as unknown as Record<string, unknown>,
        sessionId: useAppStore.getState().sessionId || undefined,
        history: chatHistory,
      });

      if (response.extracted_profile) {
        updateProfile(response.extracted_profile);
      }
      if (response.recommendations && response.recommendations.length > 0) {
        setRecommendations(response.recommendations);
      }

      addMessage({
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: response.response,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Chat error:', error);
      addMessage({
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'Xin lỗi, đã có lỗi xảy ra. Vui lòng thử lại.',
        timestamp: new Date().toISOString(),
      });
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <Drawer
      isOpen={isAiDrawerOpen}
      onClose={() => toggleAiDrawer(false)}
      side="right"
      width={460}
      closeOnEsc
      title={
        <div className="copilot-brand">
          <div className="copilot-brand__orb">✦</div>
          <div>
            <div className="copilot-brand__name">VinFast Assistant</div>
            <div className="copilot-brand__ctx">{getContextLabel()}</div>
          </div>
        </div>
      }
    >
      <div className="copilot">
        <ProfileSummary profile={customerProfile} formatPrice={formatPrice} />

        <div className="copilot__messages">
          {messages.length === 0 && (
            <motion.div
              className="copilot__welcome"
              variants={fadeUp}
              initial="hidden"
              animate="show"
            >
              <div className="copilot__welcome-avatar">
                <span>✦</span>
              </div>
              <h3>Xin chào! Tôi là VinFast Assistant</h3>
              <p>
                Tôi sẽ giúp bạn tìm chiếc xe phù hợp nhất với nhu cầu của gia
                đình bạn.
              </p>

              {showQuickActions && (
                <div className="copilot__quick">
                  <p className="copilot__quick-label">Bạn cần tìm xe như thế nào?</p>
                  <div className="copilot__quick-grid">
                    {QUICK_ACTIONS.map((a) => (
                      <motion.button
                        key={a.id}
                        className="copilot__quick-btn"
                        onClick={() => handleQuickAction(a)}
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.97 }}
                      >
                        <span className="copilot__quick-icon">{a.icon}</span>
                        <span className="copilot__quick-text">{a.label}</span>
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {messages.map((m) => (
            <ChatMessage
              key={m.id}
              role={m.role}
              content={m.content}
              messageId={m.id}
              sessionId={useAppStore.getState().sessionId || undefined}
            />
          ))}

          {isTyping && <ChatMessage role="assistant" content="" isTyping />}

          {recommendations.length > 0 && !isTyping && (
            <motion.div
              className="copilot__recs"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36 }}
            >
              <header className="copilot__recs-head">
                <h4>Gợi ý cho bạn</h4>
                <Pill variant="blue" size="sm" icon={<span>✦</span>}>
                  {recommendations.length} xe phù hợp
                </Pill>
              </header>
              <div className="copilot__recs-list">
                {recommendations.slice(0, 3).map((rec, idx) => (
                  <div key={idx} style={{ '--rec-accent': VEHICLE_ACCENTS[rec.vehicle_id] || 'var(--vf-blue-500)' } as React.CSSProperties}>
                    <RecommendationCard
                      rec={{
                        ...rec,
                        range_km: rec.range_km ?? undefined,
                      }}
                      index={idx}
                      onClick={() => handleRecommendationClick(rec)}
                      formatPrice={formatPrice}
                    />
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          <div ref={messagesEndRef} />
        </div>

        <footer className="copilot__compose">
          <ChatInput
            value={inputText}
            onChange={setInputText}
            onSend={() => handleSend()}
          />
          <div className="copilot__compose-actions">
            <Button variant="ghost" size="sm" onClick={handleReset}>
              🔄 Cuộc trò chuyện mới
            </Button>
          </div>
        </footer>
      </div>

      {/* All the original CSS for copilot UI */}
      <style>{`
        .copilot {
          display: flex;
          flex-direction: column;
          height: 100%;
        }
        .copilot-brand {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .copilot-brand__orb {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          background: linear-gradient(135deg, var(--vf-blue-500) 0%, var(--vf-blue-700) 100%);
          color: #fff;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 16px;
          box-shadow: 0 6px 20px rgba(20, 108, 255, 0.35);
        }
        .copilot-brand__name {
          font-size: var(--vf-text-md);
          font-weight: var(--vf-weight-bold);
          letter-spacing: var(--vf-tracking-tight);
          color: var(--vf-ink);
        }
        .copilot-brand__ctx {
          font-size: var(--vf-text-xs);
          color: var(--vf-muted);
          margin-top: 2px;
        }
        .copilot__messages {
          flex: 1;
          overflow-y: auto;
          padding: var(--vf-space-4);
          display: flex;
          flex-direction: column;
          gap: var(--vf-space-3);
        }
        .copilot__welcome {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          padding: var(--vf-space-6) var(--vf-space-3);
        }
        .copilot__welcome-avatar {
          width: 56px;
          height: 56px;
          border-radius: 50%;
          background: linear-gradient(135deg, var(--vf-blue-500) 0%, var(--vf-blue-700) 100%);
          color: #fff;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 24px;
          box-shadow: 0 12px 32px rgba(20, 108, 255, 0.4);
          margin-bottom: var(--vf-space-3);
        }
        .copilot__welcome h3 {
          margin: 0 0 8px;
          font-size: var(--vf-text-lg);
          font-weight: var(--vf-weight-bold);
        }
        .copilot__welcome p {
          margin: 0;
          color: var(--vf-muted);
          font-size: var(--vf-text-sm);
          line-height: var(--vf-leading-relaxed);
          max-width: 320px;
        }
        .copilot__quick {
          margin-top: var(--vf-space-5);
          width: 100%;
        }
        .copilot__quick-label {
          font-size: var(--vf-text-xs);
          font-weight: var(--vf-weight-semibold);
          color: var(--vf-muted);
          text-transform: uppercase;
          letter-spacing: var(--vf-tracking-widest);
          margin: 0 0 var(--vf-space-3);
        }
        .copilot__quick-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 10px;
        }
        .copilot__quick-btn {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 6px;
          padding: 14px;
          background: var(--vf-surface);
          border: 1px solid var(--vf-line);
          border-radius: var(--vf-radius-md);
          text-align: left;
          cursor: pointer;
          transition: all var(--vf-dur-fast);
        }
        .copilot__quick-btn:hover {
          border-color: var(--vf-blue-500);
          background: var(--vf-blue-50);
        }
        .copilot__quick-icon {
          font-size: 20px;
        }
        .copilot__quick-text {
          font-size: var(--vf-text-sm);
          font-weight: var(--vf-weight-semibold);
          color: var(--vf-ink);
          line-height: var(--vf-leading-snug);
        }
        .copilot__recs {
          display: flex;
          flex-direction: column;
          gap: var(--vf-space-3);
          margin-top: var(--vf-space-3);
        }
        .copilot__recs-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .copilot__recs-head h4 {
          margin: 0;
          font-size: var(--vf-text-sm);
          font-weight: var(--vf-weight-bold);
          text-transform: uppercase;
          letter-spacing: var(--vf-tracking-widest);
          color: var(--vf-muted);
        }
        .copilot__recs-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .copilot__compose {
          padding: var(--vf-space-3) var(--vf-space-4) var(--vf-space-4);
          border-top: 1px solid var(--vf-line-soft);
          background: var(--vf-surface);
          display: flex;
          flex-direction: column;
          gap: var(--vf-space-2);
        }
        .copilot__compose-actions {
          display: flex;
          justify-content: center;
        }
      `}</style>
    </Drawer>
  );
};

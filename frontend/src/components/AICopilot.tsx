/**
 * VinFast AI Copilot - Premium Car Consultant
 * Enhanced version with smart recommendations, quick actions, and context awareness
 */

import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { sendChatMessage, type Recommendation } from '../api/chatApi';
import './AICopilot.css';

interface QuickAction {
  id: string;
  label: string;
  icon: string;
  prompt: string;
}

const QUICK_ACTIONS: QuickAction[] = [
  { id: 'budget', label: 'Ngân sách bao nhiêu?', icon: '💰', prompt: 'Tôi có ngân sách khoảng 700 triệu' },
  { id: 'family', label: 'Gia đình 4-5 người', icon: '👨‍👩‍👧‍👦', prompt: 'Gia đình tôi 5 người' },
  { id: 'commute', label: 'Đi làm hàng ngày', icon: '🏢', prompt: 'Tôi cần xe đi làm trong thành phố' },
  { id: 'weekend', label: 'Cuối tuần về quê', icon: '🏡', prompt: 'Cuối tuần tôi hay về quê cách 200km' },
  { id: 'compare', label: 'So sánh 2 xe', icon: '⚖️', prompt: 'So sánh VF5 và VF6' },
  { id: 'feature', label: 'Tìm tính năng', icon: '🔧', prompt: 'Tôi cần xe có camera 360' },
];

const USAGE_LABELS: Record<string, string> = {
  city: 'Đô thị',
  family: 'Gia đình',
  long_distance: 'Đường dài',
  mixed: 'Đa dụng',
  weekend_trip: 'Cuối tuần',
};

const VEHICLE_COLORS: Record<string, string> = {
  vehicle_x3: '#4A90D9',
  vehicle_x5: '#2ECC71',
  vehicle_x8: '#E74C3C',
  vehicle_x9: '#9B59B6',
};

export const AICopilot: React.FC = () => {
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

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  // Determine context string
  const getContextLabel = () => {
    const { uiContext } = useAppStore.getState();
    if (uiContext.page === 'detail') return `Chi tiết xe`;
    if (uiContext.page === 'catalog') return 'Danh mục xe';
    if (uiContext.page === 'profile') return 'Xác nhận hồ sơ';
    return 'Trang chủ';
  };

  // Format price
  const formatPrice = (price: number) => {
    if (price >= 1_000_000_000) {
      return `${(price / 1_000_000_000).toFixed(1)} tỷ`;
    }
    return `${(price / 1_000_000).toFixed(0)} triệu`;
  };

  // Handle quick action
  const handleQuickAction = async (action: QuickAction) => {
    setInputText(action.prompt);
    setShowQuickActions(false);
    await handleSend(action.prompt);
  };

  // Handle recommendation click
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

  // Send message
  const handleSend = async (text?: string) => {
    const userMsgText = text || inputText.trim();
    if (!userMsgText) return;

    setInputText('');
    setShowQuickActions(false);

    // Add User Message
    addMessage({
      id: Date.now().toString(),
      role: 'user',
      content: userMsgText,
      timestamp: new Date().toISOString(),
    });

    setIsTyping(true);

    try {
      const chatHistory = useAppStore.getState().messages.slice(-8).map(m => ({
        role: m.role,
        content: m.content,
      }));

      const response = await sendChatMessage(userMsgText, customerProfile, {
        uiContext: useAppStore.getState().uiContext as unknown as Record<string, unknown>,
        sessionId: useAppStore.getState().sessionId || undefined,
        history: chatHistory,
      });

      // Update profile if extracted
      if (response.extracted_profile) {
        updateProfile(response.extracted_profile);
      }

      // Store recommendations for display
      if (response.recommendations && response.recommendations.length > 0) {
        setRecommendations(response.recommendations);
      }

      // Add AI Message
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (!isAiDrawerOpen) return null;

  return (
    <div className="copilot-backdrop" onClick={(e) => {
      if (e.target === e.currentTarget) toggleAiDrawer(false);
    }}>
      <aside className="copilot-panel">
        {/* Header */}
        <header className="copilot-header">
          <div className="copilot-brand">
            <div className="copilot-orb">
              <span className="orb-inner">✦</span>
            </div>
            <div className="copilot-title">
              <h2>VinFast Assistant</h2>
              <span className="copilot-context">{getContextLabel()}</span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button 
              className="copilot-close" 
              title="Làm mới / Bắt đầu cuộc trò chuyện mới"
              onClick={handleReset}
              style={{ fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              🔄
            </button>
            <button className="copilot-close" title="Đóng" onClick={() => toggleAiDrawer(false)}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M12 4L4 12M4 4L12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            </button>
          </div>
        </header>

        {/* Profile Summary (if any) */}
        {(customerProfile.budgetMaxVND || customerProfile.passengerCount || customerProfile.usageModes.length > 0) && (
          <div className="profile-summary">
            <div className="profile-chips">
              {customerProfile.budgetMaxVND && (
                <span className="chip budget">
                  <span className="chip-icon">💰</span>
                  {formatPrice(customerProfile.budgetMaxVND)}
                </span>
              )}
              {customerProfile.passengerCount && (
                <span className="chip seats">
                  <span className="chip-icon">👥</span>
                  {customerProfile.passengerCount} chỗ
                </span>
              )}
              {customerProfile.usageModes.map(usage => (
                <span key={usage} className="chip usage">
                  {USAGE_LABELS[usage] || usage}
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Link to="/profile" className="profile-edit-link" onClick={() => toggleAiDrawer(false)}>
                Chỉnh sửa hồ sơ
              </Link>
              <button 
                onClick={handleReset}
                style={{ 
                  background: 'none', 
                  border: 'none', 
                  color: '#94a3b8', 
                  fontSize: '11px', 
                  cursor: 'pointer',
                  padding: '2px 4px',
                  textDecoration: 'underline'
                }}
              >
                Xóa hồ sơ
              </button>
            </div>
          </div>
        )}

        {/* Messages */}
        <div className="copilot-messages">
          {/* Welcome */}
          {messages.length === 0 && (
            <div className="welcome-state">
              <div className="welcome-avatar">
                <span>✦</span>
              </div>
              <h3>Xin chào! Tôi là VinFast Assistant</h3>
              <p>Tôi sẽ giúp bạn tìm chiếc xe phù hợp nhất với nhu cầu của gia đình bạn.</p>
              
              {/* Quick Actions */}
              {showQuickActions && (
                <div className="quick-actions">
                  <p className="quick-label">Bạn cần tìm xe như thế nào?</p>
                  <div className="quick-grid">
                    {QUICK_ACTIONS.map(action => (
                      <button 
                        key={action.id} 
                        className="quick-btn"
                        onClick={() => handleQuickAction(action)}
                      >
                        <span className="quick-icon">{action.icon}</span>
                        <span className="quick-text">{action.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Chat History */}
          {messages.map((msg) => (
            <div key={msg.id} className={`message ${msg.role === 'assistant' ? 'ai' : 'user'}`}>
              {msg.role === 'assistant' && (
                <div className="message-avatar">
                  <span>✦</span>
                </div>
              )}
              <div className="message-content">
                <div className="message-text">{msg.content}</div>
              </div>
            </div>
          ))}

          {/* Typing Indicator */}
          {isTyping && (
            <div className="message ai typing">
              <div className="message-avatar">
                <span>✦</span>
              </div>
              <div className="message-content">
                <div className="typing-dots">
                  <span></span><span></span><span></span>
                </div>
              </div>
            </div>
          )}

          {/* Recommendations Display */}
          {recommendations.length > 0 && !isTyping && (
            <div className="recommendations-display">
              <h4>Gợi ý cho bạn</h4>
              <div className="rec-cards">
                {recommendations.slice(0, 3).map((rec, idx) => (
                  <div 
                    key={idx} 
                    className="rec-card"
                    onClick={() => handleRecommendationClick(rec)}
                  >
                    <div className="rec-header">
                      <div 
                        className="rec-badge"
                        style={{ background: VEHICLE_COLORS[rec.vehicle_id] || '#146cff' }}
                      >
                        {idx + 1}
                      </div>
                      <div className="rec-info">
                        <span className="rec-name">{rec.vehicle_id.replace('vehicle_', 'VF').toUpperCase()}</span>
                        <span className="rec-price">{formatPrice(rec.price_vnd)}</span>
                      </div>
                    </div>
                    <div className="rec-specs">
                      <span>👥 {rec.seat_count} chỗ</span>
                      {rec.range_km && <span>⚡ {rec.range_km} km</span>}
                    </div>
                    {rec.match_reasons && rec.match_reasons.length > 0 && (
                      <div className="rec-reasons">
                        {rec.match_reasons.slice(0, 2).map((reason, i) => (
                          <span key={i} className="reason-tag">✓ {reason}</span>
                        ))}
                      </div>
                    )}
                    {rec.trade_offs && rec.trade_offs.length > 0 && (
                      <div className="rec-tradeoffs">
                        {rec.trade_offs[0]}
                      </div>
                    )}
                    <button className="rec-cta">Xem chi tiết →</button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Compose */}
        <div className="copilot-compose">
          <input 
            type="text"
            placeholder="Hỏi về xe VinFast..."
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          <button 
            className="send-btn" 
            onClick={() => handleSend()}
            disabled={!inputText.trim()}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M18 2L9 11M18 2L12 18L9 11M18 2L2 8L9 11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>
      </aside>
    </div>
  );
};

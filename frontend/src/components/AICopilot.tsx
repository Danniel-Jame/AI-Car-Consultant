import React, { useState, useRef, useEffect } from 'react';
import { useAppStore } from '../store/useAppStore';
import { mockSendChatMessage } from '../api/chatApi';

export const AICopilot: React.FC = () => {
  const { isAiDrawerOpen, toggleAiDrawer, messages, addMessage, uiContext, customerProfile, updateProfile } = useAppStore();
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  if (!isAiDrawerOpen) return null;

  const handleSend = async () => {
    if (!inputText.trim()) return;
    
    const userMsgText = inputText.trim();
    setInputText('');
    
    // Add User Message
    addMessage({
      id: Date.now().toString(),
      role: 'user',
      content: userMsgText,
      timestamp: new Date().toISOString()
    });

    setIsTyping(true);

    // Call Mock API
    const response = await mockSendChatMessage(userMsgText, customerProfile);
    
    if (response.extractedProfile) {
      updateProfile(response.extractedProfile);
    }

    // Add AI Message
    addMessage({
      id: (Date.now() + 1).toString(),
      role: 'assistant',
      content: response.reply,
      timestamp: new Date().toISOString()
    });

    setIsTyping(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleSend();
    }
  };

  // Determine context string
  let contextLabel = "Danh mục xe";
  if (uiContext.page === 'detail') contextLabel = "Chi tiết xe " + (uiContext.vehicleId || '');
  else if (uiContext.page === 'profile') contextLabel = "Xác nhận hồ sơ";

  return (
    <div className="modal-backdrop" style={{ placeItems: 'stretch end', background: 'rgba(5,18,39,.18)', position: 'fixed', inset: 0, zIndex: 1000 }}>
      <div style={{ width: '390px', height: '100%', display: 'flex' }}>
        <aside className="ai-panel" style={{ height: '100%', width: '100%' }}>
          <div className="ai-head">
            <span className="ai-orb">✦</span>
            <div>
              <b>AI Copilot</b>
              <div className="tiny muted">Đang hiểu context: {contextLabel}</div>
            </div>
            <button className="icon-btn" style={{ marginLeft: 'auto' }} onClick={() => toggleAiDrawer(false)}>×</button>
          </div>
          
          <div className="ai-body" style={{ flex: 1, overflowY: 'auto' }}>
            {/* Initial Welcome Message */}
            {messages.length === 0 && (
              <div className="message ai">
                Chào bạn! Hãy mô tả nhu cầu thực tế, mình sẽ chỉ hỏi thêm những thông tin còn thiếu.
              </div>
            )}

            {/* Chat History */}
            {messages.map((msg) => (
              <div key={msg.id} className={`message ${msg.role === 'user' ? 'user' : 'ai'}`}>
                {msg.content}
              </div>
            ))}

            {/* Typing Indicator */}
            {isTyping && (
              <div className="message ai">
                <span className="typing-indicator">Đang phân tích...</span>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>

          <div className="ai-compose">
            <input 
              placeholder="Nhập câu trả lời..." 
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button className="btn blue" onClick={handleSend}>Gửi</button>
          </div>
        </aside>
      </div>
    </div>
  );
};

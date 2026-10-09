/**
 * ChatMessage — Next-Gen AI Copilot message bubble
 * - Luxury glassmorphic styling
 * - Markdown & entity parsing (bold, lists, headings, price badges)
 * - Animated neural typing indicator
 * - Assistant feedback actions
 */

import { motion } from 'framer-motion';
import { cn } from '../../lib/cn';
import { FeedbackButtons } from '../chat/FeedbackButtons';
import { renderRichMarkdown } from './markdownUtils';
import './ChatMessage.css';

export interface ChatMessageProps {
  role: 'user' | 'assistant';
  content: string;
  isTyping?: boolean;
  sessionId?: string;
  messageId?: string;
}

export const ChatMessage = ({
  role,
  content,
  isTyping,
  sessionId,
  messageId: externalMessageId,
}: ChatMessageProps) => {
  const isAi = role === 'assistant';
  const fallbackId = `msg-${role}-${content.slice(0, 40)}`;
  const messageId = externalMessageId ?? fallbackId;

  return (
    <motion.div
      className={cn('vf-msg', isAi ? 'vf-msg--ai' : 'vf-msg--user')}
      initial={{ opacity: 0, y: 10, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
    >
      {isAi && (
        <div className="vf-msg__avatar" aria-hidden="true">
          <div className="vf-msg__avatar-glow" />
          <svg className="vf-msg__avatar-icon" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"
              fill="currentColor"
            />
          </svg>
        </div>
      )}

      <div className="vf-msg__bubble">
        {isTyping ? (
          <div className="vf-msg__typing" aria-label="P088 đang soạn câu trả lời...">
            <span className="vf-msg__soundwave-bar" />
            <span className="vf-msg__soundwave-bar" />
            <span className="vf-msg__soundwave-bar" />
            <span className="vf-msg__soundwave-bar" />
            <span className="vf-msg__typing-text">P088 đang phân tích...</span>
          </div>
        ) : isAi ? (
          <div className="vf-msg__body">
            {renderRichMarkdown(content)}
          </div>
        ) : (
          <p className="vf-msg__text">{content}</p>
        )}

        {isAi && !isTyping && (
          <div className="vf-msg__footer">
            <span className="vf-msg__tag">P088 AI</span>
            {sessionId && (
              <div className="vf-msg__feedback-wrap">
                <FeedbackButtons sessionId={sessionId} messageId={messageId} />
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
};

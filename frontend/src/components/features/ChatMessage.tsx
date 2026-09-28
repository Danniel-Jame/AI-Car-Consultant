/**
 * ChatMessage — message bubble in AI copilot
 * - Variants: ai | user
 * - Streaming/typing indicator built-in
 * - When sessionId is provided, renders FeedbackButtons under assistant bubbles
 */

import { motion } from 'framer-motion';
import { cn } from '../../lib/cn';
import { FeedbackButtons } from '../chat/FeedbackButtons';
import './ChatMessage.css';

export interface ChatMessageProps {
  role: 'user' | 'assistant';
  content: string;
  isTyping?: boolean;
  sessionId?: string;
}

export const ChatMessage = ({ role, content, isTyping, sessionId }: ChatMessageProps) => {
  const isAi = role === 'assistant';
  const messageId = `msg-${role}-${content.slice(0, 40)}`;
  return (
    <motion.div
      className={cn('vf-msg', isAi ? 'vf-msg--ai' : 'vf-msg--user')}
      initial={{ opacity: 0, y: 8, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
    >
      {isAi && (
        <div className="vf-msg__avatar" aria-hidden>
          <span>✦</span>
        </div>
      )}
      <div className="vf-msg__bubble">
        {isTyping ? (
          <div className="vf-msg__typing">
            <span></span>
            <span></span>
            <span></span>
          </div>
        ) : (
          <p className="vf-msg__text">{content}</p>
        )}
        {isAi && !isTyping && sessionId && (
          <FeedbackButtons sessionId={sessionId} messageId={messageId} />
        )}
      </div>
    </motion.div>
  );
};

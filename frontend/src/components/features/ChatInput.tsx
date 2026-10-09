/**
 * ChatInput — Next-Gen AI Copilot Composer Dock
 * - Glassmorphic floating dock
 * - Glowing send trigger with micro-interactions
 * - Keyboard shortcuts (Enter to send)
 */

import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { cn } from '../../lib/cn';
import './ChatInput.css';

export interface ChatInputProps {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  placeholder?: string;
  disabled?: boolean;
}

export const ChatInput = ({
  value,
  onChange,
  onSend,
  placeholder,
  disabled = false,
}: ChatInputProps) => {
  const { t } = useTranslation();
  const ph = placeholder ?? t('chat.inputPh', { defaultValue: 'Hỏi ViVi về giá xe, sạc điện, chi phí nuôi xe...' });
  const [focused, setFocused] = useState(false);
  const hasText = Boolean(value.trim());

  const handleKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !disabled && hasText) {
      e.preventDefault();
      onSend();
    }
  };

  return (
    <div className={cn('vf-chat-input-dock', focused && 'is-focused', disabled && 'is-disabled')}>
      <div className="vf-chat-input-dock__glow" />
      <input
        type="text"
        aria-label={ph}
        maxLength={5000}
        disabled={disabled}
        value={value}
        placeholder={ph}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKey}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="vf-chat-input-dock__field"
      />
      <motion.button
        type="button"
        className={cn('vf-chat-input-dock__send', hasText && 'has-content')}
        onClick={() => {
          if (!disabled && hasText) {
            onSend();
          }
        }}
        disabled={disabled || !hasText}
        aria-label={t('chat.send', { defaultValue: 'Gửi' })}
        whileHover={hasText && !disabled ? { scale: 1.05 } : {}}
        whileTap={hasText && !disabled ? { scale: 0.92 } : {}}
      >
        <svg viewBox="0 0 20 20" fill="none" className="vf-chat-input-dock__send-icon">
          <path
            d="M3.5 10L16.5 3.5L11.5 16.5L9.5 11.5L3.5 10Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </motion.button>
    </div>
  );
};

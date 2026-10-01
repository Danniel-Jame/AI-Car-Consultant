/**
 * ChatInput — composer for AI copilot
 * - Send on Enter (shift+enter for newline)
 * - Auto-grow disabled (single line — premium mobile UX)
 */

import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { IconButton } from '../ui/IconButton';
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
  const ph = placeholder ?? t('chat.inputPh');
  const [focused, setFocused] = useState(false);

  const handleKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !disabled) {
      e.preventDefault();
      onSend();
    }
  };

  return (
    <div className={cn('vf-chat-input', focused && 'is-focused')}>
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
      />
      <motion.div whileTap={{ scale: 0.92 }}>
        <IconButton
          variant="solid"
          size="md"
          label={t('chat.send')}
          onClick={onSend}
          disabled={disabled || !value.trim()}
        >
          <svg viewBox="0 0 20 20" fill="none">
            <path
              d="M18 2L9 11M18 2L12 18L9 11M18 2L2 8L9 11"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </IconButton>
      </motion.div>
    </div>
  );
};

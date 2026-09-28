/**
 * ChatInput — composer for AI copilot
 * - Send on Enter (shift+enter for newline)
 * - Auto-grow disabled (single line — premium mobile UX)
 */

import { useState, type KeyboardEvent } from 'react';
import { motion } from 'framer-motion';
import { IconButton } from '../ui/IconButton';
import { cn } from '../../lib/cn';
import './ChatInput.css';

export interface ChatInputProps {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  placeholder?: string;
}

export const ChatInput = ({
  value,
  onChange,
  onSend,
  placeholder = 'Hỏi về xe VinFast…',
}: ChatInputProps) => {
  const [focused, setFocused] = useState(false);

  const handleKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  return (
    <div className={cn('vf-chat-input', focused && 'is-focused')}>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKey}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      <motion.div whileTap={{ scale: 0.92 }}>
        <IconButton
          variant="solid"
          size="md"
          label="Gửi"
          onClick={onSend}
          disabled={!value.trim()}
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

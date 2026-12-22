/**
 * Marks a lead the chat assistant created inside a conversation (source "chat"),
 * so staff tell it apart from forms the customer filled in themselves
 * (customer request 2026-10-14). A form sent after leaving the chat is
 * "chat_form" and carries no badge.
 */
import './AiBadge.css';

const isAiLead = (source?: string | null) => source === 'chat';

export function AiBadge({ source, size = 'sm' }: { source?: string | null; size?: 'sm' | 'md' }) {
  if (!isAiLead(source)) return null;
  return (
    <span className={`ai-badge ai-badge--${size}`} title="Lead do Vera tạo trong cuộc chat">
      <svg viewBox="0 0 16 16" width="11" height="11" fill="currentColor" aria-hidden="true">
        <path d="M8 1.5c.4 2.9 1.6 4.1 4.5 4.5-2.9.4-4.1 1.6-4.5 4.5-.4-2.9-1.6-4.1-4.5-4.5 2.9-.4 4.1-1.6 4.5-4.5Z" />
        <path d="M12.8 10.2c.2 1.2.7 1.7 1.9 1.9-1.2.2-1.7.7-1.9 1.9-.2-1.2-.7-1.7-1.9-1.9 1.2-.2 1.7-.7 1.9-1.9Z" />
      </svg>
      AI
      <span className="sr-only">: Vera tạo lead này trong cuộc chat</span>
    </span>
  );
}

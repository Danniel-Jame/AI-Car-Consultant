/**
 * ThumbsUp / ThumbsDown on assistant messages → POST /feedback.
 * Fire-and-forget: failures never block the chat.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { submitFeedback } from '../../api/feedbackApi';

interface Props {
  sessionId: string;
  messageId: string;
}

export const FeedbackButtons = ({ sessionId, messageId }: Props) => {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<'up' | 'down' | null>(null);

  async function vote(rating: 'up' | 'down') {
    if (picked) return;
    setPicked(rating);
    try {
      await submitFeedback({ session_id: sessionId, message_id: messageId, rating });
    } catch {
      // Non-blocking: keep local optimistic state, chat continues.
    }
  }

  return (
    <div style={{ display: 'flex', gap: 4, marginTop: 6 }} role="group" aria-label={t('misc.feedback')}>
      <button
        type="button"
        aria-label="👍"
        aria-pressed={picked === 'up'}
        onClick={() => void vote('up')}
        disabled={picked !== null}
        style={{ opacity: picked === 'down' ? 0.35 : 1, cursor: 'pointer', background: 'none', border: 'none', fontSize: 15 }}
      >
        👍
      </button>
      <button
        type="button"
        aria-label="👎"
        aria-pressed={picked === 'down'}
        onClick={() => void vote('down')}
        disabled={picked !== null}
        style={{ opacity: picked === 'up' ? 0.35 : 1, cursor: 'pointer', background: 'none', border: 'none', fontSize: 15 }}
      >
        👎
      </button>
    </div>
  );
};

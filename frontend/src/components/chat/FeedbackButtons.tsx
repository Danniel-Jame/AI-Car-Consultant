/**
 * ThumbsUp / ThumbsDown widget rendered next to each assistant message.
 * Persists to /api/v1/feedback when the user clicks either button.
 *
 * Self-contained: no external state, so it can be dropped into any chat list.
 */
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { submitFeedback, type FeedbackRating } from '../../api/feedbackApi';

interface Props {
  sessionId: string;
  messageId: string;
}

export const FeedbackButtons = ({ sessionId, messageId }: Props) => {
  const [picked, setPicked] = useState<FeedbackRating | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showComment, setShowComment] = useState(false);
  const [comment, setComment] = useState('');
  const [sent, setSent] = useState(false);

  const handleClick = async (rating: FeedbackRating) => {
    if (picked || submitting || sent) return;
    setPicked(rating);
    setSubmitting(true);
    const res = await submitFeedback({
      session_id: sessionId,
      message_id: messageId,
      rating,
    });
    setSubmitting(false);
    if (res.ok) {
      setSent(true);
    } else {
      // Allow retry on failure
      setPicked(null);
    }
  };

  return (
    <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
      <button
        type="button"
        aria-label="Phản hồi tích cực"
        onClick={() => handleClick('up')}
        disabled={!!picked || sent}
        className={`rounded-full p-1 transition ${
          picked === 'up'
            ? 'bg-emerald-100 text-emerald-700'
            : 'hover:bg-slate-100'
        } disabled:opacity-50`}
      >
        👍
      </button>
      <button
        type="button"
        aria-label="Phản hồi tiêu cực"
        onClick={() => handleClick('down')}
        disabled={!!picked || sent}
        className={`rounded-full p-1 transition ${
          picked === 'down'
            ? 'bg-rose-100 text-rose-700'
            : 'hover:bg-slate-100'
        } disabled:opacity-50`}
      >
        👎
      </button>

      <AnimatePresence>
        {picked === 'down' && !sent && (
          <motion.button
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: 'auto' }}
            exit={{ opacity: 0, width: 0 }}
            type="button"
            onClick={() => setShowComment((s) => !s)}
            className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-200"
          >
            {showComment ? 'Đóng' : 'Cho mình biết lý do?'}
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showComment && picked === 'down' && !sent && (
          <motion.form
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!comment.trim()) return;
              setSubmitting(true);
              const res = await submitFeedback({
                session_id: sessionId,
                message_id: messageId,
                rating: 'down',
                comment: comment.trim(),
              });
              setSubmitting(false);
              if (res.ok) {
                setSent(true);
                setShowComment(false);
              }
            }}
            className="ml-2 flex items-center gap-1"
          >
            <input
              type="text"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Vấn đề bạn gặp…"
              maxLength={1000}
              className="rounded-full border border-slate-200 bg-white px-3 py-0.5 text-[11px] text-slate-700 focus:border-emerald-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting || !comment.trim()}
              className="rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] text-white hover:bg-emerald-600 disabled:opacity-50"
            >
              Gửi
            </button>
          </motion.form>
        )}
      </AnimatePresence>

      {sent && (
        <span className="text-[11px] text-emerald-600">Cảm ơn bạn!</span>
      )}
    </div>
  );
};

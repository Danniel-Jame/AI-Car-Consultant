/** 404 — V SHOWROOM editorial error page (reference 08_404). */
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { fadeUp } from '../lib/motion';

export function NotFound() {
  const { t } = useTranslation();
  return (
    <motion.div
      variants={fadeUp}
      initial="hidden"
      animate="show"
      style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 22,
        background: '#0b0b0c',
        color: '#fff',
        minHeight: 'min(72vh, 640px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        gap: 12,
        padding: '64px 24px',
      }}
    >
      <img
        src="/vehicles/vf9.webp"
        alt=""
        aria-hidden="true"
        loading="lazy"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.35 }}
      />
      <span aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,0.55), rgba(0,0,0,0.35))' }} />
      <p className="v-eyebrow" style={{ color: 'rgba(255,255,255,0.7)', position: 'relative' }}>
        V SHOWROOM
      </p>
      <h1 style={{ fontSize: 'clamp(72px, 12vw, 160px)', lineHeight: 0.9, margin: 0, letterSpacing: '-0.05em', position: 'relative' }}>
        404
      </h1>
      <p style={{ margin: 0, color: 'rgba(255,255,255,0.85)', maxWidth: '46ch', position: 'relative' }}>
        {t('notfound.sub', { defaultValue: 'Trang bạn tìm không tồn tại hoặc đã được di chuyển.' })}
      </p>
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', justifyContent: 'center', marginTop: 16, position: 'relative' }}>
        <Link to="/" className="v-btn v-btn--light">
          {t('notfound.home', { defaultValue: 'Về trang chủ' })}
          <span className="v-btn__arrow" aria-hidden="true">→</span>
        </Link>
        <Link to="/catalog" className="v-btn">
          {t('notfound.catalog', { defaultValue: 'Khám phá xe' })}
          <span className="v-btn__arrow" aria-hidden="true">→</span>
        </Link>
      </div>
    </motion.div>
  );
}

export default NotFound;

import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { fadeUp } from '../../lib/motion';

export function TestDriveBanner({ variantId, imageUrl }: { variantId?: string; imageUrl?: string }) {
  const { t } = useTranslation();
  return (
    <motion.section
      className="v-cta-banner v-cta-banner--editorial"
      aria-label={t('home.bookTest')}
      variants={fadeUp}
      initial="hidden"
      whileInView="show"
      viewport={{ once: false, amount: 0.15 }}
    >
      <img src={imageUrl ?? '/images/services/test-drive.jpg'} alt="" className="v-cta-banner__bg" loading="lazy" width={2544} height={1500} />
      <span className="v-cta-banner__shade" aria-hidden="true" />
      <h2>{t('home.ctaTitle')}</h2>
      <p>{t('home.ctaSub')}</p>
      <div className="v-cta-banner__actions">
        <Link to={variantId ? `/test-drive?variant=${encodeURIComponent(variantId)}` : '/test-drive'} className="v-btn v-btn--light">
          {t('home.bookTest')}<span className="v-btn__arrow" aria-hidden="true">→</span>
        </Link>
      </div>
    </motion.section>
  );
}

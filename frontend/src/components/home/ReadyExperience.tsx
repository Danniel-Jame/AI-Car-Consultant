import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { fadeUp } from '../../lib/motion';

export function ReadyExperience() {
  const { t } = useTranslation();

  return (
    <motion.section
      className="home-ready"
      variants={fadeUp}
      initial="hidden"
      whileInView="show"
      viewport={{ once: false, amount: 0.15 }}
      aria-label={t('home.ctaTitle')}
    >
      <img
        src="/cinematic/vinfast-showroom-trio.webp"
        alt=""
        className="home-ready__bg"
        aria-hidden="true"
        width={1376}
        height={768}
        fetchPriority="low"
        loading="lazy"
        decoding="async"
      />
      <div className="home-ready__shade" aria-hidden="true" />
      <div className="home-ready__content">
        <h2 className="home-ready__title">
          {t('home.ctaTitle')}
        </h2>
        <p className="home-ready__sub">{t('home.ctaSub')}</p>
        <div className="home-ready__actions">
          <Link to="/test-drive" className="v-btn v-btn--light home-ready__btn">
            <span>{t('home.bookTest')}</span>
            <span className="v-btn__arrow" aria-hidden="true">→</span>
          </Link>
          <Link to="/catalog" className="v-btn v-btn--outline home-ready__btn">
            <span>{t('home.explore')}</span>
            <span className="v-btn__arrow" aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </motion.section>
  );
}
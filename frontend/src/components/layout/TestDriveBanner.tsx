import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { fadeUp } from '../../lib/motion';
import { getVehicleHeroBanner } from '../../lib/vehicleBanners';
import { useCinematicVideo } from '../../lib/cinematicVideo';

export function TestDriveBanner({
  vehicleId,
  variantId,
  imageUrl,
  videoUrl,
}: {
  vehicleId?: string;
  variantId?: string;
  imageUrl?: string;
  /** Reveal clip played once when the banner is in view; the image stays as its poster. */
  videoUrl?: string;
}) {
  const { t } = useTranslation();
  const videoRef = useCinematicVideo(true);
  const bannerSrc = imageUrl || (vehicleId ? getVehicleHeroBanner(vehicleId) : '/images/services/test-drive.jpg');

  return (
    <motion.section
      id="vehicle-testdrive"
      className="v-cta-banner v-cta-banner--editorial"
      aria-label={t('home.bookTest')}
      variants={fadeUp}
      initial="hidden"
      whileInView="show"
      viewport={{ once: false, amount: 0.15 }}
    >
      {videoUrl
        ? <video ref={videoRef} src={videoUrl} poster={bannerSrc} className="v-cta-banner__bg v-cta-banner__bg--video" muted playsInline preload="metadata" aria-hidden="true" />
        : <img src={bannerSrc} alt="" className="v-cta-banner__bg" loading="lazy" width={2544} height={1500} />}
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

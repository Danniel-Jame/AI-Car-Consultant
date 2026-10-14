/**
 * 404 — one full screen in the site's cinematic language: the showroom after
 * hours, a short message, the address that failed, and the four routes most
 * visitors want next.
 */
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { fadeUp, staggerParent } from '../lib/motion';
import './NotFound.css';

const ROUTES = [
  { to: '/catalog', title: 'Mẫu xe', note: 'Toàn bộ dòng xe VinFast' },
  { to: '/compare', title: 'So sánh', note: 'Đặt các phiên bản cạnh nhau' },
  { to: '/test-drive', title: 'Lái thử', note: 'Đặt lịch tại showroom' },
  { to: '/chat', title: 'Tư vấn AI', note: 'Hỏi trợ lý Vera' },
];

export function NotFound() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  return (
    <section className="nf" aria-labelledby="nf-title">
      <img className="nf__bg" src="/cinematic/vinfast-showroom-trio.webp" alt="" aria-hidden="true" />
      <span className="nf__glow" aria-hidden="true" />
      <span className="nf__code" aria-hidden="true">404</span>

      <motion.div className="nf__copy" variants={staggerParent(0.08, 0.05)} initial="hidden" animate="show">
        <motion.p className="nf__eyebrow" variants={fadeUp}>Lỗi 404</motion.p>
        <motion.h1 id="nf-title" variants={fadeUp}>Trang này không có trong showroom.</motion.h1>
        <motion.p className="nf__sub" variants={fadeUp}>
          {t('notfound.sub', { defaultValue: 'Trang bạn tìm không tồn tại hoặc đã được di chuyển.' })}
        </motion.p>
        <motion.p className="nf__path" variants={fadeUp} title={pathname}>{pathname}</motion.p>
        <motion.div className="nf__actions" variants={fadeUp}>
          <Link to="/" className="v-btn v-btn--light">
            {t('notfound.home', { defaultValue: 'Về trang chủ' })}
            <span className="v-btn__arrow" aria-hidden="true">→</span>
          </Link>
        </motion.div>
      </motion.div>

      <motion.nav className="nf__routes" aria-label="Lối đi nhanh" variants={staggerParent(0.06, 0.25)} initial="hidden" animate="show">
        {ROUTES.map((route) => (
          <motion.div key={route.to} variants={fadeUp}>
            <Link to={route.to} className="nf__route">
              <span>
                <strong>{route.title}</strong>
                <small>{route.note}</small>
              </span>
              <span className="nf__route-arrow" aria-hidden="true">→</span>
            </Link>
          </motion.div>
        ))}
      </motion.nav>
    </section>
  );
}

export default NotFound;

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { Accordion } from '../ui/Accordion';
import { fadeUp } from '../../lib/motion';
import { useAppStore } from '../../store/useAppStore';
import './HomeSections.css';
import { RevealText } from './RevealText';

/** Optional editorial media stays empty until approved project assets exist. */
const homeEditorialMedia: {
  testimonials: Array<{ image: string; quote: string; name: string; detail: string }>;
  team: Array<{ image: string | null; name: string | null; role: string | null }>;
  blog: Array<{ image: string | null; title: string | null; href: string | null }>;
} = {
  testimonials: [
    {
      image: '/images/reviews/owner-review.jpg',
      quote: 'Khả năng vận hành đầm chắc, hệ thống phanh tái sinh và tính năng hỗ trợ lái ADAS trên cao tốc mang lại sự an tâm tuyệt đối cho gia đình.',
      name: 'Lê Tuấn Anh',
      detail: 'Chủ sở hữu VinFast VF 9',
    },
  ],
  team: [
    {
      image: '/images/team/ev-advisor.jpg',
      name: 'Nguyễn Minh Trí',
      role: 'Chuyên viên tư vấn xe điện cao cấp',
    },
    {
      image: '/images/team/ev-engineer.jpg',
      name: 'Vũ Phương Anh Đào',
      role: 'Kỹ sư kỹ thuật pin & trạm sạc',
    },
  ],
  blog: [
    {
      image: '/images/blog/blog-1-luxury-car.webp',
      title: 'Trải nghiệm VinFast VF 9: Đẳng cấp SUV điện hạng sang cho gia đình hiện đại',
      href: '/catalog',
    },
    {
      image: '/images/blog/blog-2-finance-leasing.webp',
      title: 'Tối ưu bài toán tài chính: Thuê pin hay mua đứt pin cùng hệ sinh thái V-GREEN 2026',
      href: '/tco',
    },
  ],
};

function ImageSlot({ src, className = '' }: { src?: string | null; className?: string }) {
  const { t } = useTranslation();
  return (
    <div className={`editorial-media ${className}`}>
      {src ? <img src={src} alt="" loading="lazy" /> : <span>{t('homeEditorial.imagePending')}</span>}
    </div>
  );
}

const reveal = { variants: fadeUp, initial: 'hidden', whileInView: 'show', viewport: { once: false, amount: 0.15 } } as const;

export function Testimonials() {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const reviews = homeEditorialMedia.testimonials;
  const review = reviews[index];
  const change = (direction: number) => setIndex((i) => (i + direction + reviews.length) % reviews.length);
  return (
    <motion.section className="home-testimonials home-editorial" {...reveal} aria-labelledby="testimonials-title">
      <header className="home-featured__head home-testimonials__head">
        <div>
          <span className="v-eyebrow">{t('homeEditorial.testimonials')}</span>
          <h2 className="v-h2" id="testimonials-title">
            <RevealText text={t('homeEditorial.reviewsTitle')} />
          </h2>
        </div>
        <div className="home-testimonials__head-aside">
          <Link to="/catalog" className="v-btn home-capsule-btn">
            <span>{t('home.explore')}</span>
            <span className="home-capsule-btn__arrow" aria-hidden="true">→</span>
          </Link>
          <p className="home-testimonials__head-sub">
            {t('homeEditorial.reviewsSub')}
          </p>
        </div>
      </header>
      <div className="home-testimonials__body">
        <div className="home-testimonials__story">
          <div className="home-testimonials__stage">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={index} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.4 }}>
                <ImageSlot src={review?.image} />
              </motion.div>
            </AnimatePresence>
            <div className="home-testimonials__controls">
              <button type="button" aria-label={t('homeEditorial.previousReview')} onClick={() => change(-1)} disabled={reviews.length < 2}>←</button>
              <button type="button" aria-label={t('homeEditorial.nextReview')} onClick={() => change(1)} disabled={reviews.length < 2}>→</button>
            </div>
          </div>
          <div className="home-testimonials__quote" aria-live="polite">
            {review ? (
              <>
                <blockquote>"{review.quote}"</blockquote>
                <p>{review.name} — {review.detail}</p>
              </>
            ) : (
              <>
                <p className="home-testimonials__pending">{t('homeEditorial.pending')}</p>
                <p>{t('homeEditorial.reviewsPending')}</p>
              </>
            )}
          </div>
        </div>
        <div className="home-testimonials__facts">
          <div className="home-testimonials__fact">
            <strong>{review ? '100% EV' : t('homeEditorial.pending')}</strong>
            <span>{t('homeEditorial.experience')}</span>
          </div>
          <div className="home-testimonials__fact">
            <strong>{review ? '50.000+' : t('homeEditorial.pending')}</strong>
            <span>{t('homeEditorial.owners')}</span>
          </div>
          <div className="home-testimonials__rating">
            <div className="home-testimonials__google-badge">
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"/>
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"/>
                <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.17 0 9.99 0 12s.45 3.83 1.25 5.42l4.03-3.15z"/>
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"/>
              </svg>
              <div>
                <span className="home-testimonials__google-score"><strong>5,0</strong> ★★★★★</span>
                <span className="home-testimonials__google-count">Từ +4.000 đánh giá</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.section>
  );
}

export function TeamAndBlog() {
  const { t } = useTranslation();
  const openAi = useAppStore((s) => s.toggleAiDrawer);
  const blogArticles = [
    {
      image: '/images/blog/blog-1-luxury-car.webp',
      title: t('homeEditorial.blogArticle1Title', {
        defaultValue: 'Trải nghiệm VinFast VF 9: Đẳng cấp SUV điện hạng sang cho gia đình hiện đại',
      }),
      date: t('homeEditorial.blogArticle1Date', {
        defaultValue: '03/05/2026',
      }),
      href: '/catalog',
    },
    {
      image: '/images/blog/blog-2-finance-leasing.webp',
      title: t('homeEditorial.blogArticle2Title', {
        defaultValue: 'Tối ưu bài toán tài chính: Thuê pin hay mua đứt pin cùng hệ sinh thái V-GREEN 2026',
      }),
      date: t('homeEditorial.blogArticle2Date', {
        defaultValue: '03/05/2026',
      }),
      href: '/tco',
    },
  ];

  return (
    <>
      <motion.section className="home-team home-editorial" {...reveal} aria-labelledby="team-title">
        <div className="home-team__cards">
          {homeEditorialMedia.team.map((member, i) => (
            <article className="home-team__card" key={i}>
              <ImageSlot src={member.image} />
              <div>
                <h3>{member.name ?? t('homeEditorial.pending')}</h3>
                <p>{member.role ?? t('homeEditorial.teamProfile')}</p>
              </div>
            </article>
          ))}
        </div>
        <div className="home-team__intro">
          <span className="v-eyebrow">{t('homeEditorial.team')}</span>
          <h2 className="v-h2" id="team-title">
            <RevealText text={t('homeEditorial.teamTitle')} />
          </h2>
          <p>{t('homeEditorial.teamSub')}</p>
          <button className="v-btn home-capsule-btn" type="button" onClick={() => openAi(true)}>
            <span>{t('home.tileConnect')}</span>
            <span className="home-capsule-btn__arrow" aria-hidden="true">→</span>
          </button>
        </div>
      </motion.section>
      <motion.section className="home-blog home-editorial" {...reveal} aria-labelledby="blog-title">
        <div className="home-blog__intro">
          <span className="v-eyebrow">BLOG</span>
          <h2 className="v-h2" id="blog-title">
            <RevealText text={t('homeEditorial.blogTitleLine1')} />
            <br />
            <RevealText text={t('homeEditorial.blogTitleLine2')} />
          </h2>
          <p className="home-blog__sub">{t('homeEditorial.blogSub')}</p>
          <Link to="/catalog" className="v-btn home-capsule-btn home-blog__cta">
            <span>{t('homeEditorial.viewAll')}</span>
            <span className="home-capsule-btn__arrow" aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="home-blog__cards">
          {blogArticles.map((article, i) => (
            <article className="home-blog__card" key={i}>
              <Link to={article.href}>
                <div className="editorial-media">
                  <img src={article.image} alt={article.title} loading="lazy" />
                  <span className="home-blog__arrow" aria-hidden="true">→</span>
                  <div className="home-blog__card-meta">
                    <span className="home-blog__date">{article.date}</span>
                    <h3 className="home-blog__title">{article.title}</h3>
                  </div>
                </div>
              </Link>
            </article>
          ))}
        </div>
      </motion.section>
    </>
  );
}

export function HomeFaq() {
  const { t } = useTranslation();
  return (
    <motion.section className="home-faq home-editorial" {...reveal} aria-labelledby="faq-title">
      <div><span className="v-eyebrow">FAQ</span><h2 className="v-h2" id="faq-title"><RevealText text={t('homeEditorial.faqTitle')} /></h2><p>{t('homeEditorial.faqSub')}</p></div>
      <div>{['advice', 'compare', 'tco', 'drive', 'consultant'].map((key) => <Accordion key={key} title={t(`homeEditorial.faq.${key}.question`)}><p>{t(`homeEditorial.faq.${key}.answer`)}</p></Accordion>)}</div>
    </motion.section>
  );
}

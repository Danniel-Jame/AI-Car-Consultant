import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { Accordion } from '../ui/Accordion';
import { fadeUp } from '../../lib/motion';
import { useAppStore } from '../../store/useAppStore';
import './HomeSections.css';
import { RevealText } from './RevealText';
import { useAsync } from 'react-use';
import { getVariant } from '../../api/catalogApi';

/** Optional editorial media stays empty until approved project assets exist. */
const homeEditorialMedia: {
  testimonials: Array<{ image: string; quote: string; name: string; detail: string }>;
  team: Array<{ image: string | null; name: string | null; role: string | null }>;
  blog: Array<{ image: string | null; title: string | null; href: string | null }>;
} = {
  testimonials: [],
  team: [{ image: null, name: null, role: null }, { image: null, name: null, role: null }],
  blog: [{ image: null, title: null, href: null }, { image: null, title: null, href: null }],
};

function ImageSlot({ src, className = '' }: { src?: string | null; className?: string }) {
  const { t } = useTranslation();
  return (
    <div className={`editorial-media ${className}`}>
      {src ? <img src={src} alt="" loading="lazy" /> : <span>{t('homeEditorial.imagePending')}</span>}
    </div>
  );
}

const reveal = { variants: fadeUp, initial: 'hidden', whileInView: 'show', viewport: { once: true, amount: 0.15 } } as const;

export function Testimonials() {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const reviews = homeEditorialMedia.testimonials;
  const review = reviews[index];
  const change = (direction: number) => setIndex((i) => (i + direction + reviews.length) % reviews.length);
  return (
    <motion.section className="home-testimonials home-editorial" {...reveal} aria-labelledby="testimonials-title">
      <header className="home-featured__head">
        <div><span className="v-eyebrow">{t('homeEditorial.testimonials')}</span><h2 className="v-h2" id="testimonials-title"><RevealText text={t('homeEditorial.reviewsTitle')} /></h2></div>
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
            {review ? <><blockquote>{review.quote}</blockquote><p>{review.name} — {review.detail}</p></> : <><p className="home-testimonials__pending">{t('homeEditorial.pending')}</p><p>{t('homeEditorial.reviewsPending')}</p></>}
          </div>
        </div>
        <div className="home-testimonials__facts">
          <div className="home-testimonials__fact"><strong>{t('homeEditorial.pending')}</strong><span>{t('homeEditorial.experience')}</span></div>
          <div className="home-testimonials__fact"><strong>{t('homeEditorial.pending')}</strong><span>{t('homeEditorial.owners')}</span></div>
          <div className="home-testimonials__rating"><span>{t('homeEditorial.rating')}</span><p>{t('homeEditorial.pending')}</p></div>
        </div>
      </div>
    </motion.section>
  );
}

export function TeamAndBlog() {
  const { t } = useTranslation();
  const blogTitle = t('homeEditorial.blogTitle');
  const blogWords = blogTitle.split(' ');
  const blogTitleLead = blogWords.slice(0, -2).join(' ');
  const blogTitleTail = blogWords.slice(-2).join(' ');
  const openAi = useAppStore((s) => s.toggleAiDrawer);
  const editorial = useAsync(async () => {
    const details = await Promise.all([getVariant('vf7_plus'), getVariant('vf8_eco')]);
    return details.map((v) => ({ image: v.assets.find((a) => a.asset_type === 'VEHICLE_INTERIOR')?.url ?? null, title: `${v.name} — Nội thất`, href: `/vehicles/${v.vehicle_id}?variant=${encodeURIComponent(v.id)}` }));
  }, []);
  const articles = editorial.value ?? homeEditorialMedia.blog;
  return (
    <>
      <motion.section className="home-team home-editorial" {...reveal} aria-labelledby="team-title">
        <div className="home-team__cards">
          {homeEditorialMedia.team.map((member, i) => <article className="home-team__card" key={i}>
            <ImageSlot src={member.image} />
            <div><h3>{member.name ?? t('homeEditorial.pending')}</h3><p>{member.role ?? t('homeEditorial.teamProfile')}</p></div>
          </article>)}
        </div>
        <div className="home-team__intro"><span className="v-eyebrow">{t('homeEditorial.team')}</span><h2 className="v-h2" id="team-title"><RevealText text={t('homeEditorial.teamTitle')} /></h2><p>{t('homeEditorial.teamSub')}</p><button className="v-btn" type="button" onClick={() => openAi(true)}>{t('home.tileConnect')}<span className="v-btn__arrow" aria-hidden="true">→</span></button></div>
      </motion.section>
      <motion.section className="home-blog home-editorial" {...reveal} aria-labelledby="blog-title">
        <div className="home-blog__intro"><span className="v-eyebrow">Blog</span><h2 className="v-h2" id="blog-title"><RevealText text={blogTitleLead} /><br /><RevealText text={blogTitleTail} /></h2><p>{t('homeEditorial.blogSub')}</p><span className="home-blog__status">{t('homeEditorial.pending')}</span></div>
        <div className="home-blog__cards">{articles.map((article, i) => <article className="home-blog__card" key={i}>
          {article.href ? <Link to={article.href}><ImageSlot src={article.image} /><span className="home-blog__arrow" aria-hidden="true">→</span></Link> : <ImageSlot src={article.image} />}
          <p>{article.image ? 'Trải nghiệm xe' : t('homeEditorial.pending')}</p><h3>{article.title ?? t('homeEditorial.articlePending')}</h3>
        </article>)}</div>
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

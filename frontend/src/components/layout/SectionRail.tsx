import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAppStore } from '../../store/useAppStore';
import { scrollToSection } from '../../lib/sectionPager';
import './SectionRail.css';

export interface RailSection { label: string; selector: string }

/**
 * Right-edge section rail: dot buttons only; a label appears for the hovered or focused dot.
 * Sections are CSS selectors, and only those present on the page are shown.
 */
export function SectionRail({ sections, label = 'Các phần của trang' }: { sections: RailSection[]; label?: string }) {
  const [present, setPresent] = useState<Array<RailSection & { element: HTMLElement }>>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  // The rail lives on <body>, above the app's isolated stacking context: step aside while chat is open.
  const chatOpen = useAppStore((s) => s.isAiDrawerOpen);
  const reduceMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const key = sections.map((s) => s.selector).join('|');

  // Sections render asynchronously (data, lazy media), so resolve them more than once.
  useEffect(() => {
    const resolve = () => setPresent(sections.flatMap((s) => {
      const element = document.querySelector<HTMLElement>(s.selector);
      return element ? [{ ...s, element }] : [];
    }));
    resolve();
    const timers = [250, 1000, 2500].map((delay) => window.setTimeout(resolve, delay));
    return () => timers.forEach(window.clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (present.length === 0) return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const index = present.findIndex((s) => s.element === entry.target);
        if (index !== -1) setActiveIndex(index);
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    present.forEach((s) => observer.observe(s.element));
    return () => observer.disconnect();
  }, [present]);

  useEffect(() => {
    const onScroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      setVisible(window.scrollY > 120);
      if (total > 0 && window.scrollY >= total - 80 && present.length > 0) setActiveIndex(present.length - 1);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [present]);

  if (present.length <= 1) return null;

  return createPortal(
    <nav className="vrail" aria-label={label} data-visible={visible && !chatOpen}>
      <ol>
        {present.map((section, index) => (
          <li key={section.selector}>
            <button
              type="button"
              className={`vrail__item${index === activeIndex ? ' is-active' : ''}`}
              aria-current={index === activeIndex ? 'location' : undefined}
              onClick={() => scrollToSection(section.element, reduceMotion ? 'instant' : 'smooth')}
            >
              <span className="vrail__label">{section.label}</span>
              <span className="vrail__tick" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
    </nav>,
    document.body,
  );
}

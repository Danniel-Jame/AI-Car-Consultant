/**
 * Section pager for screen-sized detail pages: one wheel gesture moves to the
 * next or previous direct child of `root`, like turning a page.
 *
 * Native scrolling is kept for touch, keyboard, reduced motion, narrow
 * screens, sections taller than the screen (until their edge is reached),
 * inner scroll areas, and everything after the last section (footer).
 * A page turn never moves further than one screen, so no content is skipped.
 */
import { useEffect, type RefObject } from 'react';

const PAGER_MEDIA = '(min-width: 810px) and (prefers-reduced-motion: no-preference) and (pointer: fine)';
/** One gesture (incl. trackpad inertia) turns one page; capped so slow scrolls never stall. */
const LOCK_MS = 850;
const LOCK_MAX_MS = 1400;
/** Sub-pixel zoom rounding and header borders: treat a few pixels as aligned. */
const EDGE_PX = 12;

function headerBottom(): number {
  return document.querySelector('.v-header')?.getBoundingClientRect().bottom ?? 0;
}

/** Viewport box without the section's own entrance translate (fadeUp moves it 16px). */
function layoutBox(el: HTMLElement): { top: number; bottom: number; height: number } {
  const rect = el.getBoundingClientRect();
  const transform = getComputedStyle(el).transform;
  const scale = el.offsetHeight ? rect.height / el.offsetHeight : 1;
  const dy = transform && transform !== 'none' ? new DOMMatrixReadOnly(transform).m42 * scale : 0;
  return { top: rect.top - dy, bottom: rect.bottom - dy, height: rect.height };
}

/** True when an overflow container under the pointer can still scroll in this direction. */
function scrollsInside(target: EventTarget | null, root: HTMLElement, dy: number): boolean {
  let el = target instanceof Element ? target : null;
  while (el && el !== root) {
    if (el instanceof HTMLElement && el.scrollHeight > el.clientHeight + 1) {
      const overflowY = getComputedStyle(el).overflowY;
      if (overflowY === 'auto' || overflowY === 'scroll') {
        const canMove = dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0;
        if (canMove) return true;
      }
    }
    el = el.parentElement;
  }
  return false;
}

/** Pages decide what counts as a section; by default it is every visible direct child of `root`. */
export type SectionPicker = (root: HTMLElement) => HTMLElement[];

const directChildren: SectionPicker = (root) => Array.from(root.children).filter(
  (el): el is HTMLElement => el instanceof HTMLElement && el.offsetHeight > 0,
);

export function useSectionPager(rootRef: RefObject<HTMLElement | null>, enabled = true, pick: SectionPicker = directChildren) {
  useEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root) return;
    const media = window.matchMedia(PAGER_MEDIA);
    let lockStart = 0;
    let lockUntil = 0;

    const onWheel = (event: WheelEvent) => {
      if (!media.matches || event.ctrlKey || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
      if (!(event.target instanceof Node) || !root.contains(event.target)) return;
      const now = performance.now();
      if (now < lockUntil) {
        event.preventDefault();
        lockUntil = Math.min(lockStart + LOCK_MAX_MS, Math.max(lockUntil, now + 160));
        return;
      }
      if (Math.abs(event.deltaY) < 2 || scrollsInside(event.target, root, event.deltaY)) return;

      const sections = pick(root);
      const top = headerBottom();
      const viewport = window.innerHeight;
      const index = sections.findIndex((s) => layoutBox(s).bottom > top + EDGE_PX);
      if (index < 0) return;
      const current = layoutBox(sections[index]);
      const tallerThanScreen = current.height > viewport - top + EDGE_PX;

      let targetY: number | null = null;
      if (event.deltaY > 0) {
        const next = sections[index + 1];
        if (!next) return;
        const nextTop = layoutBox(next).top;
        // Never skip unread content: turn the page only once everything above the next
        // section is on screen (a long form or table scrolls natively until then).
        if (nextTop > viewport + EDGE_PX) return;
        targetY = window.scrollY + nextTop - top;
      } else if (current.top < top - EDGE_PX) {
        if (tallerThanScreen) return;
        targetY = window.scrollY + current.top - top;
      } else {
        const prev = sections[index - 1];
        if (!prev) return;
        const box = layoutBox(prev);
        targetY = index === 1 ? 0 : window.scrollY + (box.height > viewport - top + EDGE_PX ? box.bottom - viewport : box.top - top);
        // Same rule upwards: a jump longer than one screen would pass over content unseen.
        if (window.scrollY - targetY > viewport - top + EDGE_PX) return;
      }

      event.preventDefault();
      lockStart = now;
      lockUntil = now + LOCK_MS;
      window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, [rootRef, enabled, pick]);
}

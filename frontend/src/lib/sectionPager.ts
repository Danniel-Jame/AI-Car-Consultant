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
/** Wheel/trackpad scrolls that stop this close to a section edge are pulled onto it. */
const SETTLE_PX = 56;
const SETTLE_AFTER_WHEEL_MS = 1500;
/** Scrolling down that stops with a screen-sized section showing this much of the screen finishes onto it. */
const CLAIM_SHARE = 0.35;

function headerBottom(): number {
  return document.querySelector('.v-header')?.getBoundingClientRect().bottom ?? 0;
}

/**
 * Viewport box without entrance translates: fadeUp slides a section (and sometimes its page
 * wrapper) in by 16px, so the vertical translation of the element and its ancestors is removed.
 */
function layoutBox(el: HTMLElement): { top: number; bottom: number; height: number } {
  const rect = el.getBoundingClientRect();
  // CSS px -> screen px (base.css zooms <body>); translates are in CSS px.
  const scale = el.offsetHeight ? rect.height / el.offsetHeight : 1;
  let dy = 0;
  for (let node: HTMLElement | null = el; node && node !== document.body; node = node.parentElement) {
    const transform = getComputedStyle(node).transform;
    if (transform && transform !== 'none') dy += new DOMMatrixReadOnly(transform).m42 * scale;
  }
  return { top: rect.top - dy, bottom: rect.bottom - dy, height: rect.height };
}

/**
 * Bring `el` to the top of the screen, just under the header, the way a page turn does.
 * Uses the layout box (an entrance animation may still be sliding the section in, and a
 * transformed target would end the scroll that many pixels off once the animation settles).
 */
export function scrollToSection(el: HTMLElement, behavior: ScrollBehavior = 'smooth'): void {
  const top = window.scrollY + layoutBox(el).top - headerBottom();
  window.scrollTo({ top: Math.max(0, Math.round(top)), behavior });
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
    let lastWheel = 0;
    let lastDirection = 0;
    let turning = false;

    const onWheel = (event: WheelEvent) => {
      if (!media.matches || event.ctrlKey || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
      if (!(event.target instanceof Node) || !root.contains(event.target)) return;
      const now = performance.now();
      lastWheel = now;
      lastDirection = Math.sign(event.deltaY);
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
      if (event.deltaY > 0 && current.top > top + EDGE_PX && current.top < viewport) {
        // The section starts below the header (a gap or margin is on top): align it first.
        targetY = window.scrollY + current.top - top;
      } else if (event.deltaY > 0) {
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
      turning = true;
      window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
    };

    // A page turn can be cut short (trackpad inertia, a late wheel tick, images settling); when a
    // wheel scroll stops a little off a screen-sized section, finish the alignment.
    const onScrollEnd = () => {
      const wasTurning = turning;
      turning = false;
      if (!media.matches || performance.now() - lastWheel > SETTLE_AFTER_WHEEL_MS) return;
      // Inertia still arriving after the turn: keep the lock briefly so it cannot start another.
      if (wasTurning) lockUntil = Math.max(lockUntil, performance.now() + 120);
      const sections = pick(root);
      const top = headerBottom();
      const viewport = window.innerHeight;
      // Going down and a screen-sized section already fills a good part of the screen (e.g. the
      // closing poster after a trackpad fling): finish onto it. Everything passed was on screen.
      if (lastDirection > 0) {
        const claimed = sections.find((section) => {
          const box = layoutBox(section);
          return box.height <= viewport - top + EDGE_PX && box.top > top + SETTLE_PX
            && box.top < viewport - (viewport - top) * CLAIM_SHARE;
        });
        if (claimed) {
          window.scrollTo({ top: Math.max(0, window.scrollY + layoutBox(claimed).top - top), behavior: 'smooth' });
          return;
        }
      }
      let best: { delta: number; height: number; last: boolean } | null = null;
      sections.forEach((section, i) => {
        const box = layoutBox(section);
        const delta = box.top - top;
        if (!best || Math.abs(delta) < Math.abs(best.delta)) best = { delta, height: box.height, last: i === sections.length - 1 };
      });
      if (!best) return;
      const { delta, height, last } = best as { delta: number; height: number; last: boolean };
      if (Math.abs(delta) <= 1.5 || Math.abs(delta) > SETTLE_PX) return;
      // Sections taller than the screen scroll freely; below the last one the footer does too.
      if (height > viewport - top + EDGE_PX || (last && delta < 0)) return;
      window.scrollTo({ top: Math.max(0, window.scrollY + delta), behavior: 'smooth' });
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('scrollend', onScrollEnd);
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('scrollend', onScrollEnd);
    };
  }, [rootRef, enabled, pick]);
}

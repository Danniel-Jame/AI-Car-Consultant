/**
 * ScrollToTop — central route scroll restoration.
 *
 * Rules:
 * - pathname change → always start at top (hash anchors excluded);
 * - same-pathname search change → scroll only when the selection keys that
 *   represent a NEW view change (`ids`, `variants`, `variant`), e.g. pressing
 *   "So sánh" in the picker modal (`/compare` → `/compare?ids=a,b`) or a
 *   Detail → Compare transfer. Catalog filter keys (body_type, max_price,
 *   seat_count, min_range_km, features, sort, ...) never force a scroll.
 * - browser back/forward follows the same rule (pathname change → top).
 */
import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

const SCROLL_KEYS = ['ids', 'variants', 'variant'] as const;

function scrollSignature(search: string): string {
  const params = new URLSearchParams(search);
  return SCROLL_KEYS.map((k) => `${k}=${params.get(k) ?? ''}`).join('&');
}

export function scrollPageToTop() {
  try {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  } catch {
    // non-browser or locked history — ignore
  }
  // 'instant' overrides the global `scroll-behavior: smooth`; the direct
  // assignments are fallbacks for engines ignoring the option.
  try {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  } catch {
    window.scrollTo(0, 0);
  }
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

export function ScrollToTop() {
  const { pathname, search, hash } = useLocation();
  const sig = scrollSignature(search);
  const prev = useRef({ pathname, sig });
  useLayoutEffect(() => {
    if (hash) {
      prev.current = { pathname, sig };
      return;
    }
    const pathChanged = prev.current.pathname !== pathname;
    const viewChanged = prev.current.sig !== sig;
    prev.current = { pathname, sig };
    if (!pathChanged && !viewChanged) return;
    scrollPageToTop();
    // Second pass after paint beats late image/layout shifts pushing
    // the viewport off the top on heavy showroom pages.
    const raf = requestAnimationFrame(() => scrollPageToTop());
    return () => cancelAnimationFrame(raf);
  }, [pathname, sig, hash]);
  return null;
}

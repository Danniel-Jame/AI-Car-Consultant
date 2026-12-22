/**
 * Play-once cinematic clips (Higgsfield reveals). Each clip is a reveal that
 * ends on its hero frame, so it plays a single time and holds the last frame
 * instead of looping back to darkness. Reduced motion shows that last frame
 * without playback.
 */
import { useCallback, useRef } from 'react';

const END_HOLD_S = 0.05;

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function showLastFrame(video: HTMLVideoElement) {
  const seek = () => {
    if (Number.isFinite(video.duration)) video.currentTime = Math.max(0, video.duration - END_HOLD_S);
  };
  if (video.readyState >= 1) seek();
  else video.addEventListener('loadedmetadata', seek, { once: true });
}

/** Ref callback for a muted reveal clip; `whenVisible` waits until half of it is on screen. */
export function useCinematicVideo(whenVisible = false) {
  const cleanup = useRef<(() => void) | null>(null);
  return useCallback((video: HTMLVideoElement | null) => {
    cleanup.current?.();
    cleanup.current = null;
    if (!video) return;
    video.muted = true;
    if (prefersReducedMotion()) {
      showLastFrame(video);
      return;
    }
    const play = () => { video.play().catch(() => showLastFrame(video)); };
    if (!whenVisible) {
      play();
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      play();
    }, { threshold: 0.5 });
    observer.observe(video);
    cleanup.current = () => observer.disconnect();
  }, [whenVisible]);
}

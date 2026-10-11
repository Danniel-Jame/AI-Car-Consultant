/** Shared chrome for public + customer pages. */
import { useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { TestDriveBanner } from '../components/layout/TestDriveBanner';
import { TopBar } from '../components/layout/TopBar';
import { SiteFooter } from '../components/layout/SiteFooter';
import { FloatingChat } from '../components/ai/FloatingChat';
import { useAppStore } from '../store/useAppStore';
import { useSectionPager, type SectionPicker } from '../lib/sectionPager';

/**
 * Wheel paging for every other public page: the page's top-level blocks plus the booking banner.
 * Blocks under ~45% of the screen (page headings, short notes) are stepped over, not stopped at.
 */
const pageBlocks: SectionPicker = (app) => {
  const page = app.querySelector<HTMLElement>(':scope > main > *');
  const blocks = [...(page ? Array.from(page.children) : []), app.querySelector(':scope > .public-booking')]
    .filter((el): el is HTMLElement => el instanceof HTMLElement && el.offsetHeight > 0);
  const tallEnough = blocks.filter((el) => el.getBoundingClientRect().height >= window.innerHeight * 0.45);
  return tallEnough.length > 1 ? tallEnough : [];
};

export function PublicLayout() {
  const { pathname } = useLocation();
  const conversationVersion = useAppStore((s) => s.conversationVersion);
  const appRef = useRef<HTMLDivElement>(null);
  // Home and vehicle detail run their own pager over full-screen sections.
  // Compare is a long reading table: paging would jump past its detail rows.
  const pagerOff = pathname === '/' || pathname.startsWith('/vehicles/') || pathname.startsWith('/compare');
  useSectionPager(appRef, !pagerOff, pageBlocks);
  return (
    <div className="app" ref={appRef}>
      <TopBar />
      <main className="shell">
        <Outlet />
      </main>
      {pathname !== '/' && !pathname.startsWith('/vehicles/') && <div className="public-booking"><TestDriveBanner /></div>}
      <SiteFooter />
      <FloatingChat key={conversationVersion} />
    </div>
  );
}

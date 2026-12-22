/** Shared chrome for public + customer pages. */
import { useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { TestDriveBanner } from '../components/layout/TestDriveBanner';
import { TopBar } from '../components/layout/TopBar';
import { SiteFooter } from '../components/layout/SiteFooter';
import { FloatingChat } from '../components/ai/FloatingChat';
import { CopilotProvider } from '../components/ai/CopilotProvider';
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

/**
 * Compare reads as one long table: it scrolls natively, and only the closing booking poster is
 * a page stop, so the last wheel turn lands it full screen instead of half in view.
 */
const compareBlocks: SectionPicker = (app) => {
  const page = app.querySelector<HTMLElement>(':scope > main');
  const poster = app.querySelector<HTMLElement>(':scope > .public-booking');
  return page && poster && page.offsetHeight > 0 && poster.offsetHeight > 0 ? [page, poster] : [];
};

export function PublicLayout() {
  const { pathname } = useLocation();
  const conversationVersion = useAppStore((s) => s.conversationVersion);
  const appRef = useRef<HTMLDivElement>(null);
  // Home and vehicle detail run their own pager over full-screen sections.
  // Compare is a long reading table: only its closing poster is a page stop (compareBlocks).
  // Full-screen surfaces (sign-in, chat) carry no booking banner or footer.
  const immersive = pathname === '/chat' || pathname === '/login' || pathname === '/register';
  const isCompare = pathname.startsWith('/compare');
  const pagerOff = immersive || pathname === '/' || pathname.startsWith('/vehicles/');
  useSectionPager(appRef, !pagerOff, isCompare ? compareBlocks : pageBlocks);
  return (
    // Remount the copilot on owner/conversation switches so no state leaks across accounts.
    <CopilotProvider key={conversationVersion}>
      <div className={`app${immersive ? ' app--immersive' : ''}`} ref={appRef}>
        <TopBar />
        <main className="shell">
          <Outlet />
        </main>
        {!immersive && pathname !== '/' && !pathname.startsWith('/vehicles/') && <div className="public-booking"><TestDriveBanner /></div>}
        {!immersive && <SiteFooter />}
        <FloatingChat />
      </div>
    </CopilotProvider>
  );
}

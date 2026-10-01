/** Shared chrome for public + customer pages. */
import { Outlet, useLocation } from 'react-router-dom';
import { TestDriveBanner } from '../components/layout/TestDriveBanner';
import { TopBar } from '../components/layout/TopBar';
import { SiteFooter } from '../components/layout/SiteFooter';
import { FloatingChat } from '../components/ai/FloatingChat';
import { useAppStore } from '../store/useAppStore';

export function PublicLayout() {
  const { pathname } = useLocation();
  const conversationVersion = useAppStore((s) => s.conversationVersion);
  return (
    <div className="app">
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

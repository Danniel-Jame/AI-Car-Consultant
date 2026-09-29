/** Shared chrome for public + customer pages. */
import { Outlet } from 'react-router-dom';
import { TopBar } from '../components/layout/TopBar';
import { FloatingChat } from '../components/ai/FloatingChat';

export function PublicLayout() {
  return (
    <div className="app">
      <TopBar />
      <main className="shell">
        <Outlet />
      </main>
      <FloatingChat />
    </div>
  );
}

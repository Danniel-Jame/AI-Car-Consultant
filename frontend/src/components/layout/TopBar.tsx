/**
 * V SHOWROOM header — sticky navigation with a model mega menu (grouped
 * models in signature paint + customer tools, after the maker's own site),
 * a full-site menu sheet, and an account menu. Every popover closes on an
 * outside click, Escape, or navigation.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useScroll } from 'framer-motion';
import { useAsync } from 'react-use';
import { useAuthStore } from '../../store/authStore';
import { listVehicles } from '../../api/catalogApi';
import { catalogImageFor } from '../../lib/media';
import { formatPriceVnd } from '../../lib/format';
import { IconButton } from '../ui/IconButton';
import { LanguageSwitcher } from '../../i18n/LanguageSwitcher';
import { BrandLogo } from './BrandLogo';
import type { VehicleSummary } from '../../types/api';
import './TopBar.css';

type GroupKey = 'all' | 'city' | 'suv' | 'family' | 'luxury';
/** Model lines, as on the maker's site: pick a line, then "Xem tất cả" opens that line in the catalog. */
const GROUPS: Array<{ key: GroupKey; label: string; hint: string; all: string }> = [
  { key: 'all', label: 'Tất cả mẫu xe', hint: 'Toàn bộ dòng xe điện', all: '/catalog' },
  { key: 'city', label: 'Xe đô thị cỡ nhỏ', hint: 'Gọn, linh hoạt trong phố', all: '/catalog?body_type=MiniCar' },
  { key: 'suv', label: 'SUV & Crossover', hint: 'Gia đình, đường dài', all: '/catalog?body_type=SUV' },
  { key: 'family', label: 'MPV, bán tải & thương mại', hint: '7 chỗ, chở hàng, dịch vụ', all: '/catalog?body_type=MPV,Pickup,Van' },
  { key: 'luxury', label: 'Lạc Hồng', hint: 'Dòng xe sang chủ tịch', all: `/catalog?q=${encodeURIComponent('Lạc Hồng')}` },
];

/** The model menu shows two rows of five; more models page sideways. */
const MEGA_PAGE_SIZE = 10;

function groupOf(v: Pick<VehicleSummary, 'id' | 'body_type'>): Exclude<GroupKey, 'all'> {
  if (v.id.startsWith('lac_hong')) return 'luxury';
  if (v.body_type === 'MiniCar') return 'city';
  if (v.body_type === 'MPV' || v.body_type === 'Van' || v.body_type === 'Pickup') return 'family';
  return 'suv';
}

const TOOLS = [
  { to: '/compare', label: 'So sánh xe', icon: 'M4 6h7v12H4zM13 6h7v12h-7z' },
  { to: '/test-drive', label: 'Đăng ký lái thử', icon: 'M5 17h14M5 17l1.5-5h11L19 17M7.5 12 9 8h6l1.5 4' },
  { to: '/tco', label: 'Dự toán lăn bánh & chi phí', icon: 'M5 4h14v16H5zM8 8h8M8 12h3M13 12h3M8 16h3M13 16h3' },
  { to: '/recommendations', label: 'Gợi ý xe cho bạn', icon: 'M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z' },
  { to: '/chat', label: 'Trò chuyện với trợ lý AI', icon: 'M4 5h16v11H8l-4 4z' },
];

function ToolIcon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/** Close a popover on pointer-down outside `ref` or on Escape. */
function useDismiss(open: boolean, close: () => void, refs: Array<React.RefObject<HTMLElement | null>>) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (refs.some((r) => r.current?.contains(e.target as Node))) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
}

export const TopBar = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const { pathname } = location;
  const NAV_ITEMS = [
    { to: '/compare', label: t('nav.compare') },
    { to: '/tco', label: t('nav.tco') },
    { to: '/recommendations', label: t('nav.recs') },
    { to: '/chat', label: t('nav.ai') },
  ];
  const { user, logout } = useAuthStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [group, setGroupState] = useState<GroupKey>('all');
  const [megaPage, setMegaPage] = useState(0);
  const setGroup = (key: GroupKey) => {
    setGroupState(key);
    setMegaPage(0);
  };
  const [scrolled, setScrolled] = useState(false);
  const { scrollY } = useScroll();
  const accountRef = useRef<HTMLDivElement>(null);
  const megaRef = useRef<HTMLDivElement>(null);
  const megaBtnRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);

  // Model list loads only once a menu needs it.
  const wantModels = megaOpen || sheetOpen;
  const catalog = useAsync(async () => (wantModels ? listVehicles({ page_size: 100, include_inactive: true }) : null), [wantModels]);
  const models = useMemo(() => {
    if (!catalog.value) return [];
    // Cheapest first, models without a price (announced) last — as a price ladder.
    const from = (v: VehicleSummary) => Math.min(...v.variants.map((x) => x.price_vnd).filter((p): p is number => typeof p === 'number' && p > 0), Number.MAX_SAFE_INTEGER);
    return catalog.value.items
      .filter((v) => v.id !== 'vinbus' && v.lifecycle_status !== 'DISCONTINUED')
      .sort((a, b) => from(a) - from(b) || a.name.localeCompare(b.name, 'vi'));
  }, [catalog.value]);
  const shown = useMemo(() => models.filter((v) => group === 'all' || groupOf(v) === group), [models, group]);
  const counts = useMemo(() => {
    const out: Record<GroupKey, number> = { all: models.length, city: 0, suv: 0, family: 0, luxury: 0 };
    for (const v of models) out[groupOf(v)] += 1;
    return out;
  }, [models]);
  const activeGroup = GROUPS.find((g) => g.key === group) ?? GROUPS[0];
  const pageCount = Math.max(1, Math.ceil(shown.length / MEGA_PAGE_SIZE));
  const page = Math.min(megaPage, pageCount - 1);
  const pageItems = shown.slice(page * MEGA_PAGE_SIZE, (page + 1) * MEGA_PAGE_SIZE);
  const currentVehicleId = pathname.startsWith('/vehicles/') ? decodeURIComponent(pathname.split('/')[2] ?? '') : null;

  const closeAll = () => {
    setMenuOpen(false);
    setMegaOpen(false);
    setSheetOpen(false);
  };
  /** Every menu link closes the menus, also when it points at the page already open. */
  const follow = (to: string) => () => {
    closeAll();
    if (to === pathname || to === pathname + location.search) window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const openMega = () => setMegaOpen((v) => !v);
  // Open on the line of the model being viewed (models load with the first open).
  useEffect(() => {
    if (!(megaOpen || sheetOpen) || !currentVehicleId) return;
    const current = models.find((v) => v.id === currentVehicleId);
    if (!current) return;
    const key = groupOf(current);
    setGroupState(key);
    const index = models.filter((v) => groupOf(v) === key).findIndex((v) => v.id === current.id);
    setMegaPage(Math.max(0, Math.floor(index / MEGA_PAGE_SIZE)));
  }, [megaOpen, sheetOpen, currentVehicleId, models]);

  useEffect(() => {
    const unsub = scrollY.on('change', (v) => setScrolled(v > 12));
    return () => unsub();
  }, [scrollY]);

  // Any navigation (path or query) closes every popover.
  useEffect(() => {
    setMenuOpen(false);
    setMegaOpen(false);
    setSheetOpen(false);
  }, [location.key]);

  useDismiss(menuOpen, () => setMenuOpen(false), [accountRef]);
  useDismiss(megaOpen, () => setMegaOpen(false), [megaRef, megaBtnRef]);
  useDismiss(sheetOpen, () => setSheetOpen(false), [sheetRef, burgerRef]);

  const isStaff = user?.role === 'consultant' || user?.role === 'admin';

  return (
    <header className={`v-header${scrolled || megaOpen ? ' is-scrolled' : ''}${megaOpen ? ' is-mega' : ''}`}>
      <div className="v-header__inner">
        <Link to="/" className="v-header__brand" aria-label={t('nav.home')}>
          <BrandLogo size={38} />
        </Link>

        <nav className="v-header__nav" aria-label={t('nav.mainNav')}>
          <button
            ref={megaBtnRef}
            type="button"
            className={`v-header__link v-header__link--mega${megaOpen || pathname.startsWith('/catalog') || pathname.startsWith('/vehicles') ? ' is-active' : ''}`}
            aria-expanded={megaOpen}
            aria-controls="v-mega"
            onClick={openMega}
          >
            {t('nav.models', { defaultValue: 'Mẫu xe' })}
            <svg className="v-header__caret" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => `v-header__link${isActive ? ' is-active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="v-header__actions">
          <Link to="/test-drive" className="v-btn v-header__cta">
            {t('home.bookTest')}
            <span className="v-btn__arrow" aria-hidden="true">→</span>
          </Link>
          <LanguageSwitcher compact />
          {user ? (
            <div className="v-header__account" ref={accountRef}>
              <IconButton
                variant="solid"
                size="md"
                label={menuOpen ? t('nav.closeAccount') : t('nav.openAccount')}
                onClick={() => setMenuOpen((v) => !v)}
              >
                <span style={{ fontWeight: 700, fontSize: 13 }}>
                  {(user.full_name || user.username).slice(0, 1).toUpperCase()}
                </span>
              </IconButton>
              {menuOpen && (
                <div className="v-header__menu" role="menu">
                  <span className="v-header__menu-user">
                    <strong>{user.full_name || user.username}</strong>
                    {user.full_name && <small>{user.email ?? user.username}</small>}
                  </span>
                  {isStaff && (
                    <Link to="/staff" role="menuitem" onClick={follow('/staff')}>Cổng nhân viên</Link>
                  )}
                  {user.role === 'customer' && (
                    <>
                      <Link to="/my-leads" role="menuitem" onClick={follow('/my-leads')}>{t('nav.myLeads')}</Link>
                      <Link to="/profile" role="menuitem" onClick={follow('/profile')}>{t('nav.profile')}</Link>
                      <Link to="/chat" role="menuitem" onClick={follow('/chat')}>{t('nav.ai')}</Link>
                    </>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      logout();
                      setMenuOpen(false);
                    }}
                  >
                    {t('common.logout')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="v-pillbtn">
              {t('common.login')}
            </Link>
          )}
          <button
            ref={burgerRef}
            type="button"
            className={`v-header__burger${sheetOpen ? ' is-open' : ''}`}
            aria-label={sheetOpen ? t('nav.closeMenu') : t('nav.openMenu')}
            aria-expanded={sheetOpen}
            onClick={() => setSheetOpen((v) => !v)}
          >
            <span aria-hidden="true" />
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </button>
        </div>
      </div>

      {megaOpen && <div className="v-mega-backdrop" aria-hidden="true" />}
      {megaOpen && (
        <div className="v-mega" id="v-mega" ref={megaRef} role="dialog" aria-labelledby="v-mega-title">
          <div className="v-mega__inner">
            <aside className="v-mega__side">
              <ul className="v-mega__groups" aria-label="Dòng xe">
                {GROUPS.map((g) => (
                  <li key={g.key}>
                    <button type="button" aria-pressed={group === g.key} onClick={() => setGroup(g.key)}>
                      <span><strong>{g.label}</strong><small>{g.hint}</small></span>
                      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                  </li>
                ))}
              </ul>
              <span className="v-mega__label">Công cụ hỗ trợ khách hàng</span>
              <ul className="v-mega__tools">
                {TOOLS.map((tool) => (
                  <li key={tool.to}><Link to={tool.to} onClick={follow(tool.to)}><ToolIcon d={tool.icon} />{tool.label}</Link></li>
                ))}
              </ul>
            </aside>
            <div className="v-mega__main">
              <div className="v-mega__head">
                <div>
                  <h2 id="v-mega-title">{activeGroup.label}</h2>
                  {models.length > 0 && <p>{counts[activeGroup.key]} mẫu xe</p>}
                </div>
                <div className="v-mega__head-actions">
                  <Link to={activeGroup.all} className="v-mega__all" onClick={follow(activeGroup.all)}>
                    Xem tất cả
                    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </Link>
                  <button type="button" className="v-mega__close" onClick={() => setMegaOpen(false)} aria-label="Đóng menu mẫu xe">
                    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
                  </button>
                </div>
              </div>
              {catalog.loading && models.length === 0 ? (
                <p className="v-mega__empty">Đang tải mẫu xe…</p>
              ) : (
                <ul className="v-mega__grid" key={`${group}-${page}`}>
                  {pageItems.map((v) => {
                    const prices = v.variants.map((x) => x.price_vnd).filter((p): p is number => typeof p === 'number' && p > 0);
                    const seats = Math.max(0, ...v.variants.map((x) => x.seat_count ?? 0));
                    const img = catalogImageFor(v.id, v.primary_image_url);
                    const to = `/vehicles/${v.id}`;
                    return (
                      <li key={v.id}>
                        <Link to={to} className="v-mega__card" aria-current={v.id === currentVehicleId ? 'page' : undefined} onClick={follow(to)}>
                          <span className={`v-mega__img${v.id.startsWith('lac_hong') ? ' v-mega__img--photo' : ''}`}>{img && <img src={img} alt="" loading="lazy" decoding="async" />}</span>
                          <strong>{v.name}</strong>
                          <span className="v-mega__chips">
                            {seats > 0 && <span>{seats} chỗ</span>}
                            <span>{prices.length ? `Từ ${formatPriceVnd(Math.min(...prices))}` : 'Sắp ra mắt'}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
              {pageCount > 1 && (
                <nav className="v-mega__pager" aria-label="Trang mẫu xe">
                  <button type="button" onClick={() => setMegaPage(page - 1)} disabled={page === 0} aria-label="Trang trước">
                    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M7.5 2.5 4 6l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                  {Array.from({ length: pageCount }, (_, i) => (
                    <button key={i} type="button" className="v-mega__dot" aria-current={i === page ? 'page' : undefined} aria-label={`Trang ${i + 1}`} onClick={() => setMegaPage(i)} />
                  ))}
                  <button type="button" onClick={() => setMegaPage(page + 1)} disabled={page >= pageCount - 1} aria-label="Trang sau">
                    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                </nav>
              )}
            </div>
          </div>
        </div>
      )}

      {sheetOpen && (
        <nav className="v-sheet" ref={sheetRef} aria-label={t('nav.mobileNav')}>
          <Link to="/test-drive" className="v-btn v-sheet__cta" onClick={follow('/test-drive')}>{t('home.bookTest')}<span className="v-btn__arrow" aria-hidden="true">→</span></Link>
          <section>
            <span className="v-mega__label">Mẫu xe</span>
            <div className="v-sheet__lines" role="group" aria-label="Dòng xe">
              {GROUPS.map((g) => (
                <button key={g.key} type="button" aria-pressed={group === g.key} onClick={() => setGroup(g.key)}>{g.label}</button>
              ))}
            </div>
            <div className="v-sheet__models">
              {shown.map((v) => (
                <Link key={v.id} to={`/vehicles/${v.id}`} className="v-sheet__model" aria-current={v.id === currentVehicleId ? 'page' : undefined} onClick={follow(`/vehicles/${v.id}`)}>
                  <img src={catalogImageFor(v.id, v.primary_image_url) ?? ''} alt="" loading="lazy" />
                  <span>{v.name}</span>
                </Link>
              ))}
            </div>
            <Link to={activeGroup.all} className="v-sheet__more" onClick={follow(activeGroup.all)}>Xem tất cả {activeGroup.label}</Link>
          </section>
          <section>
            <span className="v-mega__label">Công cụ mua xe</span>
            <ul className="v-mega__tools">
              {TOOLS.map((tool) => <li key={tool.to}><Link to={tool.to} onClick={follow(tool.to)}><ToolIcon d={tool.icon} />{tool.label}</Link></li>)}
            </ul>
          </section>
          <section>
            <span className="v-mega__label">Dịch vụ & tài khoản</span>
            <ul className="v-mega__tools">
              <li><Link to="/contact" onClick={follow('/contact')}>Nhờ tư vấn viên liên hệ</Link></li>
              <li><Link to="/test-drive" onClick={follow('/test-drive')}>Hệ thống showroom</Link></li>
              {user?.role === 'customer' && <li><Link to="/my-leads" onClick={follow('/my-leads')}>{t('nav.myLeads')}</Link></li>}
              {!user && <li><Link to="/login" onClick={follow('/login')}>{t('common.login')}</Link></li>}
              {!user && <li><Link to="/register" onClick={follow('/register')}>{t('common.register')}</Link></li>}
              {isStaff && <li><Link to="/staff" onClick={follow('/staff')}>Cổng nhân viên</Link></li>}
            </ul>
          </section>
        </nav>
      )}
    </header>
  );
};

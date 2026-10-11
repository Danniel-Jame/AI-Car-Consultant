/** V SHOWROOM footer — one brand block, real project links, staff links in the legal bar. */
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from './BrandLogo';
import './SiteFooter.css';

export function SiteFooter() {
  const { t } = useTranslation();
  const COLS: Array<{ title: string; links: Array<{ to: string; label: string }> }> = [
    {
      title: t('footer.explore'),
      links: [
        { to: '/catalog', label: t('compare.crumbCatalog') },
        { to: '/compare', label: t('footer.compare') },
        { to: '/tco', label: t('nav.tco') },
        { to: '/test-drive', label: t('home.bookTest') },
        { to: '/contact', label: t('footer.contact') },
      ],
    },
    {
      title: t('footer.account'),
      links: [
        { to: '/profile', label: t('nav.profile') },
        { to: '/recommendations', label: t('nav.recs') },
        { to: '/my-leads', label: t('nav.myLeads') },
      ],
    },
  ];
  return (
    <footer className="v-footer">
      <div className="v-footer__top">
        <div className="v-footer__brand">
          <Link to="/" className="v-header__brand" aria-label={t('nav.home')}>
            <BrandLogo size={40} />
          </Link>
          <p>{t('footer.tagline')}</p>
        </div>
        <nav className="v-footer__cols" aria-label="Footer">
          {COLS.map((col) => (
            <div key={col.title}>
              <h3>{col.title}</h3>
              <ul>
                {col.links.map((l) => (
                  <li key={l.to}>
                    <Link to={l.to}>{l.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="v-footer__legal">
        <span>{t('footer.rights')}</span>
        <nav className="v-footer__staff" aria-label={t('footer.consultant')}>
          <Link to="/consultant/login">{t('footer.consultant')}</Link>
          <Link to="/admin/login">{t('footer.admin')}</Link>
        </nav>
      </div>
    </footer>
  );
}

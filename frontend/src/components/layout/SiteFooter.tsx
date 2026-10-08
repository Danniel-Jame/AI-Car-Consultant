/** V SHOWROOM footer — giant wordmark + real project links only. */
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from './BrandLogo';
import './SiteFooter.css';

export function SiteFooter() {
  const { t } = useTranslation();
  const COLS: Array<{ title: string; links: Array<{ to: string; label: string }> }> = [
    {
      title: t('nav.catalog'),
      links: [
        { to: '/', label: t('compare.crumbHome') },
        { to: '/catalog', label: t('compare.crumbCatalog') },
        { to: '/compare', label: t('nav.compare') },
        { to: '/tco', label: t('nav.tco') },
      ],
    },
    {
      title: t('auth.account'),
      links: [
        { to: '/profile', label: t('nav.profile') },
        { to: '/recommendations', label: t('nav.recs') },
        { to: '/my-leads', label: t('nav.myLeads') },
        { to: '/consultant/login', label: t('nav.forConsultant') },
      ],
    },
  ];
  return (
    <footer className="v-footer">
      <div className="v-footer__top">
        <div className="v-footer__cta">
          <h2>
            {t('home.ctaTitle')}
          </h2>
          <p>{t('footer.cta')}</p>

        </div>
        <nav className="v-footer__cols" aria-label="Footer">
          {COLS.map((col) => (
            <div key={col.title}>
              <h3>{col.title}</h3>
              <ul>
                {col.links.map((l) => (
                  <li key={l.to + l.label}>
                    <Link to={l.to}>{l.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="v-footer__brand-strip">
        <Link to="/" className="v-header__brand" aria-label={t('nav.home')}>
          <BrandLogo size={40} />
        </Link>
      </div>
      <div className="v-footer__giant v-giant" aria-hidden="true" translate="no">
        V SHOWROOM
      </div>
      <div className="v-footer__legal">
        <span>© 2026 P-088 · AI-Powered VinFast Showroom</span>
      </div>
    </footer>
  );
}

/** V SHOWROOM footer — giant wordmark + real project links only. */
import { Link } from 'react-router-dom';
import './SiteFooter.css';

const COLS: Array<{ title: string; links: Array<{ to: string; label: string }> }> = [
  {
    title: 'Khám phá',
    links: [
      { to: '/', label: 'Trang chủ' },
      { to: '/catalog', label: 'Danh mục xe' },
      { to: '/compare', label: 'So sánh' },
      { to: '/tco', label: 'Chi phí sở hữu' },
    ],
  },
  {
    title: 'Tài khoản',
    links: [
      { to: '/profile', label: 'Hồ sơ nhu cầu' },
      { to: '/recommendations', label: 'Gợi ý cho bạn' },
      { to: '/my-leads', label: 'Yêu cầu của tôi' },
      { to: '/consultant/login', label: 'Tư vấn viên' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="v-footer">
      <div className="v-footer__top">
        <div className="v-footer__cta">
          <h2>
            Sẵn sàng trải nghiệm
            <br />
            chiếc xe phù hợp với bạn?
          </h2>
          <p>Trò chuyện với AI hoặc đặt lịch lái thử ngay hôm nay.</p>
          <Link to="/catalog" className="v-btn v-btn--light">
            Khám phá xe
            <span className="v-btn__arrow" aria-hidden="true">→</span>
          </Link>
        </div>
        <nav className="v-footer__cols" aria-label="Liên kết footer">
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
      <div className="v-footer__giant v-giant" aria-hidden="true" translate="no">
        V SHOWROOM
      </div>
      <div className="v-footer__legal">
        <span>© 2026 P-088 · AI-Powered VinFast Showroom (bản demo học thuật)</span>
      </div>
    </footer>
  );
}

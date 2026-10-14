/**
 * "Hồ sơ tư vấn" — the customer's consultation file in one place:
 * contact details (they pre-fill every form), the needs the AI captured,
 * and each request's journey (who serves it, where, when, what's next).
 * Customers only ever see their own data (backend filters by customer).
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsync, useAsyncRetry } from 'react-use';
import { myLeads } from '../api/leadApi';
import { getProfile } from '../api/profileApi';
import { fetchMe } from '../api/authApi';
import { listVehicles } from '../api/catalogApi';
import { apiErrorMessage } from '../lib/api';
import { catalogImageFor } from '../lib/media';
import { chargingLabelT, formatDistanceKm, formatPriceVnd, shortRequestCode, usageLabelT } from '../lib/format';
import { isValidEmail, isValidPhone, normalizePhone, sanitizeText, validateName } from '../lib/validators';
import { CITY_LABELS, LEAD_SOURCE_LABELS, timeSlotLabel } from '../lib/slots';
import { useAuthStore } from '../store/authStore';
import { Spinner } from '../components/ui/Spinner';
import { Button } from '../components/ui/Button';
import type { CityCode, CustomerLeadItem } from '../types/api';
import './MyLeads.css';

const JOURNEY = ['Đã gửi yêu cầu', 'Tư vấn viên liên hệ', 'Xác nhận & lái thử', 'Hoàn tất'];

function journeyStep(lead: CustomerLeadItem): number {
  if (lead.lead_status === 'converted' || lead.test_drive_status === 'completed') return 3;
  if (lead.lead_status === 'qualified' || lead.test_drive_status === 'scheduled') return 2;
  if (lead.lead_status === 'contacted') return 1;
  return 0;
}

const DRIVE_LABEL: Record<string, string> = {
  requested: 'Chờ showroom xác nhận',
  scheduled: 'Đã xác nhận lịch',
  completed: 'Đã lái thử',
  cancelled: 'Lịch đã hủy',
};

export function MyLeads() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const leads = useAsyncRetry(() => myLeads(), []);
  const needs = useAsync(() => getProfile().catch(() => null), []);
  const catalog = useAsync(() => listVehicles({ page_size: 100, include_inactive: true }).catch(() => null), []);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ full_name: '', phone: '', email: '', city: '' as CityCode | '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);

  // A booking can fill in the area on the account; show the server's copy, not the one cached at sign-in.
  useEffect(() => {
    fetchMe()
      .then((me) => useAuthStore.setState((s) => (s.user?.id === me.id ? { user: me } : {})))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (user) setForm({ full_name: user.full_name ?? '', phone: user.phone ?? '', email: user.email ?? '', city: (user.city as CityCode) ?? '' });
  }, [user, editing]);

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (validateName(form.full_name)) errs.full_name = 'Họ tên từ 2 đến 80 ký tự.';
    if (!isValidPhone(form.phone)) errs.phone = 'Số điện thoại di động Việt Nam (VD: 09xxxxxxxx).';
    if (!isValidEmail(form.email)) errs.email = 'Email chưa đúng định dạng.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      await updateProfile({ full_name: sanitizeText(form.full_name, 80), phone: normalizePhone(form.phone), email: form.email.trim().toLowerCase(), city: form.city || null });
      setEditing(false);
      setSaved('Đã lưu. Thông tin mới sẽ tự điền vào các biểu mẫu.');
    } catch (err) {
      setErrors({ form: apiErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  const p = needs.value ?? {};
  const needChips = [
    p.budget_max_vnd ? ['Ngân sách', formatPriceVnd(p.budget_max_vnd)] : null,
    p.seat_count ? ['Số chỗ', `${p.seat_count} chỗ`] : null,
    p.usage || p.usage_modes?.length ? ['Mục đích', usageLabelT(p.usage ?? p.usage_modes?.[0], t)] : null,
    p.daily_distance_km ? ['Mỗi ngày', formatDistanceKm(p.daily_distance_km)] : null,
    p.charging_availability ? ['Sạc', chargingLabelT(p.charging_availability, t)] : null,
  ].filter(Boolean) as Array<[string, string]>;
  const vehicleOf = (id: string) => catalog.value?.items.find((v) => v.id === id);
  const items = leads.value ?? [];
  const open = items.filter((l) => !['converted', 'lost'].includes(l.lead_status)).length;

  return (
    <div className="mylead">
      <header className="mylead__head">
        <div>
          <h1>Hồ sơ tư vấn</h1>
          <p>Theo dõi các yêu cầu bạn đã gửi, tư vấn viên phụ trách và lịch lái thử. {open > 0 ? `${open} yêu cầu đang được xử lý.` : ''}</p>
        </div>
        <div className="mylead__head-actions">
          <Link to="/test-drive" className="v-btn">Đặt lịch lái thử<span className="v-btn__arrow" aria-hidden="true">→</span></Link>
          <Link to="/contact" className="v-pillbtn">Thêm yêu cầu tư vấn</Link>
        </div>
      </header>

      <div className="mylead__grid">
        <aside className="mylead__side">
          <section className="mylead__card">
            <div className="mylead__card-head">
              <h2>Thông tin liên hệ</h2>
              {!editing && <button type="button" className="mylead__text-btn" onClick={() => { setEditing(true); setSaved(null); }}>Chỉnh sửa</button>}
            </div>
            {saved && <p className="mylead__ok" role="status">{saved}</p>}
            {!editing ? (
              <dl className="mylead__kv">
                <dt>Họ tên</dt><dd>{user?.full_name || <span className="mylead__missing">Chưa có</span>}</dd>
                <dt>Điện thoại</dt><dd>{user?.phone || <span className="mylead__missing">Chưa có</span>}</dd>
                <dt>Email</dt><dd className="mylead__oneline" title={user?.email ?? undefined}>{user?.email || <span className="mylead__missing">Chưa có</span>}</dd>
                <dt>Khu vực</dt><dd>{user?.city ? CITY_LABELS[user.city] : <span className="mylead__missing">Chưa chọn</span>}</dd>
              </dl>
            ) : (
              <form className="mylead__form" onSubmit={onSave} noValidate>
                {([['full_name', 'Họ và tên', 'name'], ['phone', 'Số điện thoại', 'tel'], ['email', 'Email', 'email']] as const).map(([key, label, ac]) => (
                  <label key={key}>
                    {label}
                    <input value={form[key]} autoComplete={ac} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} aria-invalid={errors[key] ? true : undefined} />
                    {errors[key] && <em role="alert">{errors[key]}</em>}
                  </label>
                ))}
                <label>
                  Khu vực
                  <select value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value as CityCode | '' }))}>
                    <option value="">Chưa chọn</option>
                    <option value="hcm">TP. Hồ Chí Minh</option>
                    <option value="hn">Hà Nội</option>
                  </select>
                </label>
                {errors.form && <em role="alert">{errors.form}</em>}
                <div className="mylead__form-actions">
                  <button type="submit" className="v-btn" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu thông tin'}</button>
                  <button type="button" className="mylead__text-btn" onClick={() => setEditing(false)}>Hủy</button>
                </div>
              </form>
            )}
          </section>

          <section className="mylead__card">
            <div className="mylead__card-head">
              <h2>Nhu cầu của bạn</h2>
              <Link to="/profile" className="mylead__text-btn">Cập nhật</Link>
            </div>
            {needChips.length > 0 ? (
              <ul className="mylead__needs">
                {needChips.map(([k, v]) => <li key={k}><small>{k}</small><strong>{v}</strong></li>)}
              </ul>
            ) : (
              <p className="mylead__muted">Trò chuyện với trợ lý AI để hệ thống ghi nhận ngân sách, số chỗ và quãng đường đi lại của bạn.</p>
            )}
            <Button variant="ai" fullWidth className="mylead__ai" leadingIcon={<span aria-hidden="true">✦</span>} onClick={() => navigate('/chat')}>
              Mở trợ lý AI
            </Button>
          </section>
        </aside>

        <section className="mylead__requests" aria-label="Yêu cầu của bạn">
          {leads.loading && !leads.value ? (
            <Spinner label="Đang tải yêu cầu…" />
          ) : leads.error ? (
            <p className="mylead__muted" role="alert">{apiErrorMessage(leads.error)}</p>
          ) : items.length === 0 ? (
            <div className="mylead__empty">
              <h2>Bạn chưa gửi yêu cầu nào</h2>
              <p>Đặt lịch lái thử hoặc gửi yêu cầu tư vấn. Tiến độ xử lý sẽ hiện ở đây.</p>
              <Link to="/test-drive" className="v-btn">Đặt lịch lái thử<span className="v-btn__arrow" aria-hidden="true">→</span></Link>
            </div>
          ) : (
            items.map((lead) => {
              const step = journeyStep(lead);
              const lost = lead.lead_status === 'lost';
              const vehicleId = lead.vehicle_ids[0];
              const vehicle = vehicleId ? vehicleOf(vehicleId) : undefined;
              const img = vehicleId ? catalogImageFor(vehicleId, vehicle?.primary_image_url) : null;
              return (
                <article key={lead.lead_id} className={`mylead__request${lost ? ' is-closed' : ''}`}>
                  <div className="mylead__vehicle">
                    {img && <img src={img} alt="" loading="lazy" />}
                  </div>
                  <div className="mylead__body">
                    <header>
                      <div>
                        <h3>{lead.vehicle_names.join(', ') || 'Yêu cầu tư vấn'}</h3>
                        <p>{LEAD_SOURCE_LABELS[lead.source ?? ''] ?? 'Yêu cầu tư vấn'}, gửi ngày {new Date(lead.created_at).toLocaleDateString('vi-VN')}</p>
                      </div>
                      <span className="mylead__code" title="Mã yêu cầu">{shortRequestCode(lead.lead_id)}</span>
                    </header>

                    {lost ? (
                      <p className="mylead__closed">Yêu cầu đã kết thúc. Bạn có thể gửi yêu cầu mới bất cứ lúc nào.</p>
                    ) : (
                      <ol className="mylead__journey" aria-label="Tiến độ">
                        {JOURNEY.map((label, i) => (
                          <li key={label} className={i < step ? 'is-done' : i === step ? 'is-current' : undefined} aria-current={i === step ? 'step' : undefined}>
                            <span className="mylead__dot" aria-hidden="true" />
                            <span>{label}</span>
                          </li>
                        ))}
                      </ol>
                    )}

                    <dl className="mylead__facts">
                      <div><dt>Showroom</dt><dd>{lead.showroom_name ?? 'Hệ thống sẽ chọn showroom gần bạn'}</dd></div>
                      <div><dt>Tư vấn viên</dt><dd>{lead.consultant_name ?? 'Đang phân công'}</dd></div>
                      {lead.test_drive_date && (
                        <div>
                          <dt>Lịch lái thử</dt>
                          <dd>
                            {new Date(`${lead.test_drive_date}T00:00:00`).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' })}
                            {lead.test_drive_time ? `, ${timeSlotLabel(lead.test_drive_time)}` : ''}
                            {lead.test_drive_status && <small>{DRIVE_LABEL[lead.test_drive_status] ?? ''}</small>}
                          </dd>
                        </div>
                      )}
                    </dl>
                    <p className="mylead__next">{lead.next_action}</p>
                  </div>
                </article>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}

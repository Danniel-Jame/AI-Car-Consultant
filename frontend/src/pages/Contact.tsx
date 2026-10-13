/**
 * Contact — dedicated consultant-request page (no modal).
 * Same layout system as Test Drive: editorial + single form.
 * One business record: POST /leads (LeadCreate). No duplicate systems.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { listVehicles } from '../api/catalogApi';
import { createLead } from '../api/leadApi';
import { listShowrooms } from '../api/showroomApi';
import { useAsync } from 'react-use';
import { CONTACT_TIME_SLOTS } from '../lib/slots';
import { ensureSessionExists } from '../api/sessionApi';
import { isValidEmail, isValidPhone, normalizePhone, sanitizeText } from '../lib/validators';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/authStore';
import { apiErrorMessage } from '../lib/api';
import { PageHead } from '../components/layout/PageHead';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Spinner } from '../components/ui/Spinner';
import type { CityCode, LeadResponse } from '../types/api';

export function Contact() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const sessionId = useAppStore((s) => s.sessionId);
  const setSessionId = useAppStore((s) => s.setSessionId);
  const updateUiContext = useAppStore((s) => s.updateUiContext);
  const user = useAuthStore((s) => s.user);

  const [vehicles, setVehicles] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [vehicleId, setVehicleId] = useState(searchParams.get('vehicle') ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [slot, setSlot] = useState<string>('');
  const [city, setCity] = useState<CityCode | ''>('');
  const [showroomId, setShowroomId] = useState('');
  const showrooms = useAsync(() => listShowrooms(), []);
  const cityShowrooms = (showrooms.value ?? []).filter((sr) => !city || sr.city === city);
  const fromChat = searchParams.get('from') === 'chat';
  const [note, setNote] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<LeadResponse | null>(null);
  const submitted = useRef(false);
  const idempotencyKey = useRef(crypto.randomUUID());

  // Account contact data pre-fills the request; the customer can still edit it.
  useEffect(() => {
    if (!user) return;
    setName((v) => v || user.full_name || '');
    setPhone((v) => v || user.phone || '');
    setEmail((v) => v || user.email || '');
    if (user.city) setCity((v) => v || (user.city as CityCode));
  }, [user]);

  useEffect(() => {
    updateUiContext({ page: 'contact', vehicleId: vehicleId || null, variantId: null, variantIds: [], search: '' });
  }, [vehicleId, updateUiContext]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await listVehicles({ page_size: 50 });
        if (cancelled) return;
        setVehicles((data.items ?? []).map((v) => ({ id: v.id, name: v.name })));
        const pre = searchParams.get('vehicle');
        if (pre && (data.items ?? []).some((v) => v.id === pre)) setVehicleId(pre);
      } catch (e) {
        if (!cancelled) setLoadError(apiErrorMessage(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = useMemo(() => vehicles.find((v) => v.id === vehicleId), [vehicles, vehicleId]);

  function validate(): Record<string, string> {
    const errs: Record<string, string> = {};
    const cleanName = sanitizeText(name, 120);
    if (cleanName.length < 2 || name.trim().length > 80 || /[<>{}]/.test(name)) {
      errs.name = t('contact.errName', { defaultValue: 'Họ tên từ 2 đến 80 ký tự.' });
    }
    // SĐT Việt Nam: đúng 10 số quốc gia (09xxxxxxxx).
    if (!isValidPhone(phone)) {
      errs.phone = t('contact.errPhone', { defaultValue: 'Số điện thoại di động Việt Nam chưa đúng (VD: 09xxxxxxxx).' });
    }
    if (email.trim() !== '' && !isValidEmail(email)) {
      errs.email = t('contact.errEmail', { defaultValue: 'Email chưa đúng định dạng.' });
    }
    if (!vehicleId || !vehicles.some((v) => v.id === vehicleId)) {
      errs.vehicle = t('contact.errVehicle', { defaultValue: 'Vui lòng chọn dòng xe quan tâm.' });
    }
    if (note.trim().length > 1000 || /<[^>]*>/.test(note)) {
      errs.note = t('contact.errNote', { defaultValue: 'Ghi chú tối đa 1000 ký tự.' });
    }
    if (!consent) {
      errs.consent = t('contact.errConsent', { defaultValue: 'Vui lòng đồng ý xử lý dữ liệu cá nhân để tiếp tục.' });
    }
    return errs;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || submitted.current) return;
    const errs = validate();
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError(t('contact.errForm', { defaultValue: 'Vui lòng kiểm tra lại các trường chưa hợp lệ.' }));
      requestAnimationFrame(() => {
        const first = document.querySelector('.contact__form label.has-error input, .contact__form label.has-error select, .contact__form label.has-error textarea');
        if (first instanceof HTMLElement) {
          first.scrollIntoView({ behavior: 'smooth', block: 'center' });
          first.focus({ preventScroll: true });
        }
      });
      return;
    }
    setError(null);
    submitted.current = true;
    setBusy(true);
    try {
      let sid = sessionId;
      if (!sid) {
        sid = `session-${Date.now()}`;
        setSessionId(sid);
      }
      await ensureSessionExists(sid);
      const res = await createLead({
        name: sanitizeText(name, 80),
        phone: normalizePhone(phone),
        session_id: sid,
        interested_vehicle_ids: [vehicleId],
        email: email.trim() === '' ? null : email.trim().toLowerCase(),
        preferred_contact_time: slot === '' ? null : slot,
        showroom_id: showroomId || null,
        city: city || null,
        source: fromChat ? 'chat' : 'contact',
        idempotency_key: idempotencyKey.current,
      });
      setDone(res);
    } catch (err) {
      submitted.current = false;
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const invalid = (key: string) => (fieldErrors[key] ? { 'aria-invalid': true as const } : {});
  const errText = (key: string) => (fieldErrors[key] ? <em role="alert" className="contact__field-error">{fieldErrors[key]}</em> : null);

  return (
    <div className="contact">
      <div className="contact__grid">
        <div className="contact__editorial">
          <p className="v-eyebrow">{t('contact.eyebrow', { defaultValue: 'KẾT NỐI TƯ VẤN VIÊN' })}</p>
          <h1 className="v-h1 contact__title">
            {t('contact.title', { defaultValue: 'Nhờ tư vấn viên hỗ trợ.' })}
          </h1>
          <p className="v-lede">
            {t('contact.sub', { defaultValue: 'Để lại thông tin — tư vấn viên liên hệ trong giờ bạn chọn.' })}
          </p>
        </div>

        <div className="contact__panel">
          <PageHead title={t('contact.heading', { defaultValue: 'Yêu cầu tư vấn' })} subtitle={t('contact.headingSub', { defaultValue: 'Tư vấn viên xác nhận nhu cầu và đề xuất phiên bản phù hợp.' })} />
          {!user ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ margin: 0 }}>{t('lead.loginToBook')}</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Link to="/login" state={{ from: `/contact${searchParams.toString() ? `?${searchParams.toString()}` : ''}` }}>
                  <Button variant="primary">{t('common.login')}</Button>
                </Link>
                <Link to="/register">
                  <Button variant="secondary">{t('common.register')}</Button>
                </Link>
              </div>
            </div>
          ) : done ? (
            <section className="contact__success" role="status" aria-labelledby="contact-success-title">
              <span className="contact__success-mark" aria-hidden="true">✓</span>
              <p className="v-eyebrow">YÊU CẦU ĐÃ ĐƯỢC TIẾP NHẬN</p>
              <h2 id="contact-success-title">{t('lead.doneTitle', { defaultValue: 'Yêu cầu đã được ghi nhận' })}</h2>
              <p className="contact__success-copy">{t('lead.mySub', { defaultValue: 'Tư vấn viên sẽ liên hệ trong 24 giờ.' })}</p>
              <dl className="contact__success-details">
                <div><dt>{t('lead.reqCode', { defaultValue: 'Mã yêu cầu' })}</dt><dd><code>{done.lead_id}</code></dd></div>
                <div><dt>{t('contact.vehicle', { defaultValue: 'Dòng xe quan tâm' })}</dt><dd>{selected?.name ?? done.interested_vehicle_ids.join(', ')}</dd></div>
              </dl>
              <Link to="/my-leads">
                <Button variant="primary">{t('lead.seeMine')}</Button>
              </Link>
            </section>
          ) : loading ? (
            <Spinner label={t('common.loading')} />
          ) : loadError ? (
            <p role="alert" style={{ color: '#b42318' }}>{loadError}</p>
          ) : (
            <form onSubmit={onSubmit} className="contact__form" noValidate>
              <div className="contact__pair">
                <div>
                  <Input label={t('lead.name')} value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" maxLength={80} minLength={2} {...invalid('name')} />
                  {errText('name')}
                </div>
                <div>
                  <Input label={t('lead.phone')} value={phone} onChange={(e) => setPhone(e.target.value)} required autoComplete="tel" inputMode="tel" placeholder="09xxxxxxxx" maxLength={14} pattern="^(0\d{9}|\+84\d{9})$" {...invalid('phone')} />
                  {errText('phone')}
                </div>
              </div>
              <Input label={t('contact.email', { defaultValue: 'Email (không bắt buộc)' })} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" maxLength={160} {...invalid('email')} />
              {errText('email')}
              <label className="contact__field" htmlFor="contact-vehicle">
                <span>{t('contact.vehicle', { defaultValue: 'Dòng xe quan tâm' })} <span aria-hidden="true">*</span></span>
                <select id="contact-vehicle" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} required {...invalid('vehicle')}>
                  <option value="">{t('contact.pickVehicle', { defaultValue: 'Chọn dòng xe' })}</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
              </label>
              {errText('vehicle')}
              <label className="contact__field" htmlFor="contact-slot">
                <span>{t('contact.slot', { defaultValue: 'Khung giờ liên hệ mong muốn' })}</span>
                <select id="contact-slot" value={slot} onChange={(e) => setSlot(e.target.value)}>
                  <option value="">Chọn khung giờ</option>
                  {CONTACT_TIME_SLOTS.map((option) => <option key={option.code} value={option.code}>{option.label}</option>)}
                </select>
              </label>
              <div className="contact__pair">
                <label className="contact__field" htmlFor="contact-city">
                  <span>Khu vực</span>
                  <select id="contact-city" value={city} onChange={(e) => { setCity(e.target.value as CityCode | ''); setShowroomId(''); }}>
                    <option value="">Chọn khu vực</option>
                    <option value="hcm">TP. Hồ Chí Minh</option>
                    <option value="hn">Hà Nội</option>
                  </select>
                </label>
                <label className="contact__field" htmlFor="contact-showroom">
                  <span>Showroom gần bạn (không bắt buộc)</span>
                  <select id="contact-showroom" value={showroomId} onChange={(e) => setShowroomId(e.target.value)} disabled={!city}>
                    <option value="">{city ? 'Để hệ thống chọn showroom phù hợp' : 'Chọn khu vực trước'}</option>
                    {cityShowrooms.map((sr) => <option key={sr.id} value={sr.id}>{sr.name}</option>)}
                  </select>
                </label>
              </div>
              <label className="contact__field" htmlFor="contact-note">
                <span>{t('contact.note', { defaultValue: 'Ghi chú (không bắt buộc)' })}</span>
                <textarea id="contact-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} />
              </label>
              {errText('note')}
              <label className="contact__check">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} aria-label={t('contact.consent', { defaultValue: 'Tôi đồng ý để VinFast liên hệ tư vấn' })} {...invalid('consent')} />
                <span>{t('contact.consent', { defaultValue: 'Tôi đồng ý để VinFast liên hệ tư vấn.' })}</span>
              </label>
              {errText('consent')}
              {error && <p role="alert" className="contact__error">{error}</p>}
              <Button type="submit" variant="primary" disabled={busy}>
                {busy ? t('lead.booking') : t('contact.submit', { defaultValue: 'GỬI YÊU CẦU TƯ VẤN' })}
              </Button>
            </form>
          )}
        </div>
      </div>

      <style>{`
        .contact { max-width: 1320px; margin: 0 auto; padding: 24px clamp(16px, 2.4vw, 32px) 64px; }
        .contact__grid { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); gap: clamp(28px, 4vw, 56px); align-items: start; }
        .contact__editorial { display: flex; flex-direction: column; gap: 20px; position: sticky; top: 96px; padding-top: 22px; }
        .contact__title { max-width: 22ch; text-wrap: balance; margin: 0; }
        .contact__panel { min-width: 0; padding: clamp(20px, 3vw, 36px); border: 1px solid var(--vf-line, #e5e7eb); border-radius: 20px; background: var(--vf-surface, #fff); box-shadow: 0 8px 28px rgba(15, 23, 42, .06); }
        .contact__success { display: flex; flex-direction: column; align-items: flex-start; gap: 14px; }
        .contact__success-mark { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; background: #e8f6ee; color: #146c3c; font-size: 24px; font-weight: 800; }
        .contact__success h2 { margin: -8px 0 0; font-size: clamp(22px, 2.5vw, 30px); line-height: 1.2; }
        .contact__success-copy { margin: -4px 0 4px; color: var(--vf-muted, #667386); line-height: 1.6; }
        .contact__success-details { display: grid; gap: 12px; width: 100%; margin: 0 0 4px; }
        .contact__success-details > div { display: grid; gap: 5px; padding: 14px 16px; border: 1px solid var(--vf-line, #e5e7eb); border-radius: 12px; background: var(--v-surface-muted, #f7f8fa); min-width: 0; }
        .contact__success-details dt { color: var(--vf-muted, #667386); font-size: 12px; font-weight: 700; }
        .contact__success-details dd { margin: 0; font-weight: 750; overflow-wrap: anywhere; }
        .contact__success-details code { font-size: 13px; }
        .contact__success > a { width: 100%; }
        .contact__success > a button { width: 100%; }
        .contact__form { display: flex; flex-direction: column; gap: 16px; }
        .contact__pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .contact__pair > * { min-width: 0; }
        @media (max-width: 640px) { .contact__pair { grid-template-columns: 1fr; } }
        .contact__field { display: flex; flex-direction: column; gap: 6px; font-weight: 600; font-size: 14px; }
        .contact__field select, .contact__field textarea { padding: 12px 14px; border-radius: 10px; border: 1px solid var(--vf-line, #e5e7eb); font: inherit; background: #fff; min-height: 52px; }
        .contact__field textarea { min-height: 96px; resize: vertical; }
        .contact__check { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; }
        .contact__field-error { color: #b42318; font-style: normal; font-size: 12px; font-weight: 600; }
        .contact__error { color: #b42318; margin: 0; }
        @media (max-width: 900px) { .contact__grid { grid-template-columns: 1fr; gap: 28px; } .contact__editorial { position: static; padding-top: 0; } }
      `}</style>
    </div>
  );
}

export default Contact;

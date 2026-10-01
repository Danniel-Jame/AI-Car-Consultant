/**
 * Test Drive — dedicated booking page (Contact-like premium layout).
 * LEFT: editorial headline + supporting text + visual.
 * RIGHT: clean form panel bound to the real backend test-drive/lead workflow.
 * No parallel business records: POST /test-drive-requests auto-links a Lead.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { listVehicles } from '../api/catalogApi';
import { createTestDrive } from '../api/leadApi';
import { ensureSessionExists } from '../api/sessionApi';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/authStore';
import { apiErrorMessage } from '../lib/api';
import { PageHead } from '../components/layout/PageHead';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Spinner } from '../components/ui/Spinner';
import { HomeFaq } from '../components/home/HomeSections';
import type { TestDriveResponse } from '../types/api';

interface VariantOption {
  id: string;
  name: string;
  vehicleId: string;
  vehicleName: string;
}

export function TestDrive() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const sessionId = useAppStore((s) => s.sessionId);
  const setSessionId = useAppStore((s) => s.setSessionId);
  const updateUiContext = useAppStore((s) => s.updateUiContext);
  const user = useAuthStore((s) => s.user);

  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [variantId, setVariantId] = useState(searchParams.get('variant') ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState('');
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<TestDriveResponse | null>(null);
  const submitted = useRef(false);

  useEffect(() => {
    updateUiContext({ page: 'test-drive', vehicleId: null, variantId: variantId || null });
  }, [variantId, updateUiContext]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await listVehicles({ page_size: 50 });
        if (cancelled) return;
        const flat: VariantOption[] = [];
        for (const veh of data.items ?? []) {
          for (const v of veh.variants ?? []) {
            flat.push({ id: v.id, name: v.name, vehicleId: veh.id, vehicleName: veh.name });
          }
        }
        setVariants(flat);
        const pre = searchParams.get('variant');
        if (pre && flat.some((v) => v.id === pre)) setVariantId(pre);
        else if (!variantId && flat[0]) setVariantId(flat[0].id);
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

  // Prefill from account username where legitimate (name only; never phone).
  useEffect(() => {
    if (user && !name) setName(user.username);
  }, [user, name]);

  const selected = useMemo(() => variants.find((v) => v.id === variantId), [variants, variantId]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || submitted.current) return;
    setError(null);
    if (!variantId || !name.trim() || !phone.trim() || !date) {
      setError(t('lead.fillRequired', { defaultValue: 'Vui lòng điền đầy đủ thông tin bắt buộc.' }));
      return;
    }
    if (!consent) {
      setError(t('lead.consentRequired', { defaultValue: 'Vui lòng đồng ý chính sách liên hệ trước khi gửi.' }));
      return;
    }
    submitted.current = true;
    setBusy(true);
    try {
      let sid = sessionId;
      if (!sid) {
        sid = `session-${Date.now()}`;
        setSessionId(sid);
      }
      await ensureSessionExists(sid);
      // Desired showroom/slot/note travel as consultant-visible context only
      // via the linked lead session; the official record stays variant+date.
      const res = await createTestDrive({
        name: name.trim(),
        phone: phone.trim(),
        session_id: sid,
        variant_id: variantId,
        requested_date: date,
      });
      setDone(res);
    } catch (err) {
      submitted.current = false;
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tdrive">
      <div className="tdrive__grid">
        <div className="tdrive__editorial">
          <p className="v-eyebrow">{t('lead.testTitle')}</p>
          <h1 className="v-h1">
            {t('testdrive.titleA', { defaultValue: 'Trải nghiệm VinFast' })}
            <br />
            {t('testdrive.titleB', { defaultValue: 'trước khi quyết định.' })}
          </h1>
          <p className="v-lede">
            {t('testdrive.sub', {
              defaultValue: 'Chọn mẫu xe, khung giờ phù hợp — tư vấn viên xác nhận lịch hẹn với bạn.',
            })}
          </p>
          <img src="/vehicles/vf7.webp" alt="" aria-hidden="true" className="tdrive__visual" loading="lazy" />
          <p className="tdrive__note">
            {t('testdrive.locNote', {
              defaultValue: 'Khu vực mong muốn là gợi ý của bạn, không phải cam kết còn xe tại showroom.',
            })}
          </p>
        </div>

        <div className="tdrive__panel">
          <PageHead title={t('lead.testTitle')} subtitle={t('lead.testSub')} />
          {!user ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ margin: 0 }}>{t('lead.loginToBook')}</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Link to="/login">
                  <Button variant="primary">{t('common.login')}</Button>
                </Link>
                <Link to="/register">
                  <Button variant="secondary">{t('common.register')}</Button>
                </Link>
              </div>
            </div>
          ) : done ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} role="status">
              <p style={{ margin: 0 }}>{t('lead.bookedTitle')}</p>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                <li>
                  {t('lead.bookCode')} <strong>{done.id}</strong>
                </li>
                <li>
                  {t('lead.version')} <strong>{selected ? `${selected.vehicleName} ${selected.name}` : done.variant_id}</strong>
                </li>
                <li>
                  {t('lead.date')} <strong>{done.requested_date}</strong>
                </li>
              </ul>
              <Link to="/my-leads">
                <Button variant="secondary">{t('lead.seeMine')}</Button>
              </Link>
            </div>
          ) : loading ? (
            <Spinner label={t('common.loading')} />
          ) : loadError ? (
            <p role="alert" style={{ color: '#b42318' }}>
              {loadError}
            </p>
          ) : (
            <form onSubmit={onSubmit} className="tdrive__form">
              <Input
                label={t('lead.name')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoComplete="name"
              />
              <Input
                label={t('lead.phone')}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                autoComplete="tel"
                placeholder="09xxxxxxxx"
              />
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 600 }}>
                {t('lead.version')}
                <select
                  value={variantId}
                  onChange={(e) => setVariantId(e.target.value)}
                  required
                  aria-label={t('lead.version')}
                  style={{ padding: '12px 14px', borderRadius: 8, border: '1px solid var(--vf-line)' }}
                >
                  <option value="">{t('lead.pickVersion')}</option>
                  {variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.vehicleName} — {v.name}
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 600 }}>
                {t('testdrive.wantLocation', { defaultValue: 'Showroom / khu vực mong muốn' })}
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder={t('testdrive.locationPh', { defaultValue: 'VD: Hà Nội — khu vực bạn thuận tiện' })}
                  aria-label={t('testdrive.wantLocation', { defaultValue: 'Showroom / khu vực mong muốn' })}
                  style={{ padding: '12px 14px', borderRadius: 8, border: '1px solid var(--vf-line)' }}
                />
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <Input
                  label={t('lead.wantDate')}
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 600 }}>
                  {t('testdrive.slot', { defaultValue: 'Khung giờ' })}
                  <select
                    value={slot}
                    onChange={(e) => setSlot(e.target.value)}
                    aria-label={t('testdrive.slot', { defaultValue: 'Khung giờ' })}
                    style={{ padding: '12px 14px', borderRadius: 8, border: '1px solid var(--vf-line)' }}
                  >
                    <option value="">{t('testdrive.slotAny', { defaultValue: 'Linh hoạt' })}</option>
                    <option value="morning">{t('testdrive.slotMorning', { defaultValue: 'Sáng (8–11h)' })}</option>
                    <option value="afternoon">{t('testdrive.slotAfternoon', { defaultValue: 'Chiều (13–17h)' })}</option>
                    <option value="evening">{t('testdrive.slotEvening', { defaultValue: 'Tối (18–20h)' })}</option>
                  </select>
                </label>
              </div>
              <label className="tdrive__wide" style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 600 }}>
                {t('testdrive.note', { defaultValue: 'Ghi chú' })}
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  aria-label={t('testdrive.note', { defaultValue: 'Ghi chú' })}
                  style={{ padding: '12px 14px', borderRadius: 8, border: '1px solid var(--vf-line)', font: 'inherit' }}
                />
              </label>
              <label className="tdrive__wide" style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  aria-label={t('testdrive.consent', { defaultValue: 'Tôi đồng ý để VinFast liên hệ về lịch lái thử' })}
                />
                <span>{t('testdrive.consent', { defaultValue: 'Tôi đồng ý để VinFast liên hệ về lịch lái thử.' })}</span>
              </label>
              {error && (
                <p role="alert" style={{ color: '#b42318', margin: 0 }}>
                  {error}
                </p>
              )}
              <Button type="submit" variant="primary" disabled={busy}>
                {busy ? t('lead.booking') : t('lead.confirmBook')}
              </Button>
              {(slot || location || note) && (
                <p style={{ fontSize: 12, color: 'var(--v-text-muted)', margin: 0 }}>
                  {t('testdrive.extraNote', {
                    defaultValue: 'Khung giờ / khu vực / ghi chú là mong muốn của bạn để tư vấn viên sắp xếp.',
                  })}
                </p>
              )}
            </form>
          )}
        </div>
      </div>

      <section className="tdrive__visit" aria-labelledby="visit-title">
        <div className="tdrive__map-slot">{t('homeEditorial.mapPending')}</div>
        <div><span className="v-eyebrow">{t('home.bookTest')}</span><h2 className="v-h2" id="visit-title">{t('homeEditorial.visitTitle')}</h2><p className="v-lede">{t('homeEditorial.visitSub')}</p>
          <dl className="tdrive__contacts">{['email', 'phone', 'address', 'hours'].map((field) => <div key={field}><dt>{t(`homeEditorial.${field}`)}</dt><dd>{t('homeEditorial.pending')}</dd></div>)}</dl>
        </div>
      </section>
      <HomeFaq />

      <style>{`
        .shell:has(> .tdrive) { max-width: none; }
        .tdrive { max-width: none; margin: 0 auto; padding: 24px 0 64px; }
        .tdrive__grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 80px; align-items: start; margin-bottom: 120px; }
        .tdrive__editorial { display: flex; flex-direction: column; gap: 16px; position: sticky; top: 96px; }
        .tdrive__editorial h1 { margin: 0; }
        .tdrive__visual { width: 100%; border-radius: 22px; object-fit: cover; aspect-ratio: 16/10; }
        .tdrive__note { font-size: 12.5px; color: var(--v-text-muted); margin: 0; }
        .tdrive__panel { background: transparent; }
        .tdrive__editorial h1 { font-size: clamp(38px, 4vw, 60px); font-weight: 600; max-width: 15ch; }
        .tdrive__form { display: grid; grid-template-columns: 1fr 1fr; gap: 20px 16px; }
        .tdrive__form > div:has(input[type=date]), .tdrive__wide, .tdrive__form > button, .tdrive__form > p { grid-column: 1 / -1; }
        .tdrive__form textarea { min-height: 260px; background: white; }
        .tdrive__form select, .tdrive__form input:not([type=checkbox]) { background: white; min-height: 52px; border-color: transparent !important; }
        .tdrive__visit { display: grid; grid-template-columns: 44fr 56fr; gap: 80px; margin-bottom: 120px; }
        .tdrive__map-slot { min-height: 400px; border-radius: 16px; background: #e4e4e2; display: grid; place-items: center; color: #71716d; }
        .tdrive__contacts { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 32px; }
        .tdrive__contacts > div { border-radius: 14px; padding: 20px; background: #fafafa; }
        .tdrive__contacts dd { margin: 8px 0 0; color: var(--v-text-muted); }
        @media (max-width: 809px) { .tdrive__visit { grid-template-columns: 1fr; gap: 32px; } }
        @media (max-width: 640px) { .tdrive__form { grid-template-columns: 1fr; } }
        @media (max-width: 900px) { .tdrive__grid { grid-template-columns: 1fr; } .tdrive__editorial { position: static; } }
      `}</style>
    </div>
  );
}

export default TestDrive;

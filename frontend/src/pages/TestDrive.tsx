/**
 * Test Drive — single complete registration form (no wizard).
 *
 * Sections: customer info (pre-filled from the account), vehicle choice,
 * showroom, time window, extra requests, consent. One submit, validated
 * inline and again server-side. POST /test-drive-requests auto-links a Lead
 * that is routed to a consultant of the chosen showroom.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { getVariant, listVehicles } from '../api/catalogApi';
import { useAsync } from 'react-use';
import { SelectedVehicleCard } from '../components/vehicle/SelectedVehicleCard';
import { ShowroomPicker } from '../components/forms/ShowroomPicker';
import { createTestDrive } from '../api/leadApi';
import { listShowrooms } from '../api/showroomApi';
import { TEST_DRIVE_SLOTS, isSlotPast, localISODate } from '../lib/slots';
import { ensureSessionExists } from '../api/sessionApi';
import { isValidEmail, isValidPhone, normalizePhone, sanitizeText } from '../lib/validators';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/authStore';
import { apiErrorMessage } from '../lib/api';
import { PageHead } from '../components/layout/PageHead';
import { fadeUp } from '../lib/motion';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Spinner } from '../components/ui/Spinner';
import { HomeFaq } from '../components/home/HomeSections';
import { BookingConfirmation } from '../components/forms/BookingConfirmation';
import type { CityCode, TestDriveResponse, VehicleSummary } from '../types/api';
import { consolidateColors } from '../lib/colorUtils';

interface VariantOption {
  id: string;
  name: string;
  vehicleId: string;
  vehicleName: string;
}

const MAX_HORIZON_DAYS = 90;
/** How often the form re-reads the clock so slots close as their start time passes. */
const CLOCK_TICK_MS = 30_000;

function addDays(d: Date, days: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + days);
  return out;
}

export function TestDrive() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const sessionId = useAppStore((s) => s.sessionId);
  const setSessionId = useAppStore((s) => s.setSessionId);
  const updateUiContext = useAppStore((s) => s.updateUiContext);
  const user = useAuthStore((s) => s.user);

  const [vehicles, setVehicles] = useState<VehicleSummary[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [vehicleId, setVehicleId] = useState('');
  const [variantId, setVariantId] = useState(searchParams.get('variant') ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState('');
  const [city, setCity] = useState<CityCode | ''>('');
  const [showroomId, setShowroomId] = useState('');
  const [note, setNote] = useState('');
  const [consent, setConsent] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<TestDriveResponse | null>(null);
  const submitted = useRef(false);
  const idempotencyKey = useRef(crypto.randomUUID());
  const [colorId, setColorId] = useState(searchParams.get('color') ?? '');
  const detail = useAsync(() => variantId ? getVariant(variantId) : Promise.resolve(null), [variantId]);
  const showrooms = useAsync(() => listShowrooms(), []);
  const chosenShowroom = (showrooms.value ?? []).find((sr) => sr.id === showroomId);

  // Contact data saved at registration fills the form; the customer can still edit it.
  useEffect(() => {
    if (!user) return;
    setName((v) => v || user.full_name || '');
    setPhone((v) => v || user.phone || '');
    setEmail((v) => v || user.email || '');
    if (user.city) setCity((v) => v || (user.city as CityCode));
  }, [user]);
  const colors = consolidateColors(detail.value?.colors?.filter(c => c.color_type === 'exterior') ?? []);

  // Live clock: a slot that starts while the form is open closes on its own.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, CLOCK_TICK_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', tick);
    };
  }, []);
  const todayISO = localISODate(now);
  const maxISO = localISODate(addDays(now, MAX_HORIZON_DAYS));
  // Once every slot of today has started, the earliest bookable day is tomorrow.
  const todayOpen = TEST_DRIVE_SLOTS.some((s) => !isSlotPast(s.code, todayISO, now));
  const minISO = todayOpen ? todayISO : localISODate(addDays(now, 1));
  // Only today's slots close by the clock; a past day is already refused by the date check.
  const slotPast = (code: string) => date === todayISO && isSlotPast(code, date, now);
  const pastSlotMsg = 'Khung giờ này đã qua. Vui lòng chọn khung giờ muộn hơn hoặc ngày khác.';
  const slotExpired = Boolean(slot) && slotPast(slot);

  useEffect(() => {
    updateUiContext({ page: 'test-drive', vehicleId: vehicleId || null, variantId: variantId || null, variantIds: [], search: '' });
  }, [vehicleId, variantId, updateUiContext]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await listVehicles({ page_size: 50 });
        if (cancelled) return;
        setVehicles(data.items ?? []);
        const flat: VariantOption[] = [];
        for (const veh of data.items ?? []) {
          for (const v of veh.variants ?? []) {
            flat.push({ id: v.id, name: v.name, vehicleId: veh.id, vehicleName: veh.name });
          }
        }
        setVariants(flat);
        const pre = searchParams.get('variant');
        if (pre && flat.some((v) => v.id === pre)) {
          setVariantId(pre);
          setVehicleId(flat.find((v) => v.id === pre)!.vehicleId);
        } else if (flat[0]) {
          setVehicleId((cur) => cur || flat[0].vehicleId);
          if (!variantId && flat[0]) setVariantId((cur) => cur || flat[0].id);
        }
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

  const selected = useMemo(() => variants.find((v) => v.id === variantId), [variants, variantId]);
  const vehicleVariants = useMemo(() => variants.filter((v) => v.vehicleId === vehicleId), [variants, vehicleId]);

  function pickVehicle(id: string) {
    setVehicleId(id);
    const first = variants.find((v) => v.vehicleId === id);
    setVariantId(first?.id ?? '');
    setColorId('');
  }

  function pickVariant(id: string) {
    setVariantId(id);
    const v = variants.find((x) => x.id === id);
    if (v && v.vehicleId !== vehicleId) setVehicleId(v.vehicleId);
    setColorId('');
  }

  function validate(): Record<string, string> {
    const errs: Record<string, string> = {};
    const need = t('testdrive.errRequired', { defaultValue: 'Trường này là bắt buộc.' });
    const cleanName = sanitizeText(name, 120);
    if (cleanName.length < 2 || name.trim().length > 80 || /[<>{}]/.test(name)) {
      errs.name = t('testdrive.errName', { defaultValue: 'Họ tên từ 2 đến 80 ký tự.' });
    }
    // SĐT Việt Nam: đúng 10 số quốc gia (09xxxxxxxx), chấp nhận +84xxxxxxxxx.
    if (!isValidPhone(phone)) {
      errs.phone = t('testdrive.errPhone', { defaultValue: 'Số điện thoại di động Việt Nam chưa đúng (VD: 09xxxxxxxx).' });
    }
    if (email.trim() !== '' && !isValidEmail(email)) {
      errs.email = t('testdrive.errEmail', { defaultValue: 'Email chưa đúng định dạng.' });
    }
    if (!vehicleId) errs.vehicle = need;
    const variant = variants.find((v) => v.id === variantId);
    if (!variantId || !variant || variant.vehicleId !== vehicleId) {
      errs.variant = t('testdrive.errVariant', { defaultValue: 'Vui lòng chọn phiên bản thuộc mẫu xe đã chọn.' });
    }
    if (colorId !== '' && !colors.some((c) => c.id === colorId)) {
      errs.color = t('testdrive.errColor', { defaultValue: 'Màu đã chọn không thuộc phiên bản này.' });
    }
    if (!date) {
      errs.date = need;
    } else if (date < minISO || date > maxISO) {
      errs.date = todayOpen || date !== todayISO
        ? t('testdrive.errDate', { defaultValue: `Ngày mong muốn từ hôm nay đến ${MAX_HORIZON_DAYS} ngày tới.` })
        : 'Hôm nay đã hết khung giờ lái thử. Vui lòng chọn từ ngày mai.';
    }
    if (!slot) errs.slot = need;
    else if (slotExpired) errs.slot = pastSlotMsg;
    if (!city) errs.city = need;
    if (!showroomId || !chosenShowroom) errs.showroom = 'Vui lòng chọn showroom để tư vấn viên tại đó xác nhận lịch.';
    if (note.trim().length > 500 || /<[^>]*>/.test(note)) {
      errs.note = t('testdrive.errNote', { defaultValue: 'Ghi chú tối đa 500 ký tự.' });
    }
    if (!consent) {
      errs.consent = t('testdrive.errConsent', { defaultValue: 'Vui lòng đồng ý xử lý dữ liệu cá nhân để tiếp tục.' });
    }
    return errs;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || submitted.current) return;
    const errs = validate();
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError(t('testdrive.errForm', { defaultValue: 'Vui lòng kiểm tra lại các trường chưa hợp lệ.' }));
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
      const location = chosenShowroom ? `${chosenShowroom.name} — ${chosenShowroom.address}` : null;
      const res = await createTestDrive({
        name: sanitizeText(name, 80),
        phone: normalizePhone(phone),
        session_id: sid,
        variant_id: variantId,
        requested_date: date,
        preferred_location: location,
        showroom_id: showroomId,
        preferred_time: slot || null,
        note: note.trim() || null,
        exterior_color_id: colors.some(c => c.id === colorId) ? colorId : null,
        email: email.trim() === '' ? null : email.trim().toLowerCase(),
        idempotency_key: idempotencyKey.current,
      });
      setDone(res);
      // The confirmation replaces the form; bring its top into view instead of leaving the reader mid-page.
      window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    } catch (err) {
      submitted.current = false;
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const invalid = (key: string) => (fieldErrors[key] ? { 'aria-invalid': true as const, 'aria-describedby': `td-err-${key}` } : {});
  const errText = (key: string) => (fieldErrors[key] ? <em role="alert" id={`td-err-${key}`} className="tdrive__field-error">{fieldErrors[key]}</em> : null);

  return (
    <div className={`tdrive${done ? ' tdrive--done' : ''}`}>
      <div className="tdrive__grid">
        {/* Once booked, the confirmation stands alone in the middle of the page. */}
        {!done && <div className="tdrive__editorial">
          <p className="v-eyebrow">{t('lead.testTitle')}</p>
          <h1 className="v-h1 tdrive__title">
            <span className="tdrive__title-line">{t('testdrive.titleA', { defaultValue: 'Trải nghiệm VinFast' })}</span>
            <span className="tdrive__title-line">{t('testdrive.titleB', { defaultValue: 'trước khi quyết định.' })}</span>
          </h1>
          <p className="v-lede">
            {t('testdrive.sub', {
              defaultValue: 'Điền một biểu mẫu duy nhất — tư vấn viên xác nhận lịch hẹn với bạn.',
            })}
          </p>
          <SelectedVehicleCard
            vehicle={vehicles.find((v) => v.id === vehicleId)}
            variant={vehicles.find((v) => v.id === vehicleId)?.variants.find((v) => v.id === variantId)}
            label="Xe lái thử"
          />
          <p className="tdrive__note">
            {t('testdrive.locNote', {
              defaultValue: 'Ngày, giờ và khu vực là mong muốn của bạn, chưa phải lịch hẹn được xác nhận.',
            })}
          </p>
        </div>}

        <div className="tdrive__panel">
          {!done && <PageHead title={t('lead.testTitle')} subtitle={t('lead.testSub')} />}
          {!user ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ margin: 0 }}>{t('lead.loginToBook')}</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Link to="/login" state={{ from: `/test-drive${searchParams.toString() ? `?${searchParams.toString()}` : ''}` }}>
                  <Button variant="primary">{t('common.login')}</Button>
                </Link>
                <Link to="/register">
                  <Button variant="secondary">{t('common.register')}</Button>
                </Link>
              </div>
            </div>
          ) : done ? (
            <BookingConfirmation
              booking={done}
              // Variant names usually carry the model already ("VF 3 Plus"): do not say "VF 3 VF 3 Plus".
              vehicleLabel={selected
                ? (selected.name.startsWith(selected.vehicleName) ? selected.name : `${selected.vehicleName} ${selected.name}`)
                : done.variant_name ?? done.variant_id}
              colorName={colors.find((c) => c.id === colorId)?.name}
              slot={slot}
              showroom={chosenShowroom}
              contact={{ name, phone }}
              onBookAnother={() => {
                setDone(null);
                setDate('');
                setSlot('');
                setNote('');
                submitted.current = false;
                idempotencyKey.current = crypto.randomUUID();
              }}
            />
          ) : loading ? (
            <Spinner label={t('common.loading')} />
          ) : loadError ? (
            <p role="alert" style={{ color: '#b42318' }}>
              {loadError}
            </p>
          ) : (
            <form onSubmit={onSubmit} className="tdrive__form" noValidate>
              <motion.section aria-labelledby="td-sec-customer" variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }}>
                <h2 id="td-sec-customer">{t('testdrive.secCustomer', { defaultValue: 'Thông tin khách hàng' })}</h2>
                <div className="tdrive__pair">
                  <div>
                    <Input label={t('lead.name')} value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" maxLength={80} minLength={2} {...invalid('name')} />
                    {errText('name')}
                  </div>
                  <div>
                    <Input label={t('lead.phone')} value={phone} onChange={(e) => setPhone(e.target.value)} required autoComplete="tel" inputMode="tel" placeholder="09xxxxxxxx" maxLength={14} pattern="^(0\d{9}|\+84\d{9})$" {...invalid('phone')} />
                    {errText('phone')}
                  </div>
                </div>
                <Input label={t('testdrive.email', { defaultValue: 'Email (không bắt buộc)' })} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" maxLength={160} {...invalid('email')} />
                {errText('email')}
              </motion.section>

              <motion.section aria-labelledby="td-sec-vehicle" variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }}>
                <h2 id="td-sec-vehicle">{t('testdrive.secVehicle', { defaultValue: 'Lựa chọn xe' })}</h2>
                <div className="tdrive__pair">
                  <div>
                    <label className="tdrive__field" htmlFor="td-vehicle">
                      <span>{t('testdrive.vehicle', { defaultValue: 'Mẫu xe' })}</span>
                      <select id="td-vehicle" value={vehicleId} onChange={(e) => pickVehicle(e.target.value)} required {...invalid('vehicle')}>
                        <option value="">{t('testdrive.pickVehicle', { defaultValue: 'Chọn mẫu xe' })}</option>
                        {vehicles.map((v) => (
                          <option key={v.id} value={v.id}>{v.name}</option>
                        ))}
                      </select>
                    </label>
                    {errText('vehicle')}
                  </div>
                  <div>
                    <label className="tdrive__field" htmlFor="td-variant">
                      <span>{t('lead.version')}</span>
                      <select id="td-variant" value={variantId} onChange={(e) => pickVariant(e.target.value)} required {...invalid('variant')}>
                        <option value="">{t('lead.pickVersion')}</option>
                        {vehicleVariants.map((v) => (
                          <option key={v.id} value={v.id}>{v.name}</option>
                        ))}
                      </select>
                    </label>
                    {errText('variant')}
                  </div>
                </div>
                {colors.length > 0 && (
                  <>
                    <label className="tdrive__field" htmlFor="td-color">
                      <span>{t('testdrive.color', { defaultValue: 'Màu ngoại thất (không bắt buộc)' })}</span>
                      <select id="td-color" value={colorId} onChange={(e) => setColorId(e.target.value)} {...invalid('color')}>
                        <option value="">{t('testdrive.noColor', { defaultValue: 'Chưa chọn màu' })}</option>
                        {colors.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </label>
                    {errText('color')}
                  </>
                )}
              </motion.section>

              <motion.section aria-labelledby="td-sec-time" variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }}>
                <h2 id="td-sec-time">{t('testdrive.secTime', { defaultValue: 'Thời gian' })}</h2>
                <div className="tdrive__duo">
                  <div>
                    <Input label={t('lead.wantDate')} type="date" value={date} min={minISO} max={maxISO} onChange={(e) => setDate(e.target.value)} required {...invalid('date')} />
                    {errText('date')}
                  </div>
                  <div>
                    <label className="tdrive__field" htmlFor="td-slot">
                      <span>Khung giờ mong muốn</span>
                      <select id="td-slot" value={slot} onChange={(e) => setSlot(e.target.value)} required
                        {...(slotExpired ? { 'aria-invalid': true as const, 'aria-describedby': 'td-err-slot' } : invalid('slot'))}>
                        <option value="">Chọn khung giờ</option>
                        {TEST_DRIVE_SLOTS.map((option) => {
                          const past = slotPast(option.code);
                          return (
                            <option key={option.code} value={option.code} disabled={past}>
                              {past ? `${option.label} · đã qua` : option.label}
                            </option>
                          );
                        })}
                      </select>
                    </label>
                    {slotExpired && !fieldErrors.slot
                      ? <em role="alert" id="td-err-slot" className="tdrive__field-error">{pastSlotMsg}</em>
                      : errText('slot')}
                    {date === todayISO && !slotExpired && !fieldErrors.slot && TEST_DRIVE_SLOTS.some((s) => slotPast(s.code)) && (
                      <small className="tdrive__hint">Hôm nay chỉ còn các khung giờ chưa bắt đầu.</small>
                    )}
                  </div>
                </div>
              </motion.section>

              <motion.section aria-labelledby="td-sec-place" variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }}>
                <h2 id="td-sec-place">Showroom lái thử</h2>
                <ShowroomPicker
                  idPrefix="td"
                  showrooms={showrooms.value ?? []}
                  city={city}
                  onCity={(c) => { setCity(c); setShowroomId(''); }}
                  accountCity={(user?.city as CityCode | null | undefined) ?? null}
                  value={showroomId}
                  onChange={setShowroomId}
                  cityError={fieldErrors.city}
                  showroomError={fieldErrors.showroom}
                />
              </motion.section>

              <motion.section aria-labelledby="td-sec-note" variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }}>
                <h2 id="td-sec-note">{t('testdrive.secNote', { defaultValue: 'Yêu cầu khác' })}</h2>
                <label className="tdrive__field" htmlFor="td-note">
                  <span>{t('testdrive.note', { defaultValue: 'Ghi chú' })}</span>
                  <textarea id="td-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={500} {...invalid('note')} />
                </label>
                {errText('note')}
              </motion.section>

              <motion.section aria-labelledby="td-sec-consent" className="tdrive__consent" variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }}>
                <h2 id="td-sec-consent">{t('testdrive.secConsent', { defaultValue: 'Xác nhận' })}</h2>
                <label className="tdrive__check">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} aria-label={t('testdrive.consent', { defaultValue: 'Tôi đồng ý để VinFast liên hệ về lịch lái thử' })} {...invalid('consent')} />
                  <span>{t('testdrive.consent', { defaultValue: 'Tôi đồng ý để VinFast liên hệ về lịch lái thử.' })}</span>
                </label>
                {errText('consent')}
                <label className="tdrive__check">
                  <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} aria-label={t('testdrive.marketing', { defaultValue: 'Tôi muốn nhận thông tin ưu đãi (không bắt buộc)' })} />
                  <span>{t('testdrive.marketing', { defaultValue: 'Tôi muốn nhận thông tin ưu đãi (không bắt buộc).' })}</span>
                </label>
              </motion.section>

              {error && (
                <p role="alert" className="tdrive__error">
                  {error}
                </p>
              )}
              <Button type="submit" variant="primary" disabled={busy}>
                {busy ? t('lead.booking') : t('testdrive.submit', { defaultValue: 'ĐĂNG KÝ LÁI THỬ' })}
              </Button>
            </form>
          )}
        </div>
      </div>

      <section className="tdrive__visit" aria-labelledby="visit-title">
        <div>
          <span className="v-eyebrow">{t('home.bookTest')}</span>
          <h2 className="v-h2" id="visit-title">Hệ thống showroom</h2>
          <p className="v-lede">Lịch lái thử được chuyển thẳng đến đội tư vấn của showroom bạn chọn.</p>
        </div>
        <dl className="tdrive__contacts">
          {(showrooms.value ?? []).map((sr) => (
            <div key={sr.id}>
              <dt>{sr.city_name}</dt>
              <dd><strong style={{ color: 'var(--v-text)' }}>{sr.name}</strong><br />{sr.address}{sr.opening_hours ? <><br />{sr.opening_hours}</> : null}</dd>
            </div>
          ))}
        </dl>
      </section>
      <HomeFaq />

      <style>{`
        .shell:has(> .tdrive) { max-width: var(--vf-shell-max); }
        .tdrive { max-width: 1320px; margin: 0 auto; padding: 24px clamp(16px, 2.4vw, 32px) 64px; }
        .tdrive__grid { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); gap: clamp(28px, 4vw, 56px); align-items: start; margin-bottom: 64px; }
        .tdrive__editorial { display: flex; flex-direction: column; gap: 20px; position: sticky; top: 96px; padding-top: 22px; }
        .tdrive__editorial h1 { margin: 0; }
        .tdrive__note { font-size: 12.5px; color: var(--v-text-muted); margin: 0; }
        .tdrive--done .tdrive__grid { grid-template-columns: minmax(0, 1fr); justify-items: center; }
        .tdrive--done .tdrive__panel { width: 100%; max-width: 820px; margin-top: clamp(8px, 4vh, 40px); padding: clamp(28px, 4vw, 48px); border-radius: 28px; box-shadow: 0 30px 70px -40px rgba(15, 23, 42, .28); }
        .tdrive__hint { display: block; margin-top: 6px; font-size: 12.5px; color: var(--v-text-muted, #667386); }
        .tdrive__panel { background: var(--vf-surface, #fff); min-width: 0; padding: clamp(20px, 3vw, 36px); border: 1px solid var(--vf-line, #e5e7eb); border-radius: 20px; box-shadow: 0 8px 28px rgba(15, 23, 42, .06); }
        .tdrive__editorial h1 { font-size: clamp(32px, 3.3vw, 52px); font-weight: 600; line-height: 1.08; max-width: none; text-wrap: balance; }
        .tdrive__title-line { display: block; white-space: nowrap; }
        @media (max-width: 520px) { .tdrive__title-line { white-space: normal; } }
        .tdrive__title { max-width: 22ch; }
        .tdrive__form { display: flex; flex-direction: column; gap: 16px; }
        .tdrive__form section { display: flex; flex-direction: column; gap: 12px; }
        .tdrive__form h2 { font-size: 17px; margin: 0; }
        .tdrive__pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .tdrive__pair > * { min-width: 0; }
        .tdrive__form .vf-input-wrap { display: flex; width: 100%; }
        @media (max-width: 640px) { .tdrive__pair { grid-template-columns: 1fr; } }
        .tdrive__duo { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        @media (max-width: 640px) { .tdrive__duo { grid-template-columns: 1fr; } }
        .tdrive__field { display: flex; flex-direction: column; gap: 6px; font-weight: 600; font-size: 14px; }
        .tdrive__field select, .tdrive__field input, .tdrive__field textarea { padding: 12px 14px; border-radius: 10px; border: 1px solid var(--vf-line, #e5e7eb); font: inherit; background: #fff; min-height: 52px; }
        .tdrive__field textarea { min-height: 96px; resize: vertical; }
        .tdrive__check { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; }
        .tdrive__field-error { color: #b42318; font-style: normal; font-size: 12px; font-weight: 600; }
        .tdrive__error { color: #b42318; margin: 0; }
        .tdrive__visit { display: grid; grid-template-columns: 40fr 60fr; gap: 64px; margin-bottom: 120px; align-items: start; }
        .tdrive__contacts { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 32px; }
        .tdrive__contacts > div { border-radius: 14px; padding: 20px; background: #fafafa; }
        .tdrive__contacts dd { margin: 8px 0 0; color: var(--v-text-muted); }
        @media (max-width: 809px) { .tdrive__visit { grid-template-columns: 1fr; gap: 32px; } }
        @media (max-width: 900px) { .tdrive__grid { grid-template-columns: 1fr; gap: 28px; } .tdrive__editorial { position: static; padding-top: 0; } }
      `}</style>
    </div>
  );
}

export default TestDrive;

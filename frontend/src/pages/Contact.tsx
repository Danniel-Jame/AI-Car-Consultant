/**
 * Contact — dedicated consultant-request page (no modal).
 * Same layout system as Test Drive: the chosen car beside a single form.
 * One business record: POST /leads (LeadCreate), carrying the trim and the
 * customer's note for the consultant. Area comes from the account when known;
 * the customer then only picks one of that city's showrooms.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { listVehicles } from '../api/catalogApi';
import { createLead } from '../api/leadApi';
import { listShowrooms } from '../api/showroomApi';
import { useAsync } from 'react-use';
import { CONTACT_TIME_SLOTS, cityLabelT, contactSlotT, timeSlotLabelT } from '../lib/slots';
import { ensureSessionExists } from '../api/sessionApi';
import { isValidEmail, isValidPhone, normalizePhone, sanitizeText } from '../lib/validators';
import { shortRequestCode } from '../lib/format';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/authStore';
import { apiErrorMessage } from '../lib/api';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Spinner } from '../components/ui/Spinner';
import { SelectedVehicleCard } from '../components/vehicle/SelectedVehicleCard';
import { ShowroomPicker } from '../components/forms/ShowroomPicker';
import type { CityCode, LeadResponse, VehicleSummary } from '../types/api';

export function Contact() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language?.startsWith('en') ? 'en' as const : 'vi' as const;
  const [searchParams] = useSearchParams();
  const sessionId = useAppStore((s) => s.sessionId);
  const setSessionId = useAppStore((s) => s.setSessionId);
  const updateUiContext = useAppStore((s) => s.updateUiContext);
  const user = useAuthStore((s) => s.user);

  const [vehicles, setVehicles] = useState<VehicleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [vehicleId, setVehicleId] = useState(searchParams.get('vehicle') ?? '');
  const [variantId, setVariantId] = useState(searchParams.get('variant') ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [slot, setSlot] = useState<string>('');
  const [city, setCity] = useState<CityCode | ''>('');
  const [showroomId, setShowroomId] = useState('');
  const showrooms = useAsync(() => listShowrooms(), []);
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
    updateUiContext({ page: 'contact', vehicleId: vehicleId || null, variantId: variantId || null, variantIds: [], search: '' });
  }, [vehicleId, variantId, updateUiContext]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await listVehicles({ page_size: 50 });
        if (cancelled) return;
        const items = data.items ?? [];
        setVehicles(items);
        // A trim in the link wins (it names its model); otherwise the model alone.
        const preVariant = searchParams.get('variant');
        const owner = preVariant ? items.find((v) => v.variants.some((x) => x.id === preVariant)) : undefined;
        const pre = owner?.id ?? searchParams.get('vehicle');
        if (pre && items.some((v) => v.id === pre)) setVehicleId(pre);
        if (!owner) setVariantId('');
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
  const selectedVariant = selected?.variants.find((v) => v.id === variantId) ?? null;
  const chosenShowroom = (showrooms.value ?? []).find((sr) => sr.id === showroomId);

  function pickVehicle(id: string) {
    setVehicleId(id);
    const trims = vehicles.find((v) => v.id === id)?.variants;
    setVariantId(trims && trims.length === 1 ? trims[0].id : '');
  }

  function validate(): Record<string, string> {
    const errs: Record<string, string> = {};
    const cleanName = sanitizeText(name, 120);
    if (cleanName.length < 2 || name.trim().length > 80 || /[<>{}]/.test(name)) {
      errs.name = t('contact.errName');
    }
    // SĐT Việt Nam: đúng 10 số quốc gia (09xxxxxxxx).
    if (!isValidPhone(phone)) {
      errs.phone = t('contact.errPhone');
    }
    if (email.trim() !== '' && !isValidEmail(email)) {
      errs.email = t('contact.errEmail');
    }
    if (!vehicleId || !vehicles.some((v) => v.id === vehicleId)) {
      errs.vehicle = t('contact.errVehicle');
    }
    if (variantId && !selected?.variants.some((v) => v.id === variantId)) {
      errs.variant = t('contact.errVariant');
    }
    if (note.trim().length > 1000 || /<[^>]*>/.test(note)) {
      errs.note = t('contact.errNote');
    }
    if (!consent) {
      errs.consent = t('contact.errConsent');
    }
    return errs;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || submitted.current) return;
    const errs = validate();
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError(t('contact.errForm'));
      requestAnimationFrame(() => {
        const first = document.querySelector('.contact__form [aria-invalid="true"]');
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
        variant_id: variantId || null,
        note: note.trim() || null,
        email: email.trim() === '' ? null : email.trim().toLowerCase(),
        preferred_contact_time: slot === '' ? null : slot,
        showroom_id: showroomId || null,
        city: city || null,
        // "chat" is reserved for leads the assistant creates itself; this is the customer's own form.
        source: fromChat ? 'chat_form' : 'contact',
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

  const invalid = (key: string) => (fieldErrors[key] ? { 'aria-invalid': true as const } : {});
  const errText = (key: string) => (fieldErrors[key] ? <em role="alert" className="contact__field-error">{fieldErrors[key]}</em> : null);
  const callTime = done?.preferred_contact_time ? timeSlotLabelT(done.preferred_contact_time, t, lang) : null;

  return (
    <div className={`contact${done ? ' contact--done' : ''}`}>
      <div className="contact__grid">
        {/* Once sent, the confirmation stands alone in the middle of the page. */}
        {!done && <aside className="contact__editorial">
          <p className="v-eyebrow">{t('contact.eyebrow')}</p>
          <h1 className="v-h1 contact__title">{t('contact.title')}</h1>
          <p className="v-lede contact__lede">{t('contact.lede')}</p>
          <SelectedVehicleCard vehicle={selected} variant={selectedVariant} label={t('contact.carLabel')} />
        </aside>}

        <div className="contact__panel">
          {!user ? (
            <div className="contact__gate">
              <h2 className="contact__panel-title">{t('contact.panelTitle')}</h2>
              <p>{t('lead.loginToBook')}</p>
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
              <header className="contact__success-head">
                <span className="contact__success-mark" aria-hidden="true">
                  <i /><i />
                  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" /></svg>
                </span>
                <div>
                  <h2 id="contact-success-title">{t('contact.doneTitle')}</h2>
                  <p>
                    {t('contact.doneViaPhone')} <strong>{done.phone}</strong>
                    {callTime ? <>, {t('contact.doneSlotPrefix')} <strong>{callTime}</strong>.</> : <> {t('contact.doneWorkingHours')}</>}
                  </p>
                </div>
              </header>
              <dl className="contact__summary">
                <div><dt>{t('contact.reqCode')}</dt><dd className="contact__code">{shortRequestCode(done.lead_id)}</dd></div>
                <div><dt>{t('contact.modelLabel')}</dt><dd>{selectedVariant?.name ?? selected?.name ?? done.interested_vehicle_ids.join(', ')}</dd></div>
                <div className="contact__fact--showroom">
                  <dt>{t('contact.showroomLabel')}</dt>
                  <dd>
                    {chosenShowroom ? chosenShowroom.name : city ? t('contact.showroomFitCity', { v: cityLabelT(city, t) }) : t('contact.showroomFit')}
                    {chosenShowroom && <small>{chosenShowroom.address}</small>}
                  </dd>
                </div>
              </dl>
              <ol className="contact__steps" aria-label={t('contact.stepsLabel')}>
                <li className="is-done"><strong>{t('contact.step1')}</strong><span>{t('contact.step1Hint')}</span></li>
                <li><strong>{t('contact.step2')}</strong><span>{t('contact.step2Hint')}</span></li>
                <li><strong>{t('contact.step3')}</strong><span>{t('contact.step3Hint')}</span></li>
              </ol>
              <div className="contact__success-actions">
                <Link to="/my-leads"><Button variant="primary">{t('lead.seeMine')}</Button></Link>
                <Link to={`/test-drive${variantId ? `?variant=${encodeURIComponent(variantId)}` : ''}`}><Button variant="secondary">{t('contact.bookDrive')}</Button></Link>
              </div>
            </section>
          ) : loading ? (
            <Spinner label={t('common.loading')} />
          ) : loadError ? (
            <p role="alert" style={{ color: '#b42318' }}>{loadError}</p>
          ) : (
            <form onSubmit={onSubmit} className="contact__form" noValidate>
              <header>
                <h2 className="contact__panel-title">{t('contact.panelTitle')}</h2>
                <p className="contact__panel-sub">{t('contact.panelSub')}</p>
              </header>

              <fieldset className="contact__section">
                <legend>{t('contact.secContact')}</legend>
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
                <Input label={t('contact.email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" maxLength={160} {...invalid('email')} />
                {errText('email')}
              </fieldset>

              <fieldset className="contact__section">
                <legend>{t('contact.secCar')}</legend>
                <div className="contact__pair">
                  <div>
                    <label className="contact__field" htmlFor="contact-vehicle">
                      <span>{t('contact.model')}</span>
                      <select id="contact-vehicle" value={vehicleId} onChange={(e) => pickVehicle(e.target.value)} required {...invalid('vehicle')}>
                        <option value="">{t('contact.pickModel')}</option>
                        {vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                      </select>
                    </label>
                    {errText('vehicle')}
                  </div>
                  <div>
                    <label className="contact__field" htmlFor="contact-variant">
                      <span>{t('contact.trim')}</span>
                      <select id="contact-variant" value={variantId} onChange={(e) => setVariantId(e.target.value)} disabled={!selected} {...invalid('variant')}>
                        <option value="">{selected ? t('contact.noTrimHint') : t('contact.pickModelFirst')}</option>
                        {(selected?.variants ?? []).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                      </select>
                    </label>
                    {errText('variant')}
                  </div>
                </div>
              </fieldset>

              <fieldset className="contact__section">
                <legend>{t('contact.secPlace')}</legend>
                <ShowroomPicker
                  idPrefix="contact"
                  showrooms={showrooms.value ?? []}
                  city={city}
                  onCity={(c) => { setCity(c); setShowroomId(''); }}
                  accountCity={(user.city as CityCode | null | undefined) ?? null}
                  value={showroomId}
                  onChange={setShowroomId}
                  hint={t('contact.showroomHint')}
                />
                <label className="contact__field" htmlFor="contact-slot">
                  <span>{t('contact.slotLabel')}</span>
                  <select id="contact-slot" value={slot} onChange={(e) => setSlot(e.target.value)}>
                    <option value="">{t('contact.slotAny')}</option>
                    {CONTACT_TIME_SLOTS.filter((o) => o.code !== 'anytime').map((option) => <option key={option.code} value={option.code}>{contactSlotT(option.code, t)}</option>)}
                  </select>
                </label>
              </fieldset>

              <fieldset className="contact__section">
                <legend>{t('contact.secNote')}</legend>
                <label className="contact__field" htmlFor="contact-note">
                  <span className="sr-only">{t('contact.noteSr')}</span>
                  <textarea id="contact-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} placeholder={t('contact.notePh')} {...invalid('note')} />
                </label>
                {errText('note')}
              </fieldset>

              <label className="contact__check">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} {...invalid('consent')} />
                <span>{t('contact.consent')}</span>
              </label>
              {errText('consent')}
              {error && <p role="alert" className="contact__error">{error}</p>}
              <Button type="submit" variant="primary" disabled={busy}>
                {busy ? t('lead.booking') : t('contact.submit')}
              </Button>
            </form>
          )}
        </div>
      </div>

      <style>{`
        .contact { max-width: 1320px; margin: 0 auto; padding: 24px clamp(16px, 2.4vw, 32px) 64px; }
        .contact__grid { display: grid; grid-template-columns: minmax(0, .92fr) minmax(0, 1.08fr); gap: clamp(28px, 4vw, 56px); align-items: start; }
        .contact__editorial { display: flex; flex-direction: column; gap: 18px; position: sticky; top: 96px; padding-top: 22px; }
        .contact__title { margin: 0; max-width: 16ch; text-wrap: balance; }
        .contact__lede { margin: 0; max-width: 46ch; text-wrap: pretty; }
        .contact__editorial .selcar { margin-top: 8px; }
        .contact__panel { min-width: 0; padding: clamp(22px, 3vw, 36px); border: 1px solid var(--vf-line, #e5e7eb); border-radius: 22px; background: var(--vf-surface, #fff); box-shadow: 0 8px 28px rgba(15, 23, 42, .06); }
        .contact__panel-title { margin: 0; font-size: clamp(22px, 2.2vw, 28px); letter-spacing: -0.02em; }
        .contact__panel-sub { margin: 6px 0 0; color: var(--v-text-muted, #667386); font-size: 14px; }
        .contact__gate { display: flex; flex-direction: column; gap: 12px; }
        .contact__gate p { margin: 0; }
        .contact__form { display: flex; flex-direction: column; gap: 20px; }
        .contact__section { display: flex; flex-direction: column; gap: 12px; margin: 0; padding: 18px 0 0; border: 0; border-top: 1px solid var(--vf-line, #eef0f2); min-width: 0; }
        .contact__section legend { float: left; width: 100%; padding: 0; margin-bottom: 2px; font-size: 12.5px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--v-text-muted, #667386); }
        .contact__section legend + * { clear: both; }
        .contact__pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .contact__pair > * { min-width: 0; }
        .contact__form .vf-input-wrap { display: flex; width: 100%; }
        @media (max-width: 640px) { .contact__pair { grid-template-columns: 1fr; } }
        .contact__field { display: flex; flex-direction: column; gap: 6px; font-weight: 600; font-size: 14px; }
        .contact__field select, .contact__field textarea { padding: 12px 14px; border-radius: 10px; border: 1px solid var(--vf-line, #e5e7eb); font: inherit; background: #fff; min-height: 52px; color: inherit; }
        .contact__field select:disabled { background: var(--v-surface-muted, #f5f6f8); color: var(--v-text-muted, #667386); }
        .contact__field [aria-invalid="true"] { border-color: #d92d20; }
        .contact__field textarea { min-height: 96px; resize: vertical; }
        .contact__check { display: flex; gap: 10px; align-items: flex-start; font-size: 14px; line-height: 1.5; }
        .contact__check input { width: 18px; height: 18px; margin-top: 2px; accent-color: var(--v-text, #0a0a0a); flex: none; }
        .contact__field-error { color: #b42318; font-style: normal; font-size: 12.5px; font-weight: 600; }
        .contact__error { margin: 0; padding: 12px 14px; border-radius: 12px; background: #fff0f0; color: #b42318; border: 1px solid #f7c6c6; font-size: 14px; }
        /* Sent: one centred confirmation card instead of the two-column form layout. */
        .contact--done .contact__grid { grid-template-columns: minmax(0, 1fr); justify-items: center; }
        .contact--done .contact__panel { width: 100%; max-width: 760px; margin-top: clamp(8px, 4vh, 40px); padding: clamp(28px, 4vw, 48px); border-radius: 28px; box-shadow: 0 30px 70px -40px rgba(15, 23, 42, .28); }
        .contact__success { display: flex; flex-direction: column; align-items: center; gap: 28px; text-align: center; animation: contact-rise .6s cubic-bezier(.22, 1, .36, 1) both; }
        .contact__success-head { display: flex; flex-direction: column; align-items: center; gap: 18px; }
        .contact__success-mark { position: relative; flex: none; display: grid; place-items: center; width: 64px; height: 64px; border-radius: 50%; background: #0a0a0a; color: #fff; box-shadow: 0 14px 30px -10px rgba(10, 10, 10, .45); animation: contact-pop .5s cubic-bezier(.34, 1.4, .64, 1) both; }
        .contact__success-mark i { position: absolute; inset: 0; border-radius: 50%; border: 1px solid #0a0a0a; animation: contact-ripple 1.4s ease-out .15s both; }
        .contact__success-mark i + i { animation-duration: 1.1s; animation-delay: .27s; }
        .contact__success-mark path { stroke-dasharray: 1; stroke-dashoffset: 1; animation: contact-draw .45s ease-out .2s forwards; }
        .contact__success-head h2 { margin: 0 0 8px; font-size: clamp(26px, 2.8vw, 34px); letter-spacing: -0.03em; line-height: 1.15; }
        .contact__success-head p { margin: 0 auto; max-width: 46ch; color: var(--v-text-muted, #52525b); line-height: 1.6; text-wrap: balance; }
        .contact__success-head p strong { color: var(--v-text, #0a0a0a); }
        /* Same facts row as the booking confirmation: a small label above each value. */
        .contact__summary { width: 100%; margin: 0; display: flex; border: 1px solid var(--vf-line, #e5e7eb); border-radius: 18px; overflow: hidden; text-align: left; background: var(--v-surface-muted, #fafafa); }
        .contact__summary > div { flex: 1 1 0; display: flex; flex-direction: column; gap: 6px; padding: 16px 18px; min-width: 0; }
        .contact__summary > .contact__fact--showroom { flex-grow: 1.7; }
        .contact__summary > div + div { border-left: 1px solid var(--vf-line, #e5e7eb); }
        .contact__summary dt { font-size: 11.5px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: var(--v-text-muted, #667386); }
        .contact__summary dd { margin: 0; font-size: 16px; font-weight: 700; line-height: 1.3; letter-spacing: -0.01em; min-width: 0; }
        .contact__summary dd small { display: block; margin-top: 4px; color: var(--v-text-muted, #667386); font-size: 13px; font-weight: 500; line-height: 1.45; letter-spacing: 0; }
        .contact__code { font-variant-numeric: tabular-nums; letter-spacing: .04em; }
        /* Next steps run left to right, joined by a line, like a progress track. */
        .contact__steps { width: 100%; list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; counter-reset: step; }
        .contact__steps li { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; padding-top: 40px; counter-increment: step; }
        .contact__steps li::before { content: counter(step); position: absolute; left: 50%; top: 0; transform: translateX(-50%); z-index: 1; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font-size: 12.5px; font-weight: 700; border: 1.5px solid var(--vf-line, #d4d4d8); color: var(--v-text-muted, #667386); background: #fff; box-sizing: border-box; }
        .contact__steps li:not(:last-child)::after { content: ""; position: absolute; top: 13.5px; left: calc(50% + 22px); width: calc(100% - 28px); height: 1.5px; background: var(--vf-line, #e4e4e7); }
        .contact__steps li.is-done::before { content: "✓"; background: #0a0a0a; border-color: #0a0a0a; color: #fff; }
        .contact__steps strong { font-size: 14.5px; }
        .contact__steps span { max-width: 24ch; font-size: 13px; line-height: 1.5; color: var(--v-text-muted, #667386); }
        .contact__success-actions { display: flex; justify-content: center; gap: 10px; flex-wrap: wrap; }
        @keyframes contact-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
        @keyframes contact-pop { from { opacity: 0; transform: scale(.5); } to { opacity: 1; transform: none; } }
        @keyframes contact-ripple { from { opacity: .5; transform: scale(.85); } to { opacity: 0; transform: scale(2.1); } }
        @keyframes contact-draw { to { stroke-dashoffset: 0; } }
        @media (prefers-reduced-motion: reduce) {
          .contact__success, .contact__success-mark { animation: none; }
          .contact__success-mark i { display: none; }
          .contact__success-mark path { animation: none; stroke-dashoffset: 0; }
        }
        @media (max-width: 900px) { .contact__grid { grid-template-columns: 1fr; gap: 28px; } .contact__editorial { position: static; padding-top: 0; } }
        @media (max-width: 560px) {
          .contact__summary { flex-direction: column; }
          .contact__summary > div + div { border-left: 0; border-top: 1px solid var(--vf-line, #e5e7eb); }
          .contact__steps { grid-template-columns: 1fr; gap: 0; text-align: left; }
          .contact__steps li { align-items: flex-start; padding: 0 0 16px 40px; }
          .contact__steps li::before { left: 0; transform: none; }
          .contact__steps li:not(:last-child)::after { top: 28px; left: 13.5px; bottom: 2px; width: 1.5px; height: auto; }
          .contact__success-actions { width: 100%; flex-direction: column; }
          .contact__success-actions > a, .contact__success-actions button { width: 100%; }
        }
      `}</style>
    </div>
  );
}

export default Contact;

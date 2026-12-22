/**
 * Shown after a test drive is booked: what was requested, where and when, and
 * what happens next. Same language as "Hồ sơ tư vấn" (short request code,
 * journey steps), so the customer recognises the request there later.
 */
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { fadeUp } from '../../lib/motion';
import { shortRequestCode } from '../../lib/format';
import { timeSlotLabel } from '../../lib/slots';
import type { Showroom, TestDriveResponse } from '../../types/api';
import './BookingConfirmation.css';

// No dict keys for the first three journey steps yet — kept as source VI until keys are added.
const UNMAPPED_STEPS = ['Đã gửi yêu cầu', 'Tư vấn viên gọi xác nhận', 'Lái thử tại showroom'];

export function BookingConfirmation({ booking, vehicleLabel, colorName, slot, showroom, contact, onBookAnother }: {
  booking: TestDriveResponse;
  vehicleLabel: string;
  colorName?: string | null;
  slot?: string | null;
  showroom?: Showroom | null;
  contact: { name: string; phone: string };
  onBookAnother: () => void;
}) {
  const { t } = useTranslation();
  const day = new Date(`${booking.requested_date}T00:00:00`);
  const weekday = day.toLocaleDateString('vi-VN', { weekday: 'long' });
  const date = day.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const steps = [...UNMAPPED_STEPS, t('lead.doneBtn')];

  return (
    <motion.section className="tdok" role="status" aria-labelledby="tdok-title" variants={fadeUp} initial="hidden" animate="show">
      <header className="tdok__head">
        <span className="tdok__badge" aria-hidden="true">
          <i /><i />
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path className="tdok__check" d="M5 12.5 10 17.5 19 7.5" />
          </svg>
        </span>
        <h2 id="tdok-title">{t('lead.bookedTitle')}</h2>
        <p>Tư vấn viên{showroom ? ` của ${showroom.name}` : ''} sẽ gọi <strong>{contact.phone}</strong> để xác nhận lịch hẹn.</p>
        <span className="tdok__code">{t('lead.bookCode')} <strong>{shortRequestCode(booking.lead_id)}</strong></span>
      </header>

      <div className="tdok__when">
        <div>
          <small>{t('lead.date')}</small>
          <strong>{date}</strong>
          <span>{weekday}</span>
        </div>
        <div>
          <small>Khung giờ</small>
          <strong>{timeSlotLabel(slot) ?? 'Theo lịch showroom'}</strong>
          <span>Chờ xác nhận</span>
        </div>
      </div>

      <dl className="tdok__facts">
        <div><dt>Xe lái thử</dt><dd>{vehicleLabel}{colorName ? <small>Màu {colorName}</small> : null}</dd></div>
        {showroom && (
          <div className="tdok__fact--showroom"><dt>Showroom</dt><dd>{showroom.name}<small>{showroom.address}</small></dd></div>
        )}
        <div><dt>Người lái thử</dt><dd>{contact.name}<small>{contact.phone}</small></dd></div>
      </dl>

      <ol className="tdok__steps" aria-label="Các bước tiếp theo">
        {steps.map((label, i) => (
          <li key={label} className={i === 0 ? 'is-done' : i === 1 ? 'is-current' : undefined} aria-current={i === 1 ? 'step' : undefined}>
            <span className="tdok__dot" aria-hidden="true" />
            <span>{label}</span>
          </li>
        ))}
      </ol>

      <div className="tdok__actions">
        <Link to="/my-leads" className="v-btn">Xem hồ sơ tư vấn<span className="v-btn__arrow" aria-hidden="true">→</span></Link>
        <button type="button" className="v-pillbtn" onClick={onBookAnother}>Đặt thêm lịch khác</button>
      </div>
    </motion.section>
  );
}

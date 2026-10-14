/**
 * Area first, then showroom. When the account already has an area it is shown
 * as a fact ("theo hồ sơ") with a change link, so the customer only picks one
 * of that city's showrooms; without one, the area select comes first.
 * Showrooms are radio cards carrying name, address and opening hours.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CityCode, Showroom } from '../../types/api';
import { cityLabelT } from '../../lib/slots';
import './ShowroomPicker.css';

export function ShowroomPicker({
  idPrefix, showrooms, city, onCity, accountCity, value, onChange, hint, cityError, showroomError,
}: {
  idPrefix: string;
  showrooms: Showroom[];
  city: CityCode | '';
  onCity: (city: CityCode | '') => void;
  /** The area saved on the account, if any. */
  accountCity: CityCode | null;
  value: string;
  onChange: (showroomId: string) => void;
  /** Shown under the cards (e.g. what happens when none is picked). */
  hint?: string;
  cityError?: string;
  showroomError?: string;
}) {
  const { t } = useTranslation();
  const [editingCity, setEditingCity] = useState(false);
  const fromAccount = Boolean(accountCity) && city === accountCity && !editingCity;
  const options = city ? showrooms.filter((sr) => sr.city === city) : [];

  return (
    <div className="srpick">
      {fromAccount ? (
        <div className="srpick__area">
          <span className="srpick__area-label">Khu vực</span>
          <strong>{cityLabelT(city, t)}</strong>
          <span className="srpick__area-note">theo hồ sơ của bạn</span>
          <button type="button" className="srpick__change" onClick={() => setEditingCity(true)}>Đổi</button>
        </div>
      ) : (
        <label className="srpick__field" htmlFor={`${idPrefix}-city`}>
          <span>Tỉnh / Thành phố</span>
          <select
            id={`${idPrefix}-city`}
            value={city}
            onChange={(e) => onCity(e.target.value as CityCode | '')}
            aria-invalid={cityError ? true : undefined}
            aria-describedby={cityError ? `${idPrefix}-err-city` : undefined}
          >
            <option value="">Chọn khu vực</option>
            <option value="hcm">{cityLabelT('hcm', t)}</option>
            <option value="hn">{cityLabelT('hn', t)}</option>
          </select>
        </label>
      )}
      {cityError && <em role="alert" id={`${idPrefix}-err-city`} className="srpick__error">{cityError}</em>}

      <div className="srpick__list" role="radiogroup" aria-label="Chọn showroom" aria-invalid={showroomError ? true : undefined}>
        {!city && <p className="srpick__empty">Chọn khu vực để xem các showroom.</p>}
        {options.map((sr) => (
          <label key={sr.id} className={`srpick__card${value === sr.id ? ' is-active' : ''}`}>
            <input type="radio" name={`${idPrefix}-showroom`} value={sr.id} checked={value === sr.id} onChange={() => onChange(sr.id)} />
            <span className="srpick__text">
              <strong>{sr.name}</strong>
              <small>{sr.address}</small>
              {sr.opening_hours && <small className="srpick__hours">{sr.opening_hours}</small>}
            </span>
          </label>
        ))}
      </div>
      {showroomError && <em role="alert" className="srpick__error">{showroomError}</em>}
      {city && hint && !value && <small className="srpick__hint">{hint}</small>}
      {city && value && hint && (
        <button type="button" className="srpick__change srpick__clear" onClick={() => onChange('')}>Bỏ chọn showroom</button>
      )}
    </div>
  );
}

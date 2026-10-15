/**
 * Admin: models and their trims. Pick a model on the left; its trims show as
 * cards with price, seats, range and battery, plus the detailed spec list.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  deleteAdminFact,
  fetchAdminFacts,
  fetchAdminVariants,
  fetchAdminVehicles,
  saveAdminFact,
  updateAdminVariant,
  updateAdminVehicle,
} from '../../api/adminApi';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Spinner } from '../../components/ui/Spinner';
import { formatPriceVnd } from '../../lib/format';
import { catalogImageFor } from '../../lib/media';
import { AdminModelList } from '../../components/admin/AdminModelList';
import type { AdminFactItem, AdminVariantItem, AdminVehicleItem } from '../../types/api';

export function AdminCatalog() {
  const { t } = useTranslation();
  const [vehicles, setVehicles] = useState<AdminVehicleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedVehicle, setSelectedVehicle] = useState<AdminVehicleItem | null>(null);
  const [variants, setVariants] = useState<AdminVariantItem[]>([]);
  const [variantsLoading, setVariantsLoading] = useState(false);

  // Edit Vehicle Modal
  const [editingVehicle, setEditingVehicle] = useState<AdminVehicleItem | null>(null);
  const [vehicleName, setVehicleName] = useState('');
  const [vehicleBodyType, setVehicleBodyType] = useState('');
  const [vehicleActive, setVehicleActive] = useState(true);

  // Edit Variant Modal
  const [editingVariant, setEditingVariant] = useState<AdminVariantItem | null>(null);
  const [variantPrice, setVariantPrice] = useState<number>(0);
  const [variantSeats, setVariantSeats] = useState<number>(5);
  const [variantRange, setVariantRange] = useState<number>(0);
  const [variantBattery, setVariantBattery] = useState<number>(0);
  const [variantActive, setVariantActive] = useState(true);

  // Manage Facts Modal
  const [managingFactsVariant, setManagingFactsVariant] = useState<AdminVariantItem | null>(null);
  const [facts, setFacts] = useState<AdminFactItem[]>([]);
  const [factsLoading, setFactsLoading] = useState(false);
  const [newFactAttr, setNewFactAttr] = useState('');
  const [newFactValueText, setNewFactValueText] = useState('');
  const [newFactValueNum, setNewFactValueNum] = useState<string>('');
  const [newFactUnit, setNewFactUnit] = useState('');
  const [factFilter, setFactFilter] = useState('');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    loadVehicles();
  }, []);

  async function loadVehicles() {
    setLoading(true);
    try {
      const data = await fetchAdminVehicles();
      setVehicles(data);
      if (data.length > 0 && !selectedVehicle) {
        selectVehicle(data[0]);
      }
    } catch {
      setFeedback('Không thể tải danh sách xe.');
    } finally {
      setLoading(false);
    }
  }

  async function selectVehicle(v: AdminVehicleItem) {
    setSelectedVehicle(v);
    setVariantsLoading(true);
    try {
      const data = await fetchAdminVariants(v.id);
      setVariants(data);
    } catch {
      setFeedback('Không thể tải danh sách phiên bản.');
    } finally {
      setVariantsLoading(false);
    }
  }

  function openEditVehicle(v: AdminVehicleItem) {
    setEditingVehicle(v);
    setVehicleName(v.name);
    setVehicleBodyType(v.body_type || '');
    setVehicleActive(v.active);
  }

  async function handleSaveVehicle() {
    if (!editingVehicle) return;
    setSaving(true);
    try {
      const updated = await updateAdminVehicle(editingVehicle.id, {
        name: vehicleName,
        body_type: vehicleBodyType || null,
        active: vehicleActive,
      });
      setVehicles((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (selectedVehicle?.id === updated.id) {
        setSelectedVehicle(updated);
      }
      setEditingVehicle(null);
      setFeedback('Đã cập nhật thông tin dòng xe.');
    } catch {
      setFeedback('Lỗi cập nhật dòng xe.');
    } finally {
      setSaving(false);
    }
  }

  function openEditVariant(v: AdminVariantItem) {
    setEditingVariant(v);
    setVariantPrice(v.price_vnd);
    setVariantSeats(v.seat_count);
    setVariantRange(v.range_km || 0);
    setVariantBattery(v.battery_kwh || 0);
    setVariantActive(v.active);
  }

  async function handleSaveVariant() {
    if (!editingVariant) return;
    setSaving(true);
    try {
      const updated = await updateAdminVariant(editingVariant.id, {
        price_vnd: variantPrice,
        seat_count: variantSeats,
        range_km: variantRange > 0 ? variantRange : null,
        battery_kwh: variantBattery > 0 ? variantBattery : null,
        active: variantActive,
      });
      setVariants((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setEditingVariant(null);
      setFeedback(`Đã cập nhật phiên bản ${updated.name}.`);
    } catch {
      setFeedback('Lỗi cập nhật phiên bản.');
    } finally {
      setSaving(false);
    }
  }

  async function openFactsModal(v: AdminVariantItem) {
    setManagingFactsVariant(v);
    setFactsLoading(true);
    try {
      const list = await fetchAdminFacts(v.id);
      setFacts(list);
    } catch {
      setFeedback('Không thể tải thông số kỹ thuật.');
    } finally {
      setFactsLoading(false);
    }
  }

  async function handleAddFact() {
    if (!managingFactsVariant || !newFactAttr.trim()) return;
    setSaving(true);
    try {
      const numVal = newFactValueNum.trim() !== '' ? parseFloat(newFactValueNum) : null;
      const created = await saveAdminFact(managingFactsVariant.id, {
        attribute: newFactAttr.trim(),
        value_text: newFactValueText.trim() || null,
        value_numeric: numVal,
        unit: newFactUnit.trim() || null,
      });
      setFacts((prev) => {
        const filtered = prev.filter((f) => f.attribute !== created.attribute);
        return [...filtered, created];
      });
      setNewFactAttr('');
      setNewFactValueText('');
      setNewFactValueNum('');
      setNewFactUnit('');
      setFeedback('Đã lưu thông số kỹ thuật.');
    } catch {
      setFeedback('Lỗi lưu thông số kỹ thuật.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteFact(factId: string) {
    try {
      await deleteAdminFact(factId);
      setFacts((prev) => prev.filter((f) => f.id !== factId));
      setFeedback('Đã xóa thông số kỹ thuật.');
    } catch {
      setFeedback('Lỗi xóa thông số.');
    }
  }

  const factQuery = factFilter.trim().toLowerCase();
  const shownFacts = facts
    .filter((f) => !factQuery || `${f.attribute} ${f.value_text ?? ''} ${f.value_numeric ?? ''}`.toLowerCase().includes(factQuery))
    .sort((a, b) => a.attribute.localeCompare(b.attribute));
  const heroImage = selectedVehicle ? catalogImageFor(selectedVehicle.id) : null;

  return (
    <div className="consult__page">
      <header className="awb-page-head">
        <h1>{t('staff.catalog')}</h1>
      </header>

      {feedback && (
        <div className="awb-feedback" role="status">
          <span>{feedback}</span>
          <button type="button" aria-label="Đóng thông báo" onClick={() => setFeedback(null)}>×</button>
        </div>
      )}

      {loading ? (
        <Spinner label="Đang tải danh mục xe..." />
      ) : (
        <div className="awb">
          <AdminModelList items={vehicles} selectedId={selectedVehicle?.id} onSelect={(item) => selectVehicle(vehicles.find((v) => v.id === item.id)!)} />

          <div className="awb-main">
            {selectedVehicle && (
              <>
                <section className="awb-panel awb-hero">
                  <div className="awb-hero__img">{heroImage && <img src={heroImage} alt="" decoding="async" />}</div>
                  <div>
                    <h2>{selectedVehicle.name}</h2>
                    <div className="awb-hero__meta">
                      <span className={`awb-pill ${selectedVehicle.active ? 'awb-pill--on' : 'awb-pill--off'}`}>{selectedVehicle.active ? 'Đang kinh doanh' : 'Ngừng bán'}</span>
                      <span>Phân khúc: <strong>{selectedVehicle.body_type || 'Chưa đặt'}</strong></span>
                      <span>{selectedVehicle.variant_count} phiên bản · {selectedVehicle.asset_count} ảnh</span>
                      <span>Mã <code>{selectedVehicle.id}</code></span>
                    </div>
                  </div>
                  <button type="button" className="awb-btn" onClick={() => openEditVehicle(selectedVehicle)}>Sửa dòng xe</button>
                </section>

                <section className="awb-panel">
                  <h3>Phiên bản</h3>
                  {variantsLoading ? (
                    <Spinner label="Đang tải các phiên bản..." />
                  ) : variants.length === 0 ? (
                    <p className="consult__muted">Dòng xe này chưa có phiên bản.</p>
                  ) : (
                    <div className="awb-trims">
                      {variants.map((item) => (
                        <article key={item.id} className="awb-trim">
                          <div className="awb-trim__head">
                            <div>
                              <strong>{item.name}</strong>
                              <code>{item.id}</code>
                            </div>
                            <span className={`awb-pill ${item.active ? 'awb-pill--on' : 'awb-pill--off'}`}>{item.active ? 'Đang bán' : 'Ẩn'}</span>
                          </div>
                          <dl className="awb-trim__specs">
                            <div><dt>Giá niêm yết</dt><dd>{formatPriceVnd(item.price_vnd)}</dd></div>
                            <div><dt>Số chỗ</dt><dd>{item.seat_count} chỗ</dd></div>
                            <div><dt>Tầm hoạt động</dt><dd>{item.range_km ? `${item.range_km} km` : '—'}</dd></div>
                            <div><dt>Pin</dt><dd>{item.battery_kwh ? `${item.battery_kwh} kWh` : '—'}</dd></div>
                          </dl>
                          <div className="awb-trim__actions">
                            <button type="button" className="awb-btn awb-btn--sm awb-btn--primary" onClick={() => openEditVariant(item)}>Sửa giá & thông số chính</button>
                            <button type="button" className="awb-btn awb-btn--sm" onClick={() => openFactsModal(item)}>Thông số chi tiết ({item.fact_count})</button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      )}

      {/* Edit Vehicle Modal */}
      {editingVehicle && (
        <Modal
          isOpen={true}
          onClose={() => setEditingVehicle(null)}
          title={`Sửa dòng xe: ${editingVehicle.name}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Input
              label="Tên dòng xe"
              value={vehicleName}
              onChange={(e) => setVehicleName(e.target.value)}
              required
            />
            <Input
              label="Phân khúc"
              value={vehicleBodyType}
              onChange={(e) => setVehicleBodyType(e.target.value)}
              placeholder="Mini SUV, SUV-A, SUV-D..."
            />
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={vehicleActive}
                onChange={(e) => setVehicleActive(e.target.checked)}
              />
              <strong>Đang kinh doanh (hiện trên showroom)</strong>
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <Button variant="secondary" onClick={() => setEditingVehicle(null)}>
                Hủy
              </Button>
              <Button variant="primary" onClick={handleSaveVehicle} disabled={saving}>
                {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Edit Variant Specs Modal */}
      {editingVariant && (
        <Modal
          isOpen={true}
          onClose={() => setEditingVariant(null)}
          title={`Sửa thông số: ${editingVariant.name}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Input
              label="Giá niêm yết (VNĐ)"
              type="number"
              value={variantPrice}
              onChange={(e) => setVariantPrice(Number(e.target.value))}
              required
            />
            <Input
              label="Số chỗ ngồi"
              type="number"
              value={variantSeats}
              onChange={(e) => setVariantSeats(Number(e.target.value))}
              required
            />
            <Input
              label="Tầm hoạt động (km)"
              type="number"
              value={variantRange}
              onChange={(e) => setVariantRange(Number(e.target.value))}
            />
            <Input
              label="Dung lượng pin khả dụng (kWh)"
              type="number"
              value={variantBattery}
              onChange={(e) => setVariantBattery(Number(e.target.value))}
            />
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={variantActive}
                onChange={(e) => setVariantActive(e.target.checked)}
              />
              <strong>Kích hoạt phiên bản này</strong>
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <Button variant="secondary" onClick={() => setEditingVariant(null)}>
                Hủy
              </Button>
              <Button variant="primary" onClick={handleSaveVariant} disabled={saving}>
                {saving ? 'Đang lưu...' : 'Lưu thông số'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Technical Facts Modal */}
      {managingFactsVariant && (
        <Modal
          isOpen={true}
          onClose={() => setManagingFactsVariant(null)}
          title={`Thông số chi tiết · ${managingFactsVariant.name}`}
        >
          <div className="awb-facts">
            <div className="awb-facts__form">
              <label>Mã thông số<input value={newFactAttr} onChange={(e) => setNewFactAttr(e.target.value)} placeholder="length_mm" /></label>
              <label>Giá trị chữ<input value={newFactValueText} onChange={(e) => setNewFactValueText(e.target.value)} placeholder="30 phút sạc nhanh" /></label>
              <label>Giá trị số<input type="number" value={newFactValueNum} onChange={(e) => setNewFactValueNum(e.target.value)} placeholder="3190" /></label>
              <label>Đơn vị<input value={newFactUnit} onChange={(e) => setNewFactUnit(e.target.value)} placeholder="mm" /></label>
              <button type="button" className="awb-btn awb-btn--primary" onClick={handleAddFact} disabled={saving || !newFactAttr}>Lưu</button>
            </div>
            <input className="awb-facts__search" type="search" value={factFilter} onChange={(e) => setFactFilter(e.target.value)} placeholder={`Tìm trong ${facts.length} thông số`} aria-label="Tìm thông số" />
            {factsLoading ? (
              <Spinner label="Đang tải..." />
            ) : shownFacts.length === 0 ? (
              <p className="consult__muted">Không có thông số phù hợp.</p>
            ) : (
              <ul className="awb-facts__list">
                {shownFacts.map((f) => (
                  <li key={f.id}>
                    <code>{f.attribute}</code>
                    <span>{f.value_text || (f.value_numeric ?? '—')}{f.unit ? ` ${f.unit}` : ''}</span>
                    <button type="button" onClick={() => handleDeleteFact(f.id)}>Xóa</button>
                  </li>
                ))}
              </ul>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
              <Button variant="secondary" onClick={() => setManagingFactsVariant(null)}>
                Đóng
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

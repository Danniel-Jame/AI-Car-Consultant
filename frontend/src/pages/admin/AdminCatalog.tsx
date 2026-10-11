import { useEffect, useState } from 'react';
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
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Spinner } from '../../components/ui/Spinner';
import { formatPriceVnd } from '../../lib/format';
import type { AdminFactItem, AdminVariantItem, AdminVehicleItem } from '../../types/api';

export function AdminCatalog() {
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

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, margin: '0 0 6px 0', color: '#0f172a' }}>
            Quản lý Dòng xe & Thông số kỹ thuật
          </h1>
          <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>
            Chỉnh sửa giá bán, pin, tầm vận hành quãng đường và các thông số kỹ thuật của từng phiên bản.
          </p>
        </div>
      </div>

      {feedback && (
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 16px', color: '#166534', marginBottom: 20, fontSize: 13, display: 'flex', justifyContent: 'space-between' }}>
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#166534', fontWeight: 700 }}>✕</button>
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
          <Spinner label="Đang tải danh mục xe..." />
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 24, alignItems: 'start' }}>
          {/* Vehicles List */}
          <Card padding="md">
            <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 14px 0', color: '#0f172a' }}>
              Danh mục Xe ({vehicles.length})
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {vehicles.map((v) => {
                const isSelected = selectedVehicle?.id === v.id;
                return (
                  <div
                    key={v.id}
                    onClick={() => selectVehicle(v)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 8,
                      cursor: 'pointer',
                      background: isSelected ? '#eff6ff' : '#ffffff',
                      border: isSelected ? '1px solid #bfdbfe' : '1px solid #f1f5f9',
                      transition: 'all 0.15s ease',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14, color: isSelected ? '#1d4ed8' : '#0f172a' }}>
                        {v.name}
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>
                        {v.body_type || 'SUV'} · {v.variant_count} phiên bản
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span
                        style={{
                          display: 'inline-block',
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: v.active ? '#22c55e' : '#cbd5e1',
                        }}
                        title={v.active ? 'Đang kinh doanh' : 'Tạm dừng'}
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditVehicle(v);
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          cursor: 'pointer',
                          fontSize: 13,
                          padding: 4,
                          color: '#64748b',
                        }}
                        title="Chỉnh sửa dòng xe"
                      >
                        ✏️
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Variants of Selected Vehicle */}
          <div>
            {selectedVehicle && (
              <Card padding="lg">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, paddingBottom: 16, borderBottom: '1px solid #f1f5f9' }}>
                  <div>
                    <h2 style={{ fontSize: 20, fontWeight: 800, margin: '0 0 4px 0', color: '#0f172a' }}>
                      {selectedVehicle.name}
                    </h2>
                    <div style={{ fontSize: 13, color: '#64748b' }}>
                      Mã: <code>{selectedVehicle.id}</code> | Phân khúc: <strong>{selectedVehicle.body_type || 'N/A'}</strong> | Trạng thái:{' '}
                      <span style={{ color: selectedVehicle.active ? '#16a34a' : '#64748b', fontWeight: 600 }}>
                        {selectedVehicle.active ? 'Đang kinh doanh' : 'Tạm ngừng'}
                      </span>
                    </div>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => openEditVehicle(selectedVehicle)}>
                    Sửa thông tin xe
                  </Button>
                </div>

                <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 16px 0', color: '#0f172a' }}>
                  Danh sách Phiên bản & Thông số
                </h3>

                {variantsLoading ? (
                  <div style={{ padding: '40px 0', textAlign: 'center' }}>
                    <Spinner label="Đang tải các phiên bản..." />
                  </div>
                ) : variants.length === 0 ? (
                  <div style={{ padding: '32px 0', textAlign: 'center', color: '#64748b' }}>
                    Chưa có phiên bản nào cho dòng xe này.
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', color: '#475569', borderBottom: '1px solid #e2e8f0' }}>
                          <th style={{ padding: '10px 14px', fontWeight: 600 }}>Tên phiên bản</th>
                          <th style={{ padding: '10px 14px', fontWeight: 600 }}>Giá niêm yết</th>
                          <th style={{ padding: '10px 14px', fontWeight: 600 }}>Số chỗ</th>
                          <th style={{ padding: '10px 14px', fontWeight: 600 }}>Tầm hoạt động</th>
                          <th style={{ padding: '10px 14px', fontWeight: 600 }}>Pin</th>
                          <th style={{ padding: '10px 14px', fontWeight: 600 }}>Trạng thái</th>
                          <th style={{ padding: '10px 14px', fontWeight: 600, textAlign: 'right' }}>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {variants.map((varItem) => (
                          <tr key={varItem.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '12px 14px', fontWeight: 700, color: '#0f172a' }}>
                              {varItem.name}
                              <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 400 }}>{varItem.id}</div>
                            </td>
                            <td style={{ padding: '12px 14px', fontWeight: 600, color: '#1e3a8a' }}>
                              {formatPriceVnd(varItem.price_vnd)}
                            </td>
                            <td style={{ padding: '12px 14px' }}>{varItem.seat_count} chỗ</td>
                            <td style={{ padding: '12px 14px' }}>
                              {varItem.range_km ? `${varItem.range_km} km` : '–'}
                            </td>
                            <td style={{ padding: '12px 14px' }}>
                              {varItem.battery_kwh ? `${varItem.battery_kwh} kWh` : '–'}
                            </td>
                            <td style={{ padding: '12px 14px' }}>
                              <span
                                style={{
                                  display: 'inline-block',
                                  padding: '2px 8px',
                                  borderRadius: 999,
                                  fontSize: 11,
                                  fontWeight: 600,
                                  background: varItem.active ? '#dcfce7' : '#f1f5f9',
                                  color: varItem.active ? '#15803d' : '#64748b',
                                }}
                              >
                                {varItem.active ? 'Kinh doanh' : 'Ẩn'}
                              </span>
                            </td>
                            <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', gap: 6 }}>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => openEditVariant(varItem)}
                                >
                                  Sửa Specs
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openFactsModal(varItem)}
                                >
                                  Chi tiết kỹ thuật ({varItem.fact_count})
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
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
              label="Phân khúc xe (Body Type)"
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
              <strong>Kinh doanh (Active trên Showroom)</strong>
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
                {saving ? 'Đang lưu...' : 'Cập nhật Thông số'}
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
          title={`Thông số kỹ thuật chi tiết: ${managingFactsVariant.name}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Add new fact form */}
            <div style={{ background: '#f8fafc', padding: 14, borderRadius: 8, border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10, color: '#0f172a' }}>
                + Thêm / Cập nhật Thông số mới
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
                <Input
                  label="Mã thuộc tính (Attribute)"
                  value={newFactAttr}
                  onChange={(e) => setNewFactAttr(e.target.value)}
                  placeholder="length_mm, max_power_hp, charging_time..."
                />
                <Input
                  label="Đơn vị (Unit)"
                  value={newFactUnit}
                  onChange={(e) => setNewFactUnit(e.target.value)}
                  placeholder="mm, hp, phút, kg..."
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
                <Input
                  label="Giá trị chữ (Text)"
                  value={newFactValueText}
                  onChange={(e) => setNewFactValueText(e.target.value)}
                  placeholder="Ví dụ: 30 phút sạc nhanh"
                />
                <Input
                  label="Giá trị số (Numeric)"
                  type="number"
                  value={newFactValueNum}
                  onChange={(e) => setNewFactValueNum(e.target.value)}
                  placeholder="Ví dụ: 3190"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button size="sm" variant="primary" onClick={handleAddFact} disabled={saving || !newFactAttr}>
                  Lưu thông số
                </Button>
              </div>
            </div>

            {/* List of facts */}
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8, color: '#0f172a' }}>
                Danh sách Thông số hiện có ({facts.length})
              </div>
              {factsLoading ? (
                <div style={{ padding: '20px 0', textAlign: 'center' }}>
                  <Spinner label="Đang tải..." />
                </div>
              ) : facts.length === 0 ? (
                <div style={{ color: '#64748b', fontSize: 13, padding: '12px 0' }}>
                  Chưa có thông số kỹ thuật nào.
                </div>
              ) : (
                <div style={{ maxHeight: 320, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead>
                      <tr style={{ background: '#f1f5f9', color: '#475569' }}>
                        <th style={{ padding: '8px 10px', textAlign: 'left' }}>Thuộc tính</th>
                        <th style={{ padding: '8px 10px', textAlign: 'left' }}>Giá trị</th>
                        <th style={{ padding: '8px 10px', textAlign: 'left' }}>Đơn vị</th>
                        <th style={{ padding: '8px 10px', textAlign: 'right' }}>Xóa</th>
                      </tr>
                    </thead>
                    <tbody>
                      {facts.map((f) => (
                        <tr key={f.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '8px 10px', fontWeight: 600 }}>{f.attribute}</td>
                          <td style={{ padding: '8px 10px' }}>{f.value_text || f.value_numeric || '–'}</td>
                          <td style={{ padding: '8px 10px', color: '#64748b' }}>{f.unit || '–'}</td>
                          <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                            <button
                              type="button"
                              onClick={() => handleDeleteFact(f.id)}
                              style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700 }}
                            >
                              ✕
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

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

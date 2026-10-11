import { useEffect, useState } from 'react';
import {
  addAdminAsset,
  deleteAdminAsset,
  deleteAdminColor,
  fetchAdminAssets,
  fetchAdminColors,
  fetchAdminVariants,
  fetchAdminVehicles,
  saveAdminColor,
  updateAdminAsset,
} from '../../api/adminApi';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Spinner } from '../../components/ui/Spinner';
import type { AdminAssetItem, AdminColorItem, AdminVariantItem, AdminVehicleItem } from '../../types/api';

export function AdminMedia() {
  const [vehicles, setVehicles] = useState<AdminVehicleItem[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [variants, setVariants] = useState<AdminVariantItem[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');

  const [activeTab, setActiveTab] = useState<'media' | 'colors'>('media');

  // Colors state
  const [colors, setColors] = useState<AdminColorItem[]>([]);
  const [colorsLoading, setColorsLoading] = useState(false);
  const [newColorId, setNewColorId] = useState('');
  const [newColorName, setNewColorName] = useState('');
  const [newColorType, setNewColorType] = useState('EXTERIOR');

  // Assets state
  const [assets, setAssets] = useState<AdminAssetItem[]>([]);
  const [assetsLoading, setAssetsLoading] = useState(false);

  // Add Asset Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newAssetUrl, setNewAssetUrl] = useState('');
  const [newAssetType, setNewAssetType] = useState('VEHICLE_EXTERIOR');
  const [newAssetColor, setNewAssetColor] = useState('');
  const [newAssetPrimary, setNewAssetPrimary] = useState(false);
  const [newAssetIsAi, setNewAssetIsAi] = useState(false);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    fetchAdminVehicles().then((data) => {
      setVehicles(data);
      if (data.length > 0) {
        setSelectedVehicleId(data[0].id);
      }
    });
  }, []);

  useEffect(() => {
    if (!selectedVehicleId) return;
    fetchAdminVariants(selectedVehicleId).then((data) => {
      setVariants(data);
      if (data.length > 0) {
        setSelectedVariantId(data[0].id);
      } else {
        setSelectedVariantId('');
      }
    });
    loadColors(selectedVehicleId);
  }, [selectedVehicleId]);

  useEffect(() => {
    if (selectedVariantId) {
      loadAssets(selectedVariantId);
    } else {
      setAssets([]);
    }
  }, [selectedVariantId]);

  async function loadColors(vehId: string) {
    setColorsLoading(true);
    try {
      const data = await fetchAdminColors(vehId);
      setColors(data);
    } catch {
      setFeedback('Không thể tải bảng màu.');
    } finally {
      setColorsLoading(false);
    }
  }

  async function loadAssets(varId: string) {
    setAssetsLoading(true);
    try {
      const data = await fetchAdminAssets(varId);
      setAssets(data);
    } catch {
      setFeedback('Không thể tải thư viện ảnh.');
    } finally {
      setAssetsLoading(false);
    }
  }

  async function handleAddColor() {
    if (!newColorId.trim() || !newColorName.trim()) return;
    setSaving(true);
    try {
      const created = await saveAdminColor(selectedVehicleId, {
        id: newColorId.trim(),
        name: newColorName.trim(),
        color_type: newColorType,
      });
      setColors((prev) => {
        const filtered = prev.filter((c) => c.id !== created.id);
        return [...filtered, created];
      });
      setNewColorId('');
      setNewColorName('');
      setFeedback('Đã thêm màu xe mới.');
    } catch {
      setFeedback('Lỗi thêm màu xe.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteColor(colorId: string) {
    try {
      await deleteAdminColor(colorId);
      setColors((prev) => prev.filter((c) => c.id !== colorId));
      setFeedback('Đã xóa màu xe.');
    } catch {
      setFeedback('Lỗi xóa màu xe.');
    }
  }

  async function handleAddAsset() {
    if (!selectedVariantId || !newAssetUrl.trim()) return;
    setSaving(true);
    try {
      const created = await addAdminAsset(selectedVariantId, {
        url: newAssetUrl.trim(),
        asset_type: newAssetType,
        color_code: newAssetColor || null,
        is_primary: newAssetPrimary,
        metadata_json: { is_ai: newAssetIsAi },
      });
      setAssets((prev) => [...prev, created]);
      setShowAddModal(false);
      setNewAssetUrl('');
      setNewAssetPrimary(false);
      setFeedback('Đã thêm ảnh media mới.');
    } catch {
      setFeedback('Lỗi thêm ảnh media.');
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateAssetColor(asset: AdminAssetItem, newCode: string) {
    try {
      const updated = await updateAdminAsset(asset.id, {
        color_code: newCode || null,
      });
      setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setFeedback('Đã cập nhật mã màu cho ảnh.');
    } catch {
      setFeedback('Lỗi cập nhật ảnh.');
    }
  }

  async function handleTogglePrimary(asset: AdminAssetItem) {
    try {
      const updated = await updateAdminAsset(asset.id, {
        is_primary: !asset.is_primary,
      });
      setAssets((prev) =>
        prev.map((a) => {
          if (a.id === updated.id) return updated;
          if (updated.is_primary && a.asset_type === updated.asset_type) {
            return { ...a, is_primary: false };
          }
          return a;
        }),
      );
      setFeedback('Đã cập nhật ảnh đại diện chính.');
    } catch {
      setFeedback('Lỗi cập nhật ảnh chính.');
    }
  }

  async function handleDeleteAsset(assetId: string) {
    try {
      await deleteAdminAsset(assetId);
      setAssets((prev) => prev.filter((a) => a.id !== assetId));
      setFeedback('Đã xóa ảnh media.');
    } catch {
      setFeedback('Lỗi xóa ảnh.');
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, margin: '0 0 6px 0', color: '#0f172a' }}>
            Quản lý Màu sắc & Thư viện Ảnh Media
          </h1>
          <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>
            Quản lý bảng màu ngoại thất/nội thất, phân loại ảnh thật vs AI Concept, gán mã màu và ảnh đại diện.
          </p>
        </div>
      </div>

      {feedback && (
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 16px', color: '#166534', marginBottom: 20, fontSize: 13, display: 'flex', justifyContent: 'space-between' }}>
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#166534', fontWeight: 700 }}>✕</button>
        </div>
      )}

      {/* Selectors Bar */}
      <Card padding="md" style={{ marginBottom: 24, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>Chọn Dòng xe:</label>
          <select
            value={selectedVehicleId}
            onChange={(e) => setSelectedVehicleId(e.target.value)}
            style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, fontWeight: 600, background: '#fff' }}
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.id})
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>Chọn Phiên bản:</label>
          <select
            value={selectedVariantId}
            onChange={(e) => setSelectedVariantId(e.target.value)}
            disabled={variants.length === 0}
            style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, fontWeight: 600, background: '#fff' }}
          >
            {variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.id})
              </option>
            ))}
          </select>
        </div>

        {/* Tab switch */}
        <div style={{ marginLeft: 'auto', display: 'flex', background: '#f1f5f9', borderRadius: 8, padding: 4 }}>
          <button
            type="button"
            onClick={() => setActiveTab('media')}
            style={{
              padding: '6px 14px',
              borderRadius: 6,
              border: 'none',
              background: activeTab === 'media' ? '#ffffff' : 'transparent',
              color: activeTab === 'media' ? '#0f172a' : '#64748b',
              fontWeight: 700,
              fontSize: 13,
              cursor: 'pointer',
              boxShadow: activeTab === 'media' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
            }}
          >
            🖼️ Thư viện Ảnh ({assets.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('colors')}
            style={{
              padding: '6px 14px',
              borderRadius: 6,
              border: 'none',
              background: activeTab === 'colors' ? '#ffffff' : 'transparent',
              color: activeTab === 'colors' ? '#0f172a' : '#64748b',
              fontWeight: 700,
              fontSize: 13,
              cursor: 'pointer',
              boxShadow: activeTab === 'colors' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
            }}
          >
            🎨 Bảng Màu sắc ({colors.length})
          </button>
        </div>
      </Card>

      {/* Tab: Media Gallery */}
      {activeTab === 'media' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0f172a' }}>
              Tài nguyên Ảnh của Phiên bản ({assets.length})
            </h3>
            <Button variant="primary" size="sm" onClick={() => setShowAddModal(true)}>
              + Thêm ảnh mới
            </Button>
          </div>

          {assetsLoading ? (
            <div style={{ padding: '60px 0', textAlign: 'center' }}>
              <Spinner label="Đang tải danh sách ảnh..." />
            </div>
          ) : assets.length === 0 ? (
            <Card padding="lg" style={{ textAlign: 'center', color: '#64748b' }}>
              Phiên bản này chưa có hình ảnh nào. Nhấn "+ Thêm ảnh mới" để thêm.
            </Card>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
              {assets.map((asset) => {
                const isAi = Boolean(asset.metadata_json?.is_ai);
                return (
                  <Card key={asset.id} padding="sm" style={{ display: 'flex', flexDirection: 'column' }}>
                    <div style={{ position: 'relative', width: '100%', height: 160, borderRadius: 8, overflow: 'hidden', background: '#0f172a', marginBottom: 10 }}>
                      <img
                        src={asset.url}
                        alt={asset.id}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = '/images/placeholder.webp';
                        }}
                      />
                      {asset.is_primary && (
                        <span
                          style={{
                            position: 'absolute',
                            top: 8,
                            left: 8,
                            background: '#eab308',
                            color: '#000',
                            padding: '2px 8px',
                            borderRadius: 999,
                            fontSize: 10,
                            fontWeight: 800,
                          }}
                        >
                          ⭐ Ảnh chính
                        </span>
                      )}
                      <span
                        style={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          background: isAi ? '#9333ea' : '#059669',
                          color: '#fff',
                          padding: '2px 8px',
                          borderRadius: 999,
                          fontSize: 10,
                          fontWeight: 700,
                        }}
                      >
                        {isAi ? 'AI Concept' : 'Ảnh thật'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#2563eb', background: '#eff6ff', padding: '2px 6px', borderRadius: 4 }}>
                          {asset.asset_type}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleTogglePrimary(asset)}
                          style={{
                            background: 'none',
                            border: 'none',
                            fontSize: 11,
                            fontWeight: 600,
                            color: asset.is_primary ? '#eab308' : '#64748b',
                            cursor: 'pointer',
                          }}
                        >
                          {asset.is_primary ? '★ Bỏ ảnh chính' : '☆ Đặt ảnh chính'}
                        </button>
                      </div>

                      <div style={{ fontSize: 11, color: '#94a3b8', wordBreak: 'break-all' }}>
                        URL: {asset.url}
                      </div>

                      {/* Color Code Assignment */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>Màu:</span>
                        <select
                          value={asset.color_code || ''}
                          onChange={(e) => handleUpdateAssetColor(asset, e.target.value)}
                          style={{ flex: 1, padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11, background: '#fff' }}
                        >
                          <option value="">(Không gán màu)</option>
                          {colors.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.id})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div style={{ marginTop: 'auto', paddingTop: 8, display: 'flex', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          onClick={() => handleDeleteAsset(asset.id)}
                          style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 600 }}
                        >
                          🗑️ Xóa ảnh
                        </button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab: Colors Management */}
      {activeTab === 'colors' && (
        <div style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: 24, alignItems: 'start' }}>
          {/* Add Color Form */}
          <Card padding="md">
            <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 14px 0', color: '#0f172a' }}>
              + Thêm màu sắc mới
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <Input
                label="Mã màu (Color Code / ID)"
                value={newColorId}
                onChange={(e) => setNewColorId(e.target.value)}
                placeholder="vf8_crimson_red, sunset_orange..."
                required
              />
              <Input
                label="Tên màu tiếng Việt"
                value={newColorName}
                onChange={(e) => setNewColorName(e.target.value)}
                placeholder="Đỏ Crimson Red, Xanh VinFast..."
                required
              />
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                  Loại màu
                </label>
                <select
                  value={newColorType}
                  onChange={(e) => setNewColorType(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff' }}
                >
                  <option value="EXTERIOR">Ngoại thất (EXTERIOR)</option>
                  <option value="INTERIOR">Nội thất (INTERIOR)</option>
                </select>
              </div>
              <Button variant="primary" onClick={handleAddColor} disabled={saving || !newColorId || !newColorName}>
                {saving ? 'Đang thêm...' : 'Lưu màu sắc'}
              </Button>
            </div>
          </Card>

          {/* List of Colors */}
          <Card padding="md">
            <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 14px 0', color: '#0f172a' }}>
              Danh sách Màu xe hiện tại ({colors.length})
            </h3>
            {colorsLoading ? (
              <div style={{ padding: '40px 0', textAlign: 'center' }}>
                <Spinner label="Đang tải..." />
              </div>
            ) : colors.length === 0 ? (
              <div style={{ color: '#64748b', fontSize: 13, padding: '16px 0' }}>
                Chưa có màu sắc nào cho dòng xe này.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', color: '#475569', borderBottom: '1px solid #e2e8f0' }}>
                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>Tên màu</th>
                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>Mã màu (ID)</th>
                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>Loại</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {colors.map((c) => (
                      <tr key={c.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0f172a' }}>{c.name}</td>
                        <td style={{ padding: '10px 12px', color: '#64748b' }}>
                          <code>{c.id}</code>
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <span style={{ fontSize: 11, background: '#f1f5f9', padding: '2px 8px', borderRadius: 4, fontWeight: 600 }}>
                            {c.color_type}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => handleDeleteColor(c.id)}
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
          </Card>
        </div>
      )}

      {/* Add Asset Modal */}
      {showAddModal && (
        <Modal isOpen={true} onClose={() => setShowAddModal(false)} title="Thêm ảnh media mới cho phiên bản">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Input
              label="Đường dẫn ảnh (URL hoặc /vehicles/...)"
              value={newAssetUrl}
              onChange={(e) => setNewAssetUrl(e.target.value)}
              placeholder="/vehicles/crawl/vf8/vf_8_do_studio_goc_truoc.webp"
              required
            />
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                Loại Asset
              </label>
              <select
                value={newAssetType}
                onChange={(e) => setNewAssetType(e.target.value)}
                style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff' }}
              >
                <option value="VEHICLE_EXTERIOR">Ngoại thất (VEHICLE_EXTERIOR)</option>
                <option value="VEHICLE_INTERIOR">Nội thất (VEHICLE_INTERIOR)</option>
                <option value="VEHICLE_COLOR">Màu sắc (VEHICLE_COLOR)</option>
                <option value="CATALOG_PRIMARY">Ảnh đại diện catalog (CATALOG_PRIMARY)</option>
                <option value="VEHICLE_DETAIL_HERO">Banner Hero (VEHICLE_DETAIL_HERO)</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                Gán cho Màu xe
              </label>
              <select
                value={newAssetColor}
                onChange={(e) => setNewAssetColor(e.target.value)}
                style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff' }}
              >
                <option value="">(Không gán màu cụ thể)</option>
                {colors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.id})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: 16 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={newAssetPrimary}
                  onChange={(e) => setNewAssetPrimary(e.target.checked)}
                />
                <strong>Đặt làm ảnh chính</strong>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={newAssetIsAi}
                  onChange={(e) => setNewAssetIsAi(e.target.checked)}
                />
                <strong>Ảnh phác họa AI Concept</strong>
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <Button variant="secondary" onClick={() => setShowAddModal(false)}>
                Hủy
              </Button>
              <Button variant="primary" onClick={handleAddAsset} disabled={saving || !newAssetUrl}>
                {saving ? 'Đang thêm...' : 'Lưu ảnh'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

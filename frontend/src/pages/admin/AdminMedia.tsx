/**
 * Admin: colours and photos per model. Pick a model on the left and a trim on
 * top; photos are grouped (Ảnh đại diện, Ngoại thất, Nội thất, Màu xe, Khác)
 * and filterable by colour; each photo can be tagged with a colour, made the
 * main picture or removed. The "Bảng màu" tab manages the model's paints.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Spinner } from '../../components/ui/Spinner';
import { AdminModelList } from '../../components/admin/AdminModelList';
import { paintTint } from '../../lib/paintTint';
import type { AdminAssetItem, AdminColorItem, AdminVariantItem, AdminVehicleItem } from '../../types/api';

const MEDIA_GROUPS: Array<{ key: string; label: string; types: string[] }> = [
  { key: 'primary', label: 'Ảnh đại diện', types: ['CATALOG_PRIMARY', 'VEHICLE_DETAIL_HERO'] },
  { key: 'exterior', label: 'Ngoại thất', types: ['VEHICLE_EXTERIOR'] },
  { key: 'interior', label: 'Nội thất', types: ['VEHICLE_INTERIOR'] },
  { key: 'color', label: 'Màu xe', types: ['VEHICLE_COLOR'] },
  { key: 'other', label: 'Khác', types: [] },
];
const NO_COLOR = '__none';

export function AdminMedia() {
  const { t } = useTranslation();
  const [vehicles, setVehicles] = useState<AdminVehicleItem[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [variants, setVariants] = useState<AdminVariantItem[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');

  const [activeTab, setActiveTab] = useState<'media' | 'colors'>('media');
  const [mediaGroup, setMediaGroup] = useState('all');
  const [colorFilter, setColorFilter] = useState('');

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

  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId) ?? null;
  const colorName = (code?: string | null) => colors.find((c) => c.id === code)?.name ?? null;
  const groupOf = (type: string) => MEDIA_GROUPS.find((g) => g.types.includes(type))?.key ?? 'other';
  const counts = MEDIA_GROUPS.reduce<Record<string, number>>((acc, g) => {
    acc[g.key] = assets.filter((a) => groupOf(a.asset_type) === g.key).length;
    return acc;
  }, {});
  const shown = assets
    .filter((a) => mediaGroup === 'all' || groupOf(a.asset_type) === mediaGroup)
    .filter((a) => !colorFilter || (colorFilter === NO_COLOR ? !a.color_code : a.color_code === colorFilter));
  const groups = MEDIA_GROUPS.map((g) => ({ ...g, items: shown.filter((a) => groupOf(a.asset_type) === g.key) })).filter((g) => g.items.length > 0);

  return (
    <div className="consult__page">
      <header className="awb-page-head">
        <h1>{t('staff.media')}</h1>
      </header>

      {feedback && (
        <div className="awb-feedback" role="status">
          <span>{feedback}</span>
          <button type="button" aria-label="Đóng thông báo" onClick={() => setFeedback(null)}>×</button>
        </div>
      )}

      <div className="awb">
        <AdminModelList items={vehicles} selectedId={selectedVehicleId} onSelect={(item) => { setSelectedVehicleId(item.id); setColorFilter(''); }} />

        <div className="awb-main">
          <section className="awb-panel">
            <div className="awb-toolbar">
              <div>
                <h3 style={{ marginBottom: 4 }}>{selectedVehicle?.name ?? 'Chọn dòng xe'}</h3>
                <span className="consult__muted">{assets.length} ảnh · {colors.length} màu</span>
              </div>
              <div className="awb-tabs" role="group" aria-label="Nội dung">
                <button type="button" aria-pressed={activeTab === 'media'} onClick={() => setActiveTab('media')}>Thư viện ảnh <span className="tnum">{assets.length}</span></button>
                <button type="button" aria-pressed={activeTab === 'colors'} onClick={() => setActiveTab('colors')}>Bảng màu <span className="tnum">{colors.length}</span></button>
              </div>
            </div>
            {activeTab === 'media' && variants.length > 1 && (
              <div className="awb-tabs" role="group" aria-label="Phiên bản" style={{ marginTop: 16 }}>
                {variants.map((v) => (
                  <button key={v.id} type="button" aria-pressed={selectedVariantId === v.id} onClick={() => setSelectedVariantId(v.id)}>{v.name}</button>
                ))}
              </div>
            )}
          </section>

          {activeTab === 'media' && (
            <section className="awb-panel">
              <div className="awb-toolbar" style={{ marginBottom: 18 }}>
                <div className="awb-tabs" role="group" aria-label="Loại ảnh">
                  <button type="button" aria-pressed={mediaGroup === 'all'} onClick={() => setMediaGroup('all')}>Tất cả <span className="tnum">{assets.length}</span></button>
                  {MEDIA_GROUPS.filter((g) => counts[g.key] > 0).map((g) => (
                    <button key={g.key} type="button" aria-pressed={mediaGroup === g.key} onClick={() => setMediaGroup(g.key)}>{g.label} <span className="tnum">{counts[g.key]}</span></button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <select className="consult__select" style={{ minWidth: 0 }} value={colorFilter} onChange={(e) => setColorFilter(e.target.value)} aria-label="Lọc theo màu">
                    <option value="">Mọi màu</option>
                    <option value={NO_COLOR}>Chưa gán màu</option>
                    {colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <button type="button" className="awb-btn awb-btn--primary" onClick={() => setShowAddModal(true)} disabled={!selectedVariantId}>Thêm ảnh</button>
                </div>
              </div>

              {assetsLoading ? (
                <Spinner label="Đang tải danh sách ảnh..." />
              ) : assets.length === 0 ? (
                <p className="consult__muted">Phiên bản này chưa có ảnh. Bấm “Thêm ảnh” để thêm.</p>
              ) : groups.length === 0 ? (
                <p className="consult__muted">Không có ảnh phù hợp bộ lọc.</p>
              ) : groups.map((g) => (
                <div key={g.key} className="awb-group">
                  <h4>{g.label} <span>{g.items.length} ảnh</span></h4>
                  <div className="awb-media">
                    {g.items.map((asset) => {
                      const isAi = Boolean(asset.metadata_json?.is_ai) || asset.metadata_json?.provenance === 'ai_concept';
                      const file = asset.url.split('/').pop() ?? asset.url;
                      return (
                        <article key={asset.id} className={`awb-shot${asset.is_primary ? ' is-primary' : ''}`}>
                          <div className="awb-shot__img">
                            <img src={asset.url} alt={colorName(asset.color_code) ?? g.label} loading="lazy" />
                            <div className="awb-shot__badges">
                              {asset.is_primary && <span className="is-primary">Ảnh chính</span>}
                              <span className={isAi ? 'is-ai' : undefined}>{isAi ? 'Phác họa AI' : 'Ảnh thật'}</span>
                            </div>
                          </div>
                          <div className="awb-shot__body">
                            <span className="awb-shot__name" title={asset.url}>{file}</span>
                            <select value={asset.color_code ?? ''} onChange={(e) => handleUpdateAssetColor(asset, e.target.value)} aria-label={`Màu của ảnh ${file}`}>
                              <option value="">Chưa gán màu</option>
                              {colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                            <div className="awb-shot__actions">
                              <button type="button" className="awb-btn awb-btn--sm" onClick={() => handleTogglePrimary(asset)}>{asset.is_primary ? 'Bỏ ảnh chính' : 'Đặt làm ảnh chính'}</button>
                              <button type="button" className="awb-btn awb-btn--sm awb-btn--danger" onClick={() => window.confirm('Xóa ảnh này khỏi phiên bản?') && handleDeleteAsset(asset.id)}>Xóa</button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              ))}
            </section>
          )}

          {activeTab === 'colors' && (
            <>
              <section className="awb-panel">
                <h3>Thêm màu</h3>
                <div className="awb-facts__form" style={{ gridTemplateColumns: '1fr 1.3fr 1fr auto' }}>
                  <label>Mã màu<input value={newColorId} onChange={(e) => setNewColorId(e.target.value)} placeholder={`${selectedVehicleId}_jet_black`} /></label>
                  <label>Tên màu<input value={newColorName} onChange={(e) => setNewColorName(e.target.value)} placeholder="Jet Black" /></label>
                  <label>Loại
                    <select className="consult__select" style={{ minWidth: 0, minHeight: 38 }} value={newColorType} onChange={(e) => setNewColorType(e.target.value)}>
                      <option value="EXTERIOR">Ngoại thất</option>
                      <option value="INTERIOR">Nội thất</option>
                    </select>
                  </label>
                  <button type="button" className="awb-btn awb-btn--primary" onClick={handleAddColor} disabled={saving || !newColorId || !newColorName}>{saving ? 'Đang lưu…' : 'Lưu màu'}</button>
                </div>
              </section>
              <section className="awb-panel">
                <h3>Bảng màu ({colors.length})</h3>
                {colorsLoading ? <Spinner label="Đang tải..." /> : colors.length === 0 ? (
                  <p className="consult__muted">Dòng xe này chưa có màu.</p>
                ) : (
                  <div className="awb-swatches">
                    {colors.map((c) => (
                      <div key={c.id} className="awb-swatch">
                        <span className="awb-swatch__chip" style={{ background: paintTint(c.name) }} aria-hidden="true" />
                        <span className="awb-swatch__text">
                          <strong>{c.name}</strong>
                          <small title={c.id}>{c.color_type?.toUpperCase() === 'INTERIOR' ? 'Nội thất' : 'Ngoại thất'} · {assets.filter((a) => a.color_code === c.id).length} ảnh · {c.id}</small>
                        </span>
                        <button type="button" className="awb-btn awb-btn--sm awb-btn--danger" onClick={() => window.confirm(`Xóa màu ${c.name}?`) && handleDeleteColor(c.id)}>Xóa</button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>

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

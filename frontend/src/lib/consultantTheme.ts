/**
 * Consultant CRM palette and status metadata, aligned with the admin portal
 * (same blue accent and the same per-status colours as AdminLeads).
 */
import { useEffect, useState } from 'react';
import { listVehicles } from '../api/catalogApi';
import type { LeadClassification, LeadStage, TestDriveStatus } from '../types/api';

/** Consultation lifecycle: Mới → Đã nhận → Đã tư vấn → Hoàn tất; "Không liên hệ được" closes early. */
export const LEAD_STAGES: Array<{ key: LeadStage; label: string; color: string; bg: string }> = [
  { key: 'new', label: 'Mới', color: '#2563eb', bg: '#eff6ff' },
  { key: 'claimed', label: 'Đã nhận', color: '#d97706', bg: '#fffbeb' },
  { key: 'consulted', label: 'Đã tư vấn', color: '#7c3aed', bg: '#f5f3ff' },
  { key: 'completed', label: 'Hoàn tất', color: '#16a34a', bg: '#f0fdf4' },
  { key: 'lost', label: 'Không liên hệ được', color: '#64748b', bg: '#f1f5f9' },
];

export const OPEN_STAGES: LeadStage[] = ['new', 'claimed', 'consulted'];

export const CLASSIFICATIONS: Array<{ key: LeadClassification; label: string; hint: string; color: string; bg: string }> = [
  { key: 'hot', label: 'Tiềm năng cao', hint: 'Có nhu cầu rõ, sẵn sàng lái thử hoặc xem xe', color: '#b42318', bg: '#fef3f2' },
  { key: 'considering', label: 'Đang cân nhắc', hint: 'Quan tâm, cần thêm thông tin hoặc thời gian', color: '#b54708', bg: '#fffaeb' },
  { key: 'no_need', label: 'Chưa có nhu cầu', hint: 'Chỉ tham khảo, chưa có kế hoạch mua', color: '#475467', bg: '#f2f4f7' },
];

export const DRIVE_STAGES: Array<{ key: TestDriveStatus; label: string; color: string; bg: string }> = [
  { key: 'requested', label: 'Chờ xác nhận', color: '#d97706', bg: '#fffbeb' },
  { key: 'scheduled', label: 'Đã xếp lịch', color: '#2563eb', bg: '#eff6ff' },
  { key: 'completed', label: 'Hoàn thành', color: '#16a34a', bg: '#f0fdf4' },
  { key: 'cancelled', label: 'Đã hủy', color: '#64748b', bg: '#f1f5f9' },
];

const LEGACY_STAGE: Record<string, LeadStage> = { contacted: 'consulted', qualified: 'consulted', scheduled: 'consulted', converted: 'completed' };

/** Legacy sales-style values read as their consultation stage (backend LEGACY_STATUS_MAP). */
export const leadStage = (status: string): LeadStage => (LEGACY_STAGE[status] ?? status) as LeadStage;

/** Mirrors backend LEAD_TRANSITIONS (src/models/lead_schemas.py). */
export const LEAD_TRANSITIONS: Record<LeadStage, LeadStage[]> = {
  new: ['claimed', 'lost'],
  claimed: ['consulted', 'lost'],
  consulted: ['completed'],
  completed: [],
  lost: [],
};

let vehicleNames: Promise<Record<string, string>> | null = null;

/** Catalog display names by vehicle id (loaded once per page session). */
export function useVehicleNames(): Record<string, string> {
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    vehicleNames ??= listVehicles({ page_size: 100, include_inactive: true })
      .then((res) => Object.fromEntries(res.items.map((v) => [v.id, v.name])))
      .catch(() => {
        vehicleNames = null;
        return {};
      });
    let alive = true;
    void vehicleNames.then((map) => { if (alive) setNames(map); });
    return () => { alive = false; };
  }, []);
  return names;
}

export const vehicleLabel = (ids: string[], names: Record<string, string>) =>
  ids.map((id) => names[id] ?? id).join(', ') || '—';

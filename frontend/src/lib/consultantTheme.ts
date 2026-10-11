/**
 * Consultant CRM palette and status metadata, aligned with the admin portal
 * (same blue accent and the same per-status colours as AdminLeads).
 */
import { useEffect, useState } from 'react';
import { listVehicles } from '../api/catalogApi';
import type { LeadStatus, TestDriveStatus } from '../types/api';

export const LEAD_STAGES: Array<{ key: Exclude<LeadStatus, 'scheduled'>; label: string; color: string; bg: string }> = [
  { key: 'new', label: 'Mới', color: '#2563eb', bg: '#eff6ff' },
  { key: 'contacted', label: 'Đã liên hệ', color: '#d97706', bg: '#fffbeb' },
  { key: 'qualified', label: 'Tiềm năng', color: '#7c3aed', bg: '#f5f3ff' },
  { key: 'converted', label: 'Đã chuyển đổi', color: '#16a34a', bg: '#f0fdf4' },
  { key: 'lost', label: 'Đã mất', color: '#dc2626', bg: '#fef2f2' },
];

export const DRIVE_STAGES: Array<{ key: TestDriveStatus; label: string; color: string; bg: string }> = [
  { key: 'requested', label: 'Chờ xác nhận', color: '#d97706', bg: '#fffbeb' },
  { key: 'scheduled', label: 'Đã xếp lịch', color: '#2563eb', bg: '#eff6ff' },
  { key: 'completed', label: 'Hoàn thành', color: '#16a34a', bg: '#f0fdf4' },
  { key: 'cancelled', label: 'Đã hủy', color: '#64748b', bg: '#f1f5f9' },
];

/** Legacy "scheduled" leads belong to the qualified stage. */
export const leadStage = (status: string) => (status === 'scheduled' ? 'qualified' : status);

/** Mirrors backend LEAD_TRANSITIONS (src/models/lead_schemas.py). */
export const LEAD_TRANSITIONS: Record<string, string[]> = {
  new: ['contacted', 'lost'],
  contacted: ['qualified', 'lost'],
  scheduled: ['qualified', 'contacted', 'lost'],
  qualified: ['converted', 'lost'],
  converted: [],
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

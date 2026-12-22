/** Vietnamese labels for consultant-facing lead and test-drive statuses.
 *
 * Bilingual: `*Vi` helpers keep Vietnamese fallbacks; `*T` wrappers take the
 * `t` from useTranslation and prefer the `leadStage.*` dictionary so EN mode
 * never leaks Vietnamese.
 */

type TFn = (key: string, opts?: Record<string, unknown>) => string;

/** Consultation stages (decision 2026-10-14); legacy sales-style values read as their stage. */
export function leadStatusVi(status: string): string {
  switch (status) {
    case 'new': return 'Mới';
    case 'claimed': return 'Đã nhận';
    case 'consulted': case 'contacted': case 'qualified': case 'scheduled': return 'Đã tư vấn';
    case 'completed': case 'converted': return 'Hoàn tất';
    case 'lost': return 'Không liên hệ được';
    default: return 'Đang cập nhật';
  }
}

/** How promising the customer is after the consultation call. */
export function classificationVi(value?: string | null): string {
  switch (value) {
    case 'hot': return 'Tiềm năng cao';
    case 'considering': return 'Đang cân nhắc';
    case 'no_need': return 'Chưa có nhu cầu';
    default: return 'Chưa phân loại';
  }
}
export function driveStatusVi(status: string): string {
  switch (status) {
    case 'requested': return 'Chờ xác nhận';
    case 'scheduled': return 'Đã xếp lịch';
    case 'completed': return 'Hoàn thành';
    case 'cancelled': return 'Đã hủy';
    default: return 'Đang cập nhật';
  }
}

export function reviewStatusVi(status: string): string {
  switch (status) {
    case 'pending': return 'Chờ duyệt';
    case 'approved': return 'Đã duyệt';
    case 'adjusted': return 'Đã điều chỉnh';
    case 'rejected': return 'Đã từ chối';
    default: return 'Đang cập nhật';
  }
}

/** Map any raw status/classification code to its `leadStage.*` key. */
function stageKey(status: string): string {
  switch (status) {
    case 'new': return 'new';
    case 'claimed': return 'claimed';
    case 'consulted': case 'contacted': case 'qualified': case 'scheduled': return 'consulted';
    case 'completed': case 'converted': return 'completed';
    case 'lost': return 'lost';
    case 'hot': return 'hot';
    case 'considering': return 'considering';
    case 'no_need': return 'no_need';
    case 'requested': return 'requested';
    case 'cancelled': return 'cancelled';
    case 'pending': return 'pending';
    case 'approved': return 'approved';
    case 'adjusted': return 'adjusted';
    case 'rejected': return 'rejected';
    default: return 'unknown';
  }
}

/** i18n-aware lead/consultation status — prefers `leadStage.*`. */
export function leadStatusT(status: string, t: TFn): string {
  return t(`leadStage.${stageKey(status)}`, { defaultValue: leadStatusVi(status) });
}

/** i18n-aware customer classification — prefers `leadStage.*`. */
export function classificationT(value: string | null | undefined, t: TFn): string {
  if (!value) return t('leadStage.unclassified', { defaultValue: classificationVi(value) });
  return t(`leadStage.${stageKey(value)}`, { defaultValue: classificationVi(value) });
}

/** i18n-aware test-drive status — prefers `leadStage.*`. */
export function driveStatusT(status: string, t: TFn): string {
  if (status === 'scheduled') return t('leadStage.scheduled', { defaultValue: driveStatusVi(status) });
  if (status === 'completed') return t('leadStage.done', { defaultValue: driveStatusVi(status) });
  return t(`leadStage.${stageKey(status)}`, { defaultValue: driveStatusVi(status) });
}

/** i18n-aware HITL review status — prefers `leadStage.*`. */
export function reviewStatusT(status: string, t: TFn): string {
  return t(`leadStage.${stageKey(status)}`, { defaultValue: reviewStatusVi(status) });
}

/** Vietnamese labels for consultant-facing lead and test-drive statuses. */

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

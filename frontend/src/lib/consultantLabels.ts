/** Vietnamese labels for consultant-facing lead and test-drive statuses. */

export function leadStatusVi(status: string): string {
  switch (status) {
    case 'new': return 'Mới';
    case 'contacted': return 'Đã liên hệ';
    case 'qualified': return 'Tiềm năng';
    case 'converted': return 'Đã chuyển đổi';
    case 'lost': return 'Đã mất';
    case 'scheduled': return 'Tiềm năng';
    default: return 'Đang cập nhật';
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

/**
 * Customer's own handoff confirmation.
 *
 * Backend note: there is currently no customer lead-list endpoint (only
 * consultant GET /consultant/leads), so no persisted history is shown here.
 * This page renders the confirmation returned by the handoff call that just
 * happened (passed via navigation state). No frontend-only history is
 * invented — see the documented gap below.
 */
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { PageHead } from '../components/layout/PageHead';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { fadeUp } from '../lib/motion';
import type { LeadResponse } from '../types/api';

export function MyLeads() {
  const location = useLocation();
  const lead = (location.state as { lead?: LeadResponse } | null)?.lead ?? null;

  if (!lead) {
    return (
      <EmptyState
        icon="📞"
        title="Chưa có yêu cầu tư vấn"
        description="Khi bạn gửi yêu cầu liên hệ tư vấn viên, xác nhận sẽ hiển thị tại đây. Lịch sử đầy đủ các yêu cầu cần backend hỗ trợ danh sách lead cho khách hàng (hiện chưa có endpoint này)."
        action={
          <Link to="/recommendations">
            <Button variant="primary">Xem gợi ý xe</Button>
          </Link>
        }
      />
    );
  }

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="show" style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 640 }}>
      <PageHead eyebrow="Yêu cầu của tôi" title="Đã gửi yêu cầu" subtitle="Tư vấn viên sẽ liên hệ trong 24 giờ" />
      <Card variant="elevated" padding="lg">
        <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px 16px', margin: 0 }}>
          <dt>Mã yêu cầu</dt><dd><strong>{lead.lead_id}</strong></dd>
          <dt>Trạng thái</dt><dd><strong>{lead.status}</strong></dd>
          <dt>Xe quan tâm</dt><dd>{lead.interested_vehicle_ids.join(', ')}</dd>
          <dt>Ngày tạo</dt><dd>{new Date(lead.created_at).toLocaleString('vi-VN')}</dd>
        </dl>
      </Card>
      <p style={{ color: 'var(--vf-muted)', fontSize: 14 }}>
        Lưu ý: backend hiện chưa có endpoint danh sách lead cho khách hàng, nên trang này chỉ hiển thị
        xác nhận của yêu cầu vừa tạo.
      </p>
      <div>
        <Link to="/catalog"><Button variant="secondary">← Tiếp tục xem xe</Button></Link>
      </div>
    </motion.div>
  );
}

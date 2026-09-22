import React from 'react';
import { useAppStore } from '../store/useAppStore';
import { Link } from 'react-router-dom';

export const ProfileConfirmation: React.FC = () => {
  const { customerProfile, toggleAiDrawer } = useAppStore();

  const formatCurrency = (val: number | null) => {
    if (!val) return "Chưa xác định";
    return `Tối đa ${(val / 1000000).toLocaleString('vi-VN')} triệu`;
  };

  const fields = [
    {
      label: 'Ngân sách',
      value: formatCurrency(customerProfile.budgetMaxVND),
      status: customerProfile.budgetMaxVND ? 'Confirmed' : 'Missing'
    },
    {
      label: 'Hành khách',
      value: customerProfile.passengerCount ? `${customerProfile.passengerCount} người` : 'Chưa xác định',
      status: customerProfile.passengerCount ? 'Confirmed' : 'Missing'
    },
    {
      label: 'Mục đích',
      value: customerProfile.usageModes.length > 0 ? customerProfile.usageModes.join(', ') : 'Chưa xác định',
      status: customerProfile.usageModes.length > 0 ? 'Confirmed' : 'Missing'
    },
    {
      label: 'Quãng đường/ngày',
      value: customerProfile.dailyDistanceKm ? `Khoảng ${customerProfile.dailyDistanceKm} km` : 'Chưa xác định',
      status: customerProfile.dailyDistanceKm ? 'Confirmed' : 'Missing'
    }
  ];

  const confirmedCount = fields.filter(f => f.status === 'Confirmed').length;
  const readiness = Math.round((confirmedCount / fields.length) * 100);

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="breadcrumbs">Trang chủ › Tư vấn của tôi › Xác nhận nhu cầu</div>
      <div className="page-head">
        <div>
          <h1>Xác nhận nhu cầu</h1>
          <p>Kiểm tra hồ sơ có cấu trúc trước khi hệ thống tìm xe.</p>
        </div>
      </div>

      <div className="profile-layout" style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: '24px', marginTop: '24px' }}>
        <div className="card">
          {fields.map((field, i) => (
            <div key={i} className="profile-field" style={{ display: 'flex', justifyContent: 'space-between', padding: '16px', borderBottom: i < fields.length - 1 ? '1px solid #eee' : 'none' }}>
              <b style={{ width: '150px' }}>{field.label}</b>
              <span style={{ flex: 1, color: '#333' }}>{field.value}</span>
              <div>
                <span className={`pill ${field.status === 'Confirmed' ? 'green' : field.status === 'Missing' ? 'amber' : ''}`}>{field.status}</span> 
                <button className="btn sm" style={{ marginLeft: '8px' }}>Sửa</button>
              </div>
            </div>
          ))}
        </div>

        <aside>
          <div className="card pad">
            <h3>Hồ sơ sẵn sàng {readiness}%</h3>
            <p className="muted" style={{ marginBottom: '16px', marginTop: '8px' }}>
              {readiness < 100 ? "Một số trường chưa xác định. Bạn vẫn có thể tiếp tục; AI sẽ nêu rõ ảnh hưởng." : "Hồ sơ của bạn đã đầy đủ để tìm xe chính xác nhất."}
            </p>
            <div style={{ height: '8px', background: '#e7edf5', borderRadius: '9px', overflow: 'hidden' }}>
              <div style={{ width: `${readiness}%`, height: '100%', background: 'var(--blue)', borderRadius: '9px', transition: 'width 0.3s' }}></div>
            </div>
            
            <button className="btn primary" style={{ width: '100%', marginTop: '24px' }}>Xác nhận & tìm xe</button>
            <button className="btn" onClick={() => toggleAiDrawer(true)} style={{ width: '100%', marginTop: '8px' }}>Tiếp tục tư vấn với AI</button>
          </div>
          
          <div className="card pad" style={{ marginTop: '12px' }}>
            <span className="pill">Quy tắc cập nhật</span>
            <p className="muted tiny" style={{ marginTop: '8px' }}>Khi bạn sửa yêu cầu, kết quả phụ thuộc sẽ được đánh dấu cũ và chạy lại bộ lọc/xếp hạng.</p>
          </div>
        </aside>
      </div>
      
      <div style={{ marginTop: '24px' }}>
        <Link to="/" className="text-blue-500 underline">← Về trang chủ</Link>
      </div>
    </div>
  );
};

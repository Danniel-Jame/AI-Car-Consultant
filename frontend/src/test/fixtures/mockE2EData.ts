/**
 * TEST-ONLY deterministic fixtures mirroring REAL backend response shapes
 * (see frontend/src/types/api.ts). Never imported by application runtime —
 * only by Playwright interception specs and component tests.
 *
 * Covers both roles plus layout-breaking edge cases (long names, missing
 * values, zero/large analytics).
 */
import type {
  AuthUser,
  CompareResponse,
  ConsultantLeadContext,
  ConversionMetrics,
  CustomerProfile,
  LeadResponse,
  RecommendationResponse,
  ReviewResponse,
  TestDriveResponse,
  VehicleListResponse,
} from '../../types/api';

export const mockCustomer: AuthUser = { id: 'user-cust-1', username: 'fixture_customer', role: 'customer' };
export const mockConsultant: AuthUser = { id: 'user-cons-1', username: 'fixture_consultant', role: 'consultant' };

export const mockProfile: CustomerProfile = {
  budget_max_vnd: 900_000_000,
  family_size: 4,
  seat_count: 5,
  daily_distance_km: 40,
  required_features: [],
  usage: 'city',
  usage_modes: ['city'],
  charging_availability: 'public_only',
  priorities: ['range', 'budget'],
};

export const mockRecommendations: RecommendationResponse = {
  candidates: [
    {
      vehicle_id: 'vf6',
      variant_id: 'vf6_eco',
      score: 0.91,
      price_vnd: 646_000_000,
      seat_count: 5,
      range_km: 485,
      battery_kwh: 59.6,
      features: ['camera-360'],
      match_reasons: ['Trong ngân sách 900 triệu', 'Đủ 5 chỗ cho gia đình'],
      trade_offs: ['Tầm hoạt động thấp hơn VF 8'],
    },
    {
      vehicle_id: 'vf8',
      variant_id: 'vf8_eco',
      score: 0.72,
      price_vnd: 898_000_000,
      seat_count: 5,
      range_km: 635,
      battery_kwh: 87.7,
      features: [],
      match_reasons: ['Tầm hoạt động 635 km tốt nhất phân khúc'],
      trade_offs: ['Giá sát trần ngân sách'],
    },
  ],
  conflicts: [],
};

/** Card-alignment torture set: short/long names, 1 vs 3 variants. */
export const mockCatalogAlign: VehicleListResponse = {
  items: [
    {
      id: 'vf3',
      slug: 'vf-3',
      name: 'VF 3',
      brand: 'VinFast',
      market: 'VN',
      active: true,
      variants: [
        { id: 'vf3_eco', slug: 'vf3-eco', name: 'VF3 ECO', price_vnd: 285_000_000, seat_count: 4, range_km: 215, battery_kwh: 18.64, active: true },
      ],
    },
    {
      id: 'vf7',
      slug: 'vf-7',
      name: 'VF 7 Plus Trần Kính Phiên Bản Đặc Biệt Rất Dài',
      brand: 'VinFast',
      market: 'VN',
      active: true,
      variants: [
        { id: 'vf7_eco', slug: 'vf7-eco', name: 'VF7 ECO', price_vnd: 740_000_000, seat_count: 5, range_km: 498, battery_kwh: 59.6, active: true },
        { id: 'vf7_plus', slug: 'vf7-plus', name: 'VF7 PLUS', price_vnd: 830_000_000, seat_count: 5, range_km: 504, battery_kwh: 75.3, active: true },
        { id: 'vf7_plus_pano', slug: 'vf7-plus-pano', name: 'VF7 PLUS PANORAMIC', price_vnd: 850_000_000, seat_count: 5, range_km: 504, battery_kwh: 75.3, active: true },
      ],
    },
    {
      id: 'vf5',
      slug: 'vf-5',
      name: 'VF 5',
      brand: 'VinFast',
      market: 'VN',
      description: 'Mẫu xe đô thị linh hoạt với rất nhiều mô tả chi tiết đi kèm nhằm kiểm tra metadata dài không làm vỡ layout thẻ xe trong mọi kích thước khung hình có thể.',
      active: true,
      variants: [
        // Missing optional range → must render honest unknown, never 0 km.
        { id: 'vf5_plus', slug: 'vf5-plus', name: 'VF5 PLUS', price_vnd: 496_000_000, seat_count: 5, range_km: null, battery_kwh: null, active: true },
        { id: 'vf5_eco_extra_long_variant_name', slug: 'vf5-eco', name: 'VF5 ECO PHIÊN BẢN TIÊU CHUẨN MỞ RỘNG RẤT DÀI', price_vnd: 480_000_000, seat_count: 5, range_km: null, battery_kwh: 35.0, active: true },
      ],
    },
  ],
  page: 1,
  page_size: 20,
  total: 3,
};

export const mockCompare: CompareResponse = {
  variants: [
    { id: 'vf8_eco', slug: 'vf8-eco', name: 'VF8 ECO', price_vnd: 898_000_000, seat_count: 5, range_km: 635, battery_kwh: 87.7, active: true },
    { id: 'vf6_plus', slug: 'vf6-plus', name: 'VF6 PLUS', price_vnd: 699_000_000, seat_count: 5, range_km: 460, battery_kwh: 59.6, active: true },
  ],
  criteria: [
    { code: 'price_vnd', label: 'Giá niêm yết', unit: 'VND', values: { vf8_eco: 898_000_000, vf6_plus: 699_000_000 }, differs: true },
    { code: 'seat_count', label: 'Số chỗ', unit: 'seat', values: { vf8_eco: 5, vf6_plus: 5 }, differs: false },
    { code: 'range_km', label: 'Quãng đường', unit: 'km', values: { vf8_eco: 635, vf6_plus: 460 }, differs: true },
    { code: 'battery_kwh', label: 'Dung lượng pin', unit: 'kWh', values: { vf8_eco: 87.7, vf6_plus: null }, differs: true },
  ],
  insights: ['Within your budget: VF8 ECO, VF6 PLUS'],
};

export const mockLead: LeadResponse = {
  lead_id: 'lead-fixture-1',
  name: 'Nguyễn Văn Rất Dài Tên Để Kiểm Tra Tràn Chữ Trong Bảng Consultant',
  phone: '0900000999',
  session_id: 'session-fixture-1',
  interested_vehicle_ids: ['vf8'],
  status: 'new',
  created_at: '2026-09-29T10:00:00Z',
  updated_at: '2026-09-29T10:00:00Z',
};

export const mockReview: ReviewResponse = {
  lead_id: 'lead-fixture-1',
  consultant_id: null,
  ai_variant_ids: ['vf8_eco', 'vf6_plus'],
  ai_recommendations: [],
  approved_variant_ids: [],
  status: 'pending',
  consultant_note: null,
  created_at: '2026-09-29T10:00:00Z',
  reviewed_at: null,
};

export const mockTestDrive: TestDriveResponse = {
  id: 'drive-fixture-1',
  lead_id: 'lead-fixture-1',
  variant_id: 'vf8_eco',
  requested_date: '2030-02-01',
};

export const mockLeadContext: ConsultantLeadContext = {
  customer_id: 'user-cust-1',
  profile: mockProfile,
  lead: mockLead,
  session: { session_id: 'session-fixture-1', agent_stage: 'NEXT_ACTION', recommended_variant_ids: ['vf8_eco', 'vf6_plus'] },
  conversation: [
    { role: 'user', content: 'Ngân sách tối đa 900 triệu', created_at: '2026-09-29T09:00:00Z' },
    {
      role: 'assistant',
      content: 'Đây là câu trả lời AI rất dài được cố tình viết ra nhằm kiểm tra bong bóng chat, khả năng xuống dòng, và vùng cuộn của lịch sử hội thoại trong trang chi tiết lead của tư vấn viên ở mọi kích thước màn hình mà không làm vỡ bố cục tổng thể của trang.',
      created_at: '2026-09-29T09:01:00Z',
    },
  ],
  recommendation_review: mockReview,
  test_drive_requests: [mockTestDrive],
};

export const mockLongConsultantNote =
  'Khách hàng đã được tư vấn kỹ về các phiên bản VF 8 ECO và VF 6 PLUS, đặc biệt lưu ý về quãng đường di chuyển thực tế có thể thấp hơn số liệu catalog trong điều kiện đô thị đông đúc và thói quen sử dụng điều hòa liên tục, cần hẹn lái thử để trải nghiệm trước khi quyết định đặt cọc trong quý này.';

export const mockAnalyticsZero: ConversionMetrics = {
  conversations: 0,
  recommendation_reached: 0,
  leads: 0,
  test_drive_requests: 0,
  conversations_with_lead: 0,
  leads_with_test_drive: 0,
  conversation_to_lead_rate: 0,
  lead_to_test_drive_rate: 0,
};

export const mockAnalyticsLarge: ConversionMetrics = {
  conversations: 128400,
  recommendation_reached: 97750,
  leads: 31200,
  test_drive_requests: 18900,
  conversations_with_lead: 31200,
  leads_with_test_drive: 18900,
  conversation_to_lead_rate: 31200 / 128400,
  lead_to_test_drive_rate: 18900 / 31200,
};

export const mockLongChatReply = {
  response:
    'Dựa trên ngân sách 900 triệu, gia đình 4 người với nhu cầu đi lại trong thành phố khoảng 40 km mỗi ngày và chỉ sạc ở trạm công cộng, tôi gợi ý ba phương án sau đây với đầy đủ phân tích ưu nhược điểm, chi phí vận hành ước tính theo giá điện hiện hành, và lưu ý về hạ tầng trạm sạc gần khu vực sinh sống của anh chị để đảm bảo trải nghiệm sử dụng thuận tiện nhất trong suốt vòng đời sở hữu xe mà không phát sinh lo ngại về quãng đường di chuyển.',
  session_id: 'session-fixture-1',
  message_id: 'msg-fixture-long-1',
  customer_profile: mockProfile,
  current_state: 'NEXT_ACTION',
};

# Future Features Roadmap

Tài liệu này đóng vai trò như **Roadmap / Epic Board** cho các tính năng mở rộng của MVP tư vấn xe.

> **Nguyên tắc:** Các feature dưới đây là phạm vi phát triển tương lai, tách biệt với MVP hiện tại. Tài liệu này chỉ dùng để định hướng và liên kết tới đặc tả chi tiết; chưa yêu cầu triển khai backend, API hoặc logic sản phẩm hoàn chỉnh.

## Roadmap / Epic Board

| Epic | Feature | Mục tiêu ngắn gọn | Priority | Spec chi tiết | UI Flow | Wireframe |
|---|---|---|---|---|---|---|
| EPIC-01 | **Bảo dưỡng & sửa chữa** | Hỗ trợ chủ xe báo tình trạng, đặt lịch và nhận hỗ trợ từ xa hoặc tận nhà. | **P1 – High** | [Maintenance.md](./Maintenance.md) | [UI Flow](../../../report-team/wireframe/ui-flow/future-feature-ui/maintenance/maintanance_ui_flow.md) | [Wireframe](../../../report-team/wireframe/ui-flow/future-feature-ui/maintenance/maintanance_wireframe.md) |
| EPIC-02 | **Customize xe** | Cho phép người dùng khám phá, lựa chọn và lưu cấu hình cá nhân hóa xe theo cách trực quan. | **P2 – Medium** | [Customization.md](./Customization.md) | [UI Flow](../../../report-team/wireframe/ui-flow/future-feature-ui/customization/customize_ui_flow.md) | [Wireframe](../../../report-team/wireframe/ui-flow/future-feature-ui/customization/customize_wireframe.md) |
| EPIC-03 | **Sổ tay xe & lái xe an toàn** | Cung cấp kiến thức ngắn gọn về sử dụng xe, sạc, chăm sóc và lái xe an toàn. | **P2 – Medium** | [Driver_Handbook.md](./Driver_Handbook.md) | [UI Flow](../../../report-team/wireframe/ui-flow/future-feature-ui/driver-handbook/driver_handbook_ui_flow.md) | [Wireframe](../../../report-team/wireframe/ui-flow/future-feature-ui/driver-handbook/driver_handbook_wireframe.md) |
| EPIC-04 | **Mua xe trả góp** | Giúp khách hàng ước tính khoản trả hàng tháng và để lại yêu cầu tư vấn/hồ sơ. | **P1 – High** | [Financing.md](./Financing.md) | [UI Flow](../../../report-team/wireframe/ui-flow/future-feature-ui/financing/financing_ui_flow.md) | [Wireframe](../../../report-team/wireframe/ui-flow/future-feature-ui/financing/financing_wireframe.md) |

## Priority Definition

- **P1 – High:** Có giá trị thực tế cao và có thể ưu tiên đưa vào giai đoạn mở rộng gần nhất.
- **P2 – Medium:** Có giá trị hỗ trợ trải nghiệm nhưng có thể triển khai sau các feature P1.
- **P3 – Low:** Chưa ưu tiên trong roadmap hiện tại.

## Suggested Delivery Order

```text
P1  Bảo dưỡng & sửa chữa
        ↓
P1  Mua xe trả góp
        ↓
P2  Customize xe
        ↓
P2  Sổ tay xe & lái xe an toàn
```

Thứ tự trên chỉ mang tính định hướng roadmap. Việc triển khai thực tế cần được team xác nhận theo nguồn lực và mục tiêu sản phẩm.

## Scope Boundary

Các tài liệu trong roadmap này **không thay thế** các đặc tả MVP hiện tại tại `docs/specs/` và không yêu cầu chỉnh sửa trực tiếp các module đang chạy trong:

- `frontend/`
- `src/`
- `data/`
- `eval/`
- `tests/`
- `migrations/`

Chỉ chuyển một feature sang giai đoạn implementation sau khi team xác nhận scope và cập nhật task tương ứng.

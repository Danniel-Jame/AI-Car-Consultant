# Xe X — Complete UI Flow & Wireframe

Prototype desktop-first cho **Vehicle Discovery & Consultation Platform with a Context-aware AI Recommendation Agent**.

## Chạy prototype

Mở `index.html` trực tiếp trong trình duyệt, hoặc chạy static server tại thư mục này:

```powershell
python -m http.server 8080
```

Sau đó truy cập `http://localhost:8080`.

## Phạm vi

- Customer: Home, Catalog, Vehicle Detail, persistent AI Copilot, Requirement Confirmation, Recommendation, Saved, Interactive Compare, Consultation history, consent + handoff.
- Consultant: Login, Dashboard, Consultation Queue, 3-column Customer Workspace, exception-based HITL.
- Product artifacts: mini design system, IA, UI flow board, screen inventory, AI/tool mapping.
- Exception states: processing, missing requirement, no match, source conflict, tool error, agent unavailable, empty shortlist, permission error, stale recommendation, handoff success.
- TCO được ghi rõ là P1 và tách khỏi core Compare.

## Visual system rút ra từ sample.png

- Grid desktop rộng, nền trắng/xám sáng, card viền mảnh và bo 8–10px.
- Navy là màu tin cậy/CTA chính; electric blue dành cho AI và trạng thái tương tác.
- Typography Inter, page title đậm, hierarchy cô đọng và mật độ thông tin cao.
- Navigation ngang cho Customer; navigation dọc navy cho Consultant.
- AI Insight neo ở cạnh dưới; AI Copilot là drawer/panel theo context, không phải chatbot page độc lập.
- Verified facts, inference và warning dùng badge phân biệt rõ.

## Điểm click chính

- `Nhờ AI tìm xe phù hợp` mở AI drawer.
- Từ AI drawer chọn `Xem hồ sơ AI đã hiểu` → Profile → Recommendation.
- Vehicle card → Detail; Save và Compare cập nhật state.
- Compare có hotspot, Sync View và “Chỉ hiện khác biệt”.
- `Yêu cầu tư vấn viên` mở consent + contact flow.
- Mở Consultant qua `Flow & Specs` từ sidebar hoặc đổi route bằng menu sau đăng nhập.

Prototype sử dụng dữ liệu minh họa; factual UI luôn ghi nguồn/verification để thể hiện nguyên tắc: **LLM dùng để hiểu, hỏi và giải thích; database/tool dùng để xác định sự thật.**

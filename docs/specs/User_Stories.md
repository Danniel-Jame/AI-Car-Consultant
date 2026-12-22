# User Stories — AI Agent tư vấn xe X

> Basis: PRD/Brief của dự án. MVP tập trung vào Discover → Understand → Recommend → Compare → Decide/Handoff, không phải booking-first.

## US-01 — Mô tả nhu cầu tự nhiên
**As a** customer chưa biết nên chọn mẫu nào  
**I want** mô tả nhu cầu bằng tiếng Việt tự nhiên  
**So that** hệ thống chuyển nhu cầu thành tiêu chí tìm xe mà không bắt tôi điền form dài.

**Priority:** P0  
**Maps to:** FR-05, H1

## US-02 — Hồ sơ nhu cầu có cấu trúc
**As a** customer  
**I want** AI trích xuất ngân sách, số người, mục đích, quãng đường và ưu tiên  
**So that** tôi kiểm tra được AI đã hiểu đúng nhu cầu.

**Priority:** P0  
**Maps to:** FR-05, FR-07

## US-03 — Hỏi bổ sung theo thông tin còn thiếu
**As a** customer  
**I want** AI chỉ hỏi câu còn thiếu quan trọng nhất  
**So that** tôi không phải trả lời một questionnaire dài.

**Priority:** P0  
**Maps to:** FR-06, H3

## US-04 — Sửa hồ sơ trước khi đề xuất
**As a** customer  
**I want** sửa budget/seat/usage/distance/priority trước recommendation  
**So that** recommendation không dựa trên profile sai.

**Priority:** P0  
**Maps to:** FR-07

## US-05 — Đề xuất có căn cứ
**As a** customer  
**I want** nhận tối đa 3 xe phù hợp kèm lý do, trade-off và nguồn  
**So that** tôi hiểu vì sao xe xuất hiện trong shortlist.

**Priority:** P0  
**Maps to:** Recommendation Engine, H2

## US-06 — Tôn trọng hard budget
**As a** customer đặt ngân sách tối đa  
**I want** hệ thống không đưa xe vượt ngân sách  
**So that** hard constraint của tôi được giữ nguyên.

**Priority:** P0  
**Maps to:** FR-05, hard filters

## US-07 — Hỏi xe đang xem
**As a** customer đang ở trang chi tiết một xe  
**I want** hỏi “xe này có hợp với tôi không?” hoặc “range bao nhiêu?”  
**So that** AI dùng đúng vehicle/variant hiện tại.

**Priority:** P0  
**Maps to:** FR-03, FR-07

## US-08 — Hỏi thông tin factual
**As a** customer  
**I want** hỏi price/spec/range/battery/warranty  
**So that** câu trả lời lấy từ catalog/tool có nguồn thay vì model memory.

**Priority:** P0  
**Maps to:** FR-03, RAG & Source of Truth

## US-09 — So sánh xe
**As a** customer có shortlist  
**I want** so sánh 2–3 xe theo dữ liệu catalog  
**So that** tôi nhìn rõ khác biệt trước khi quyết định.

**Priority:** P0  
**Maps to:** FR-08, Compare

## US-10 — Tính TCO
**As a** customer  
**I want** ước tính TCO theo thông số đầu vào của tôi  
**So that** tôi hiểu chi phí sở hữu thay vì chỉ nhìn giá mua.

**Priority:** P0  
**Maps to:** FR-11

## US-11 — Lưu shortlist
**As a** customer  
**I want** lưu xe và hỏi lại về những xe đã lưu  
**So that** shortlist trở thành ngữ cảnh xuyên suốt cuộc hội thoại.

**Priority:** P0  
**Maps to:** FR-09, Conversation Memory

## US-12 — Không bịa khi thiếu dữ liệu
**As a** customer  
**I want** AI nói rõ khi catalog không có dữ liệu đã xác minh  
**So that** tôi không bị dẫn dắt bởi một factual claim không có nguồn.

**Priority:** P0  
**Maps to:** FR-10, Failure Handling

## US-13 — Không có xe thỏa điều kiện
**As a** customer  
**I want** biết chính xác tiêu chí nào đang xung đột  
**So that** tôi có thể chủ động điều chỉnh một điều kiện.

**Priority:** P0  
**Maps to:** Recommendation Engine

## US-14 — Yêu cầu tư vấn viên
**As a** customer  
**I want** chuyển sang tư vấn viên mà không cần kể lại  
**So that** người thật nhận được profile, summary, shortlist và unresolved questions.

**Priority:** P0  
**Maps to:** FR-12, HITL

## US-15 — Consultant review
**As a** consultant  
**I want** xem context AI, recommendation, evidence và câu hỏi chưa giải quyết  
**So that** tôi có thể tiếp tục tư vấn hoặc review proposal.

**Priority:** P0  
**Maps to:** Consultant Workspace, HITL

## US-16 — Privacy by consent
**As a** customer  
**I want** dùng recommendation mà không phải cung cấp số điện thoại  
**So that** PII chỉ được thu khi tôi yêu cầu human/test-drive/quote.

**Priority:** P0  
**Maps to:** Security & Privacy

## US-17 — Nhớ và gọi lại shortlist
**As a** customer  
**I want** các xe tôi đã lưu được duy trì trong session và có thể gọi lại bằng hội thoại  
**So that** tôi không phải tìm lại hoặc kể lại danh sách xe mình đang cân nhắc.

**Priority:** P0  
**Maps to:** FR-09, Conversation Memory

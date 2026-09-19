# I. BRIEF

## 1. Tổng quan đề tài

**Tên đề tài:** AI Agent tư vấn chọn xe X theo nhu cầu và ngân sách  
**Mã đề tài:** VF020-01  
**Loại sản phẩm:** Web Application tích hợp AI Agent  
**Mô hình:** O2O – Online-to-Offline  
**Đối tượng chính:** Customer và Consultant/Sales Advisor

Sản phẩm là một **AI Agent tư vấn chọn xe**, được tích hợp vào website/catalog xe X. Người dùng mô tả nhu cầu bằng ngôn ngữ tự nhiên; Agent chủ động lập kế hoạch hỏi đáp nhiều bước để làm rõ nhu cầu, tạo hồ sơ có cấu trúc, truy xuất catalog, lọc và xếp hạng xe, sau đó đề xuất 1–3 lựa chọn kèm lý do và điểm cần cân nhắc. Khi cần, Agent chuyển toàn bộ ngữ cảnh cho tư vấn viên duyệt và tiếp tục xử lý.

Sản phẩm **không phải chatbot FAQ** hay ứng dụng chỉ để đặt lịch lái thử. Thành phần trung tâm là AI Agent có khả năng duy trì trạng thái hội thoại, chọn câu hỏi tiếp theo, gọi công cụ và phối hợp luồng tư vấn từ khám phá nhu cầu đến handoff.

---

## 2. Bối cảnh và bài toán

Người mua xe thường không bắt đầu bằng câu hỏi:

> “Tôi muốn mua Model X phiên bản Y.”

Thực tế nhu cầu thường được diễn đạt như:

> “Gia đình tôi 4 người, ngân sách khoảng 700 triệu, chủ yếu đi làm trong thành phố nhưng cuối tuần thường về quê.”

Trong khi đó website catalog truyền thống thường buộc người dùng phải:

```text
Xem danh sách xe
      ↓
Mở từng model
      ↓
Đọc thông số
      ↓
Tự so sánh
      ↓
Tự đối chiếu ngân sách
      ↓
Tự đưa ra shortlist
```

Bài toán của sản phẩm là chuyển quá trình này thành:

```text
Nhu cầu bằng ngôn ngữ tự nhiên
              ↓
AI hiểu và hỏi bổ sung
              ↓
Customer Profile
              ↓
Catalog + Business Rules
              ↓
Candidate Vehicles
              ↓
Recommendation
              ↓
Compare / TCO / Q&A
              ↓
Human Advisor khi cần
```

---

## 3. Problem Statement và giả thuyết cần kiểm chứng

### Problem Statement

Người đang cân nhắc mua xe, đặc biệt là người mua lần đầu hoặc chưa xác định model, phải tự chuyển nhu cầu đời sống thành tiêu chí kỹ thuật, đọc nhiều nguồn và so sánh thủ công. Quá trình này tốn thời gian, dễ gây quá tải thông tin và khiến họ khó tự tin tạo shortlist. Khi chuyển sang tư vấn viên, phần lớn ngữ cảnh đã tìm hiểu trước đó không được giữ lại nên khách thường phải trình bày lại từ đầu.

### Các giả thuyết sản phẩm

| ID | Giả thuyết | Cách kiểm chứng trong MVP |
|---|---|---|
| H1 | Người dùng gặp khó khăn khi chuyển nhu cầu thực tế thành tiêu chí chọn xe | Phỏng vấn và usability test; đo số người cần trợ giúp khi tạo shortlist |
| H2 | Đề xuất có lý do và nguồn dữ liệu giúp người dùng tự tin hơn | So sánh mức độ tự tin trước/sau phiên tư vấn |
| H3 | Hỏi từng câu theo ngữ cảnh tạo ít ma sát hơn form dài | Đo tỷ lệ hoàn thành hồ sơ và số lượt bỏ dở |
| H4 | Handoff có tóm tắt giúp tư vấn viên giảm thời gian hỏi lại | Quan sát pilot và lấy đánh giá của tư vấn viên |

Các vấn đề liên quan được nhóm thành:

| Nhóm | Vấn đề |
|---|---|
| Discovery | Khách chưa biết model phù hợp và khó chuyển nhu cầu thực tế thành bộ lọc kỹ thuật |
| Information | Giá, phiên bản, pin, range, bảo hành, promotion phân tán và thay đổi |
| Comparison | Khách khó hiểu trade-off giữa 2–3 mẫu |
| Trust | Người dùng khó tin tưởng nếu AI trả sai, thiếu nguồn hoặc dùng thông tin cũ |
| Conversion | Sales nhận lead nhưng thiếu nhu cầu, shortlist và lịch sử trao đổi |
| Experience | Chatbot thông thường tách rời khỏi catalog nên không hiểu khách đang xem gì |

---

## 4. Product Vision

Xây dựng một **AI Agent tư vấn bán xe**, trong đó:

> Người dùng vẫn duyệt xe, xem chi tiết, so sánh và lưu xe bằng giao diện ứng dụng bình thường; AI Agent luôn sẵn sàng hiểu context hiện tại, khai thác nhu cầu và hỗ trợ quyết định.

Có thể hình dung sản phẩm qua ba layer:

```text
┌──────────────────────────────────────┐
│ PRODUCT EXPERIENCE                   │
│ Home / Catalog / Detail / Compare    │
│ Saved / Shortlist / TCO              │
└──────────────────┬───────────────────┘
                   │
                   ▼
┌──────────────────────────────────────┐
│ AI AGENT                             │
│ Chat / Memory / Requirement          │
│ RAG / Recommendation / Explanation  │
└──────────────────┬───────────────────┘
                   │
                   ▼
┌──────────────────────────────────────┐
│ HUMAN SALES                          │
│ Qualified Lead / Advisor Review      │
│ Contact / Quote / Test Drive         │
└──────────────────────────────────────┘
```

---

## 5. Target Users

### 5.1 Customer

Những người:

- chưa xác định model;
- mua xe lần đầu;
- cần xe gia đình;
- cần xe đi làm/nội đô;
- thường đi xa;
- mua xe phục vụ kinh doanh;
- cần so sánh nhiều mẫu;
- muốn hiểu chi phí sử dụng;
- muốn hỏi bằng ngôn ngữ tự nhiên.

### 5.2 Consultant / Sales Advisor

Consultant không đơn thuần là người xử lý lịch lái thử.

Vai trò chính là:

- nhận Qualified Lead;
- xem AI Customer Profile;
- xem conversation summary;
- xem shortlist;
- kiểm tra lý do AI đề xuất;
- kiểm tra nguồn dữ liệu;
- xử lý câu hỏi AI chưa giải quyết;
- tiếp tục tư vấn;
- xác nhận báo giá/promotion;
- xử lý yêu cầu lái thử nếu khách có nhu cầu.

---

## 6. Jobs To Be Done

### Customer JTBD

> Khi tôi đang tìm xe nhưng chưa biết model nào phù hợp, tôi muốn mô tả nhu cầu theo cách tự nhiên và được hệ thống giúp thu hẹp lựa chọn để không phải tự đọc và so sánh toàn bộ catalog.

Hành trình mong muốn:

```text
“Tôi muốn mua xe”
        ↓
“AI hiểu nhu cầu của tôi”
        ↓
“AI chỉ hỏi những gì còn thiếu”
        ↓
“Tôi thấy AI đã hiểu đúng”
        ↓
“Tôi nhận 1–3 lựa chọn”
        ↓
“Tôi hiểu vì sao chúng phù hợp”
        ↓
“Tôi có thể xem / lưu / so sánh”
        ↓
“Tôi có thể tính chi phí”
        ↓
“Tôi tiếp tục hỏi hoặc nói với người thật”
```

### Consultant JTBD

> Khi một khách hàng cần tư vấn trực tiếp, tôi muốn nhận ngay toàn bộ nhu cầu, lịch sử, shortlist và reasoning để không phải hỏi lại khách từ đầu.

---

## 7. Value Proposition

### Đối với Customer

Từ:

```text
Catalog
→ tự đọc
→ tự hiểu
→ tự so sánh
→ tự chọn
```

thành:

```text
Conversation
→ AI hiểu
→ dữ liệu chính thức
→ recommendation
→ giải thích
→ compare/TCO
```

### Đối với Consultant

Từ:

```text
Tên + số điện thoại
```

thành:

```text
Customer Profile
+ Conversation Summary
+ Buying Intent
+ Shortlist
+ Recommendation Rationale
+ TCO
+ Unresolved Questions
```

Nguyên tắc quan trọng nhất:

> **LLM dùng để hiểu, hỏi và giải thích; database/tool dùng để xác định sự thật.**

---

## 8. Product Principles

### P1. AI-first, không AI-only

Khách có thể sử dụng app mà không cần mở chatbot.

AI là lớp hỗ trợ xuyên suốt.

### P2. Facts phải grounded

Các dữ liệu như:

- giá;
- phiên bản;
- range;
- battery;
- thông số;
- warranty;
- promotion;

không lấy trực tiếp từ model memory.

### P3. Recommendation phải giải thích được

Không được chỉ trả:

> “Bạn nên chọn xe A.”

Phải thể hiện:

```text
Nhu cầu nào
→ dữ liệu nào
→ rule nào
→ vì sao xe này xuất hiện
→ trade-off là gì
```

### P4. Human remains in control

AI không tự:

- xác nhận báo giá cuối;
- tạo promotion;
- thay đổi giá;
- kết luận thông tin không có nguồn.

### P5. Test Drive là secondary conversion

Flow chính không phải:

```text
Chat → Đặt lịch
```

mà là:

```text
Discover
→ Understand
→ Recommend
→ Evaluate
→ Convert khi Customer sẵn sàng
```

Test Drive chỉ là một trong nhiều conversion actions.

---

## 9. Scope MVP

MVP chỉ cần chứng minh một vòng giá trị cốt lõi:

```text
Mô tả nhu cầu → Làm rõ nhu cầu → Nhận shortlist có căn cứ
→ So sánh lựa chọn → Chuyển ngữ cảnh cho tư vấn viên
```

### P0 — phải có để kiểm chứng giá trị

### Customer Application

- vehicle catalog và vehicle detail ở mức đủ dùng;
- compare 2–3 xe;
- Saved / Shortlist;
- persistent AI Assistant;
- AI requirement gathering;
- Customer Profile có thể xác nhận/chỉnh sửa;
- recommendation tối đa 3 xe, có lý do, trade-off và nguồn;
- product Q&A;
- TCO calculator cá nhân hóa;
- request consultant;
- lead capture có consent.

### Consultant Application

- đăng nhập và phân quyền cơ bản;
- danh sách lead cần tư vấn;
- màn hình chi tiết gồm hồ sơ nhu cầu, tóm tắt hội thoại, shortlist và câu hỏi chưa giải quyết;
- ghi chú và cập nhật trạng thái lead.

### AI Layer

- intent detection;
- multi-turn state;
- requirement extraction;
- adaptive questioning;
- page context;
- RAG;
- hard filtering;
- recommendation ranking;
- explanation;
- summarization;
- out-of-scope handling;
- human handoff.

### P1 — nâng cao sau khi P0 hoạt động ổn định

- so sánh song song 2–3 mẫu theo tiêu chí cá nhân hóa;
- memory hội thoại cũ của khách quay lại;
- đánh giá độ chính xác thông số bằng LLM-as-Judge trên bộ test từ 50 câu hỏi;
- gợi ý điểm/trạm sạc gần nhất khi tư vấn đi xa;
- dashboard theo dõi tỷ lệ hội thoại chuyển thành lead.

---

## 10. Out of Scope cho MVP

Chưa cần:

- voice agent;
- tự động đặt cọc;
- payment;
- full CRM;
- ERP integration;
- dynamic inventory optimization;
- banking/loan approval;
- complex ML recommender;
- multi-agent architecture phức tạp;
- Kubernetes enterprise deployment;
- automated pricing;
- autonomous negotiation.

---

## 11. Constraints

### Data constraint

Giá và policy là **temporal data**.

Phải lưu:

```text
value
effective_from
effective_to
observed_at
last_verified_at
source
```

### AI constraint

AI không được tự sinh factual fields.

### Privacy constraint

PII chỉ thu thập khi cần chuyển đổi thành lead/human interaction.

### Cost constraint

Cần kiểm soát:

- token;
- context size;
- retrieval size;
- cache;
- tool calls.

### Explainability constraint

Recommendation phải có lý do và data source.

---

## 12. Success Metrics

Trong giai đoạn đầu, nhóm đo baseline qua usability test và pilot thay vì cam kết conversion khi chưa có dữ liệu. Mục tiêu MVP tập trung vào khả năng hoàn thành tác vụ, tính đúng đắn và mức độ tin tưởng.

### Chỉ số kiểm chứng giá trị

| KPI | Target |
|---|---:|
| Người dùng hoàn thành hồ sơ nhu cầu cốt lõi | ≥ 80% trong usability test |
| Người dùng tạo được shortlist mà không cần người hướng dẫn | ≥ 80% |
| Người dùng hiểu được lý do đề xuất | ≥ 4/5 điểm |
| Tư vấn viên đánh giá bản handoff đủ để tiếp tục tư vấn | ≥ 4/5 điểm |
| Requirement extraction accuracy | ≥ 90% trên golden test |
| Hard constraint violation | 0 |
| Critical factual error | 0 trên golden test |
| Unsupported critical claim | 0 |
| Recommendation có evidence | 100% |
| Lead đủ trường bắt buộc và có consent | 100% |
| AI response p95 | < 8 s |

### Chỉ số theo dõi để tạo baseline

| Funnel | Ý nghĩa |
|---|---|
| Conversation → Requirement Complete | theo dõi |
| Recommendation → Detail | theo dõi |
| Recommendation → Compare | theo dõi |
| Conversation → Qualified Lead | theo dõi |
| Qualified Lead → Human Contact | theo dõi |

## 13. Research cần hoàn thành trước khi khóa MVP

- Phỏng vấn 5–8 người thuộc nhóm người dùng mục tiêu, ưu tiên hỏi về lần gần nhất họ tìm mua xe.
- Tránh hỏi trực tiếp “Bạn muốn tính năng gì?”; tập trung vào hành vi, khó khăn, cách xử lý hiện tại và hệ quả.
- Tổng hợp evidence theo cấu trúc: quan sát/quote → pain point → mức độ thường xuyên → mức độ nghiêm trọng → giả thuyết giải pháp.
- Usability test wireframe với ít nhất 5 người dùng và 2 tư vấn viên.
- Chỉ đưa tính năng vào P0 nếu nó hỗ trợ trực tiếp một giả thuyết H1–H4.

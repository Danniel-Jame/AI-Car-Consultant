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

| ID  | Giả thuyết                                                                | Cách kiểm chứng trong MVP                                               |
| --- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| H1  | Người dùng gặp khó khăn khi chuyển nhu cầu thực tế thành tiêu chí chọn xe | Phỏng vấn và usability test; đo số người cần trợ giúp khi tạo shortlist |
| H2  | Đề xuất có lý do và nguồn dữ liệu giúp người dùng tự tin hơn              | So sánh mức độ tự tin trước/sau phiên tư vấn                            |
| H3  | Hỏi từng câu theo ngữ cảnh tạo ít ma sát hơn form dài                     | Đo tỷ lệ hoàn thành hồ sơ và số lượt bỏ dở                              |
| H4  | Handoff có tóm tắt giúp tư vấn viên giảm thời gian hỏi lại                | Quan sát pilot và lấy đánh giá của tư vấn viên                          |

Các vấn đề liên quan được nhóm thành:

| Nhóm        | Vấn đề                                                                            |
| ----------- | --------------------------------------------------------------------------------- |
| Discovery   | Khách chưa biết model phù hợp và khó chuyển nhu cầu thực tế thành bộ lọc kỹ thuật |
| Information | Giá, phiên bản, pin, range, bảo hành, promotion phân tán và thay đổi              |
| Comparison  | Khách khó hiểu trade-off giữa 2–3 mẫu                                             |
| Trust       | Người dùng khó tin tưởng nếu AI trả sai, thiếu nguồn hoặc dùng thông tin cũ       |
| Conversion  | Sales nhận lead nhưng thiếu nhu cầu, shortlist và lịch sử trao đổi                |
| Experience  | Chatbot thông thường tách rời khỏi catalog nên không hiểu khách đang xem gì       |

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

- TCO calculator cá nhân hóa;
- so sánh song song 2–3 mẫu theo tiêu chí cá nhân hóa;
- memory hội thoại cũ của khách quay lại;
- đánh giá factual accuracy bằng cách đối chiếu trực tiếp với catalog/ground truth; LLM-as-Judge chỉ dùng cho relevance, clarity và chất lượng giải thích trên bộ test từ 50 câu hỏi;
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

| KPI                                                        |                     Target |
| ---------------------------------------------------------- | -------------------------: |
| Người dùng hoàn thành hồ sơ nhu cầu cốt lõi                | ≥ 80% trong usability test |
| Người dùng tạo được shortlist mà không cần người hướng dẫn |                      ≥ 80% |
| Người dùng hiểu được lý do đề xuất                         |                 ≥ 4/5 điểm |
| Tư vấn viên đánh giá bản handoff đủ để tiếp tục tư vấn     |                 ≥ 4/5 điểm |
| Requirement extraction accuracy                            |     ≥ 90% trên golden test |
| Hard constraint violation                                  |                          0 |
| Critical factual error                                     |         0 trên golden test |
| Unsupported critical claim                                 |                          0 |
| Recommendation có evidence                                 |                       100% |
| Lead đủ trường bắt buộc và có consent                      |                       100% |
| AI response p95                                            |                      < 8 s |

### Chỉ số theo dõi để tạo baseline

| Funnel                              | Ý nghĩa  |
| ----------------------------------- | -------- |
| Conversation → Requirement Complete | theo dõi |
| Recommendation → Detail             | theo dõi |
| Recommendation → Compare            | theo dõi |
| Conversation → Qualified Lead       | theo dõi |
| Qualified Lead → Human Contact      | theo dõi |

## 13. Research cần hoàn thành trước khi khóa MVP

- Phỏng vấn 5–8 người thuộc nhóm người dùng mục tiêu, ưu tiên hỏi về lần gần nhất họ tìm mua xe.
- Tránh hỏi trực tiếp “Bạn muốn tính năng gì?”; tập trung vào hành vi, khó khăn, cách xử lý hiện tại và hệ quả.
- Tổng hợp evidence theo cấu trúc: quan sát/quote → pain point → mức độ thường xuyên → mức độ nghiêm trọng → giả thuyết giải pháp.
- Usability test wireframe với ít nhất 5 người dùng và 2 tư vấn viên.
- Chỉ đưa tính năng vào P0 nếu nó hỗ trợ trực tiếp một giả thuyết H1–H4.

---

## 14. AS-IS và TO-BE

### 14.1 AS-IS — Quy trình hiện tại

**Customer:**

```text
Có nhu cầu mua xe
→ Tìm kiếm website/catalog/nhiều nguồn
→ Đọc thông số từng mẫu
→ Tự đối chiếu nhu cầu và ngân sách
→ Tự tạo shortlist
→ Liên hệ tư vấn viên
→ Trình bày lại nhu cầu
→ Tiếp tục tư vấn
```

Các điểm ma sát chính:

- người dùng phải tự chuyển nhu cầu đời sống thành tiêu chí kỹ thuật;
- thông tin nằm ở nhiều vị trí và có thể thay đổi theo thời gian;
- việc so sánh nhiều mẫu phụ thuộc vào khả năng tự tìm hiểu của khách;
- khi chuyển sang Pre-Sales, context trước đó thường không được giữ lại.

**Consultant / Pre-Sales:**

```text
Nhận thông tin khách hàng
→ Hỏi lại nhu cầu
→ Xác định ngân sách / mục đích / ưu tiên
→ Tìm mẫu xe phù hợp
→ Giải thích / so sánh
→ Theo dõi khách hàng
```

### 14.2 TO-BE — Quy trình với AI Agent

```text
Customer truy cập hệ thống
→ Browse Catalog hoặc mở AI Agent
→ Mô tả nhu cầu bằng ngôn ngữ tự nhiên
→ Agent khai thác thông tin còn thiếu
→ Customer xác nhận hồ sơ nhu cầu
→ Hard Filter + Recommendation Ranking
→ 1–3 mẫu xe + lý do + trade-off + nguồn
→ Detail / Save / Compare / Refine
→ Tiếp tục với AI hoặc yêu cầu tư vấn viên
→ Qualified Lead + toàn bộ context
→ Consultant tiếp tục tư vấn
```

Mục tiêu của TO-BE không phải thay thế tư vấn viên mà giảm phần khai thác thông tin lặp lại và giúp Customer hình thành shortlist trước khi cần hỗ trợ trực tiếp.

---

## 15. End-to-End Business Flow

```text
Guest / Customer
      ↓
Discover Vehicles
      ↓
Browse manually hoặc Open AI Agent
      ↓
Requirement Collection
      ↓
Customer Profile
      ↓
Confirm / Edit Profile
      ↓
Recommendation
      ↓
Detail / Compare / Save
      ↓
Ask / Refine with AI
      ↓
Continue AI hoặc Request Human
      ↓
Qualified Lead
      ↓
Consultant Queue
      ↓
Customer Workspace
      ↓
Contact / Quote / Test Drive
```

`Quote` và `Test Drive` là downstream actions, không phải điều kiện bắt buộc để hoàn thành một phiên AI consultation.

---

## 16. AI Architecture ở mức sản phẩm

MVP ưu tiên **một Agent điều phối + các deterministic tools**, chưa cần Multi-Agent.

```text
User / UI Context
        ↓
AI Agent / Orchestrator
        ↓
Safety + Intent Detection
        ↓
Requirement Extraction
        ↓
Customer Profile + Conversation State
        ↓
Router
 ┌────────────┬──────────────┬──────────────┬──────────────┐
 ▼            ▼              ▼              ▼              ▼
Product Q&A  Recommend      Compare         TCO          Handoff
 │            │              │              │              │
 ▼            ▼              ▼              ▼              ▼
Catalog/     Filter +       Catalog        TCO           Lead /
RAG Tool     Ranking Tool   Tool           Tool          Human Tool
 └────────────┴──────────────┴──────────────┴──────────────┘
                              ↓
                       Grounded Response
```

| Thành phần          | Trách nhiệm                                                                           |
| ------------------- | ------------------------------------------------------------------------------------- |
| LLM/Agent           | hiểu ngôn ngữ, nhận diện intent, khai thác nhu cầu, chọn tool, tổng hợp và giải thích |
| Agent State         | giữ Customer Profile, context trang, shortlist và tiến trình                          |
| Catalog Tool        | lấy model, variant, giá, range và thông số có cấu trúc                                |
| RAG Retriever       | truy xuất policy, warranty, hướng dẫn và tài liệu dài                                 |
| Recommendation Tool | hard filtering và ranking candidate                                                   |
| TCO Tool            | tính toán deterministic từ input đã xác nhận                                          |
| Handoff/Lead Tool   | đóng gói context và chuyển sang Consultant                                            |
| Database            | source of truth cho dữ liệu có cấu trúc và trạng thái nghiệp vụ                       |

---

## 17. Agent Workflow và State

Agent sử dụng workflow có kiểm soát thay vì để LLM tự quyết định toàn bộ tiến trình.

```text
DISCOVERY
    ↓
REQUIREMENT_COLLECTION
    ↓
REQUIREMENT_CONFIRMATION
    ↓
PRODUCT_RETRIEVAL
    ↓
RECOMMENDATION
    ↓
EVALUATION / REFINEMENT
    ↓
HANDOFF (optional)
```

| State                    | Mục tiêu                                                               |
| ------------------------ | ---------------------------------------------------------------------- |
| DISCOVERY                | xác định user muốn hỏi thông tin, tìm xe, so sánh hay tiếp tục context |
| REQUIREMENT_COLLECTION   | thu thập các field còn thiếu có giá trị cao                            |
| REQUIREMENT_CONFIRMATION | Customer xác nhận/chỉnh hồ sơ                                          |
| PRODUCT_RETRIEVAL        | lấy candidate và factual data                                          |
| RECOMMENDATION           | hard filter, ranking và tạo shortlist                                  |
| EVALUATION / REFINEMENT  | giải thích, compare, save hoặc cập nhật yêu cầu                        |
| HANDOFF                  | đóng gói context khi cần người thật/human review                       |

Không bắt buộc mọi câu hỏi phải đi qua toàn bộ state. Câu hỏi factual về một xe đang xem có thể route trực tiếp tới Product Tool/RAG.

---

## 18. Tool Boundary và Data Strategy

### Structured data — Database/API

Các dữ liệu cần độ chính xác cao như `vehicle`, `variant`, `price`, `seat count`, `range`, `battery`, `dimensions`, `technical specs`, `effective date` nên query trực tiếp từ Catalog Database/API.

### Unstructured/Semi-structured data — RAG

RAG phù hợp với `warranty documents`, `policy documents`, `user manuals`, `official FAQ`, `promotion terms` và `charging guidance`.

```text
Official Document
→ Parse / Chunk
→ Metadata
→ Embedding
→ Vector Store
→ Retrieve
→ Optional Rerank
→ Context
→ LLM Explanation
```

Không dùng similarity search làm nguồn xác định giá hoặc thông số chính thức khi dữ liệu đó đã tồn tại dưới dạng structured data.

---

## 19. Recommendation Strategy cho MVP

MVP chưa yêu cầu train Recommendation ML Model.

```text
Customer Profile
→ Hard Constraints
→ Candidate Set
→ Rule-based / Weighted Scoring
→ Top 1–3
→ Fetch Verified Facts
→ LLM Explanation
```

**Hard constraints** có thể gồm budget hard limit, số chỗ tối thiểu, thị trường, trạng thái model/variant, required feature và điều kiện sử dụng bắt buộc. Agent không được tự nới hard constraint.

**Soft ranking** có thể dựa trên budget fit, range fit, space fit, usage fit, charging fit và feature/preference fit. Weight phải được version hóa và xem là giả thuyết thiết kế trong MVP.

---

## 20. Memory Strategy

### Session Memory

```text
current_intent
customer_profile
confirmed_fields
current_page
current_vehicle
shortlisted_vehicle_ids
latest_tool_results
conversation_summary
agent_state
```

### Persistent Memory

Chỉ áp dụng cho Customer đăng nhập và lưu dữ liệu có ích như saved vehicles, previous consultations và stable preferences đã được xác nhận.

Nếu Customer thay đổi requirement, Agent phải cập nhật state và invalidate các recommendation phụ thuộc dữ liệu cũ trước khi rerun filter/ranking.

---

## 21. Human-in-the-Loop và Handoff Trigger

HITL/handoff có thể xảy ra khi:

- Customer chủ động yêu cầu tư vấn viên;
- cần báo giá chính thức;
- promotion/policy cần xác nhận;
- nguồn dữ liệu mâu thuẫn;
- Agent không có nguồn đủ tin cậy;
- confidence thấp theo rule;
- câu hỏi ngoài khả năng AI nhưng có giá trị bán hàng.

Handoff payload tối thiểu:

```text
Customer Profile
Conversation Summary
Shortlist
Recommendation
Recommendation Reasons
Relevant Sources
Unresolved Questions
Requested Action
```

---

## 22. Failure và Fallback Strategy

| Tình huống                  | Xử lý                                                                     |
| --------------------------- | ------------------------------------------------------------------------- |
| Không tìm thấy tài liệu RAG | Không suy đoán; thông báo chưa có dữ liệu đã xác minh                     |
| Catalog thiếu field         | Không cho LLM tự điền                                                     |
| Hai nguồn mâu thuẫn         | Áp dụng source hierarchy/temporal rule; chưa resolve được thì flag review |
| Không có candidate          | Hiển thị constraint xung đột và hỏi điều kiện nào có thể thay đổi         |
| Tool timeout/error          | Retry có giới hạn rồi graceful fallback                                   |
| LLM timeout                 | Giữ state để Customer retry                                               |
| Agent confidence thấp       | Hỏi thêm hoặc handoff                                                     |
| User thay đổi nhu cầu       | Update state và invalidate kết quả cũ liên quan                           |
| Prompt injection            | Không cho user instruction thay đổi source-of-truth/tool policy           |
| AI service unavailable      | Catalog/detail/compare và request consultant vẫn hoạt động                |

---

## 23. Data Ownership và Update Strategy

Source hierarchy đề xuất:

```text
P0 Internal Catalog/CMS
↓
P1 Official Product Data
↓
P1 Official Policy/Warranty
↓
P2 Official Brochure/Manual
↓
P2 Official Promotion Document
```

Mỗi fact quan trọng cần có `source`, `observed_at`, `effective_from`, `effective_to`, `last_verified_at`, `verification_status`.

Khi hai nguồn mâu thuẫn:

1. ưu tiên source có priority cao hơn;
2. kiểm tra thời gian hiệu lực;
3. nếu vẫn không xác định được, Agent không tự chọn;
4. đánh dấu cần human/data review.

Nhóm cần chỉ định vai trò chịu trách nhiệm cập nhật catalog và knowledge base, ví dụ `Admin/Data Maintainer`.

---

## 24. AI Evaluation Framework

Đánh giá AI Agent theo từng tầng.

| Tầng                   | Cách đánh giá                                                                 |
| ---------------------- | ----------------------------------------------------------------------------- |
| Requirement Extraction | field accuracy, precision/recall/F1, correction handling                      |
| Retrieval              | Recall@K, Precision@K, Context Relevance, source validity                     |
| Factual Grounding      | đối chiếu trực tiếp price/spec/range/... với Catalog ground truth             |
| Recommendation         | hard constraint violation, candidate validity, evidence coverage, consistency |
| Tool Calling           | correct tool, correct parameters, unnecessary calls, failure recovery         |
| Response Quality       | relevance, clarity, completeness, personalization, explanation quality        |
| End-to-End             | golden scenarios từ requirement đến recommendation/handoff                    |

LLM-as-Judge có thể hỗ trợ đánh giá chất lượng diễn đạt/relevance, nhưng không dùng làm nguồn xác nhận factual truth.

Golden test nên có các scenario: basic recommendation, hard budget, family use, long-distance use, compare, contextual question, requirement correction, no-match, missing/conflicting source, tool failure, out-of-scope, prompt injection và human handoff.

---

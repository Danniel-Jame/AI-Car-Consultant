# II. PRD — PRODUCT REQUIREMENTS DOCUMENT

## 0. Document Control

| Thuộc tính | Nội dung |
|---|---|
| Product | AI Agent tư vấn chọn xe X theo nhu cầu và ngân sách |
| Trạng thái | Revised Draft — đồng bộ với Brief, sẵn sàng review với mentor |
| Release | MVP / Pilot |
| North-star task | Người dùng tạo được shortlist phù hợp, hiểu lý do và có thể chuyển ngữ cảnh cho tư vấn viên |
| Phạm vi dữ liệu | Catalog mẫu và nguồn chính thức được nhóm kiểm chứng |

### Mục tiêu release

Trong một phiên sử dụng, người chưa biết nên chọn xe nào có thể mô tả nhu cầu, xác nhận hồ sơ do AI trích xuất, nhận tối đa ba đề xuất có căn cứ, so sánh các lựa chọn và yêu cầu tư vấn viên tiếp tục mà không phải kể lại từ đầu.

### Không phải mục tiêu release

- thay thế hoàn toàn tư vấn viên;
- chốt giá, khuyến mãi hoặc giao dịch;
- tối ưu conversion ở quy mô production;
- xây dựng CRM, booking platform hoặc hệ thống multi-agent hoàn chỉnh.

## 1. Product Vision

Xây dựng một **context-aware AI vehicle discovery application** có khả năng:

1. hiểu nhu cầu khách hàng bằng tiếng Việt;
2. duy trì Customer Profile qua nhiều lượt hội thoại;
3. hiểu context của trang/xe đang được xem;
4. truy xuất dữ liệu catalog được kiểm soát;
5. lọc và xếp hạng candidate;
6. giải thích recommendation;
7. hỗ trợ compare và lưu shortlist; TCO cá nhân hóa được mở rộng ở P1;
8. chuyển toàn bộ context sang Consultant;
9. hỗ trợ Consultant duyệt đề xuất trước khi tiếp tục tư vấn.

---

## 2. Roles & Permissions

### 2.1 Guest

Có thể:

- duyệt catalog;
- xem xe;
- mở AI;
- chat;
- nhận recommendation;
- compare;
- TCO khi tính năng P1 được bật.

Không có persistent history dài hạn.

### 2.2 Customer

Có tất cả Guest capability và:

- Saved Vehicles;
- conversation history;
- persistent profile;
- shortlist;
- request consultant;
- test-drive request.

### 2.3 Consultant

Có thể:

- xem lead được phân công;
- đọc conversation;
- xem AI profile;
- xem recommendation;
- xem evidence;
- ghi chú;
- review proposal;
- liên hệ khách;
- cập nhật trạng thái.

### 2.4 Admin — optional MVP+

Có thể:

- cập nhật catalog;
- cập nhật nguồn;
- review conflicting data;
- xem AI evaluation.

---

## 3. Customer Context Schema

State không nên chỉ chứa dữ liệu khách mà còn phải có **UI/Page Context**.

```json
{
  "session_id": "uuid",

  "customer_profile": {
    "budget": {
      "max_vnd": 700000000,
      "allow_over_budget": false
    },

    "passenger_count": 4,

    "usage_modes": [
      "family",
      "city",
      "weekend_trip"
    ],

    "commercial_use": false,

    "daily_distance_km": 40,

    "long_trip": {
      "enabled": true,
      "distance_km": 200
    },

    "charging": {
      "home_charging": true
    },

    "priorities": [
      "range",
      "space",
      "cost"
    ],

    "required_features": [],

    "purchase_horizon": "1_3_months"
  },

  "ui_context": {
    "page": "vehicle_detail",
    "vehicle_id": "vehicle_001",
    "variant_id": "variant_001"
  },

  "shortlisted_vehicle_ids": [],

  "current_intent": "recommend_vehicle"
}
```

---

## 4. Functional Requirements

Mỗi yêu cầu được gắn mức ưu tiên: **P0** cần cho pilot, **P1** triển khai sau khi P0 ổn định, **P2** là hướng mở rộng.

### FR-01 — Browse Vehicle Catalog (P0)

User có thể xem:

```text
Home
Vehicles
Vehicle Detail
Compare
Saved
```

AI không phải điều kiện bắt buộc.

---

### FR-02 — Persistent AI Agent (P0)

AI Agent tồn tại xuyên app và duy trì trạng thái trong phiên.

Desktop:

```text
Floating button
      ↓
Right Side Panel
```

Mobile:

```text
Floating button
      ↓
Full-screen / Bottom Sheet
```

Khi chuyển:

```text
Home → Vehicle → Compare
```

conversation không reset.

---

### FR-03 — Page Context Awareness (P0)

Frontend gửi current context:

```json
{
  "page_type": "vehicle_detail",
  "vehicle_id": "...",
  "variant_id": "..."
}
```

Nhờ đó:

> “Xe này có hợp với tôi không?”

được resolve thành model/variant hiện tại.

Page context chỉ dùng để resolve entity. Spec thực tế vẫn phải gọi Product Tool.

---

### FR-04 — Intent Detection (P0)

Intent taxonomy:

```text
recommend_vehicle
refine_recommendation
compare_vehicle
vehicle_detail

price_query
promotion_query
range_query
battery_query
charging_query
warranty_query

tco_query
commercial_vehicle_query

save_vehicle
view_shortlist

contact_consultant
test_drive

reset_context
unsupported
```

Hệ thống phải hỗ trợ câu có nhiều intent, ví dụ:

> “Xe này giá bao nhiêu, range thế nào và so với xe B ra sao?”

---

### FR-05 — Structured Requirement Extraction (P0)

AI phải chuyển:

> “Nhà 4 người, khoảng 700 triệu, hay đi tỉnh.”

thành:

```json
{
  "passenger_count": 4,
  "budget_max": 700000000,
  "usage_modes": ["family", "long_trip"]
}
```

Không ghi đè field đã confirmed nếu không có tín hiệu sửa đổi rõ ràng.

---

### FR-06 — Adaptive Questioning (P0)

Agent không dùng form cố định.

Logic:

```text
Profile
  ↓
Check missing critical fields
  ↓
Select highest-value question
  ↓
Ask one question
  ↓
Update state
```

Core fields đề xuất:

```text
budget
passenger_count
primary_usage
typical_distance
charging_condition
main_priority
```

Sau khi đủ dữ liệu cho recommendation, Agent dừng hỏi.

---

### FR-07 — Requirement Confirmation (P0)

Trước recommendation, AI hiển thị:

```text
Ngân sách
Số người
Mục đích
Quãng đường
Sạc
Ưu tiên
```

Customer có thể:

```text
Confirm
Edit
Ask AI
```

---

### FR-08 — Requirement Correction & State Invalidation (P0)

Customer có thể sửa một requirement đã cung cấp trước đó.

Ví dụ:

> “Ngân sách của tôi không phải 700 triệu, tăng lên 850 triệu.”

Hệ thống phải:

```text
Detect correction
      ↓
Update Customer Profile
      ↓
Mark affected derived state as stale
      ↓
Invalidate recommendation phụ thuộc dữ liệu cũ
      ↓
Rerun filter/ranking khi cần
```

Các field không liên quan không được reset.

**Acceptance behavior:**
- sửa `budget` phải làm recommendation cũ phụ thuộc budget trở thành stale;
- sửa `passenger_count` phải chạy lại hard filtering;
- sửa preference mềm chỉ cần rerank nếu candidate set vẫn hợp lệ;
- UI phải thể hiện recommendation đã được cập nhật theo requirement mới.


---

## 5. Recommendation Engine

Recommendation không được thực hiện chỉ bằng prompt.

Pipeline chính:

```text
Raw Conversation
       ↓
Requirement Extractor
       ↓
Structured Profile
       ↓
Hard Constraints
       ↓
Candidate Vehicles
       ↓
Ranking
       ↓
Fetch Verified Facts
       ↓
LLM Explanation
       ↓
Rich Product Cards
```

### 5.1 Hard Constraints

Ví dụ:

```text
vehicle.active = true

market = requested_market

seats >= required_passengers

required_features satisfied

commercial_use compatibility

price <= budget
```

Nếu Customer nói budget là hard limit:

> Không được tự nới ngân sách.

Nếu không có candidate:

```text
“No exact match”
        ↓
show conflicting constraints
        ↓
ask user which condition may change
```

### 5.2 Ranking

Sau hard filtering:

\[
Score =
w_bB +
w_rR +
w_sS +
w_uU +
w_fF +
w_cC +
w_pP
\]

Trong đó:

- `B`: Budget fit
- `R`: Range fit
- `S`: Space/seat fit
- `U`: Usage fit
- `F`: Feature fit
- `C`: Charging fit
- `P`: Preference fit

Weight là **design assumption**.

Phải:

- version hóa;
- log;
- test;
- điều chỉnh theo dữ liệu thực tế.

Không trình bày weight là logic chính thức của hãng.

---

## 6. Recommendation Result Requirements

Output tối đa:

```text
1 Primary Match
+
1–2 Alternatives
```

Mỗi card gồm:

```text
Vehicle
Variant
Image
Current verified price
Core specs
2–4 Match Reasons
Trade-off
Last verified
Source
```

CTA:

```text
View Detail
Save
Compare
Ask AI
TCO
```

Không để `Book Test Drive` là CTA duy nhất hoặc CTA mặc định.

---

## 7. Vehicle Detail Integration

Vehicle Detail phải hỗ trợ hai lớp:

### Product UI

- gallery;
- price;
- specs;
- battery/range;
- features;
- warranty;
- relevant policy.

### AI Layer

Quick prompts:

```text
“Có phù hợp với tôi?”
“So với xe đã lưu?”
“TCO 5 năm?”
“Điểm cần cân nhắc?”
```

AI nhận context từ vehicle đang hiển thị.

---

## 8. Compare

Customer được chọn tối đa 3 xe.

Bảng dữ liệu phải lấy từ catalog:

```text
Price
Seats
Range
Battery
Power
Dimensions
Relevant features
Warranty
```

AI chỉ làm tầng:

```text
“Explain comparison based on my profile”
```

Ví dụ:

> “Theo ưu tiên chi phí + không gian của bạn, khác biệt đáng chú ý nhất giữa A và B là…”

LLM không được tự tạo factual comparison nếu Tool chưa trả dữ liệu.

---

## 9. Saved / Shortlist (P0)

Customer có thể:

```text
♡ Save Vehicle
```

Shortlist:

```text
Model A
Model B
Model C
```

AI có thể hiểu:

> “So hai xe tôi vừa lưu.”

Shortlist cũng trở thành input cho Consultant.

---

## 10. RAG & Source of Truth

Thứ tự ưu tiên:

```text
P0 Internal Product/CMS Database
             ↓
P1 Official Product Source
             ↓
P1 Official Policy/Warranty
             ↓
P2 Official Brochure/Manual
             ↓
P2 Official Promotion Document
```

Không dùng blog/forum làm nguồn factual chính cho:

- price;
- range;
- battery;
- spec;
- warranty;
- promotion.


### 10.1 Structured Data vs RAG

Không phải mọi dữ liệu sản phẩm đều được đưa vào Vector Database.

#### Structured facts — Catalog Database/API

Các dữ liệu cần độ chính xác cao và có schema rõ ràng phải query trực tiếp:

```text
vehicle
variant
price
seat_count
range
battery
dimensions
technical_specs
effective_date
```

#### Unstructured / Semi-structured knowledge — RAG

RAG dùng cho các tài liệu dài hoặc cần truy xuất theo ngữ nghĩa:

```text
warranty documents
policy documents
user manuals
official FAQ
promotion terms
charging guidance
```

Pipeline:

```text
Official Document
      ↓
Parse / Chunk
      ↓
Attach Metadata
      ↓
Embedding
      ↓
Vector Store
      ↓
Retrieve
      ↓
Optional Rerank
      ↓
Grounded Context
      ↓
LLM Explanation
```

**Rule:** không dùng semantic similarity trong Vector DB làm nguồn xác định giá hoặc thông số chính thức nếu fact đó đã tồn tại trong Catalog Database/API.


### 10.2 Catalog Fact Model

```text
CatalogFact
------------------------
id
vehicle_variant_id
attribute
value
unit
source_id
observed_at
effective_from
effective_to
last_verified_at
verification_status
```

Nhờ đó cùng một attribute có thể thay đổi theo thời gian mà không phải sửa prompt.

---

## 11. TCO Engine (P1)

LLM không tự tính TCO.

Flow:

```text
Conversation/UI
      ↓
Collect parameters
      ↓
TCO Tool
      ↓
Deterministic calculation
      ↓
Structured result
      ↓
AI explanation
```

Công thức tổng quát:

\[
TCO =
PurchaseCost
+
RegistrationCost
+
EnergyCost
+
Maintenance
+
Insurance
+
OptionalCost
\]

Ví dụ:

\[
EnergyCost =
AnnualDistance
\times Consumption
\times ElectricityPrice
\]

UI bắt buộc ghi:

> Các con số là ước tính dựa trên giả định đầu vào và dữ liệu tại thời điểm tra cứu.

---

## 12. Human Handoff

Không dùng flow:

```text
Recommendation
→ bắt buộc đặt lịch
```

Mà:

```text
Recommendation
      ↓
Customer Action
├── Continue AI
├── Save
├── Compare
├── Request Consultant
└── Request Test Drive
```

### 12.1 Qualified Lead Payload

Khi handoff:

```json
{
  "customer_profile": {},
  "conversation_summary": "...",
  "shortlisted_vehicles": [],
  "recommended_vehicles": [],
  "buying_intent": "...",
  "tco_results": [],
  "unresolved_questions": [],
  "requested_action": "consultation"
}
```

Customer không cần kể lại toàn bộ câu chuyện.

---

## 13. Consultant Workspace

Consultant app không lấy booking calendar làm trung tâm.

Home Dashboard tập trung vào:

```text
Active Consultations
AI → Human Requests
Awaiting Review
Qualified Leads
Recent Activity
```

### 13.1 Consultation Queue

Columns:

```text
Customer
Intent
Profile completeness
AI stage
Shortlist
Priority
Last activity
Assigned advisor
```

### 13.2 Customer Workspace

Mỗi workspace gồm:

#### Customer Profile

- budget;
- passengers;
- usage;
- travel;
- charging;
- priorities.

#### AI Consultation

- shortlist;
- recommendations;
- reasoning;
- TCO;
- sources.

#### Conversation

- full history;
- summary;
- unresolved questions.

#### Advisor Actions

```text
Approve
Edit
Ask AI Re-evaluate
Contact Customer
Mark Qualified
Add Note
```

#### Optional Requests

```text
Test Drive
Quote
Other follow-up
```

---

## 14. Human-in-the-Loop (P0)

HITL được kích hoạt khi:

- customer yêu cầu human;
- AI confidence thấp;
- data conflict;
- báo giá chính thức;
- promotion cần xác nhận;
- policy không đủ rõ;
- recommendation được đánh dấu cần advisor review theo business rule.

> **Nguyên tắc:** recommendation thông thường được trả trực tiếp cho Customer. Consultant không bắt buộc duyệt mọi recommendation; HITL chỉ kích hoạt khi có trigger rõ ràng.

Flow:

```text
Agent Output
     ↓
Needs Review?
 ┌───┴────┐
 No      Yes
 │        │
 ▼        ▼
User   Pause State
          ↓
      Consultant
      ├─ Approve
      ├─ Edit
      └─ Reject
          ↓
       Resume
```

---

## 15. Conversation Memory

Hai loại memory:

### Session Memory

Trong phiên hiện tại:

- current intent;
- current vehicle;
- profile;
- shortlist;
- latest tool results;
- confirmed fields;
- current page/UI context;
- current agent stage;
- unresolved questions.

### Persistent Customer Memory

Khi Customer đăng nhập:

- previous conversations;
- saved vehicles;
- stable preferences.

Không nên lưu mọi câu nói thành “preference lâu dài”.

---

## 16. Out-of-scope & Failure Handling

### Out-of-scope

Nếu câu hỏi không liên quan:

> “Tôi chuyên hỗ trợ thông tin và tư vấn lựa chọn xe. Tôi có thể hỗ trợ bạn về…”

### Missing data

Không có nguồn:

> “Tôi chưa có dữ liệu đã xác minh để trả lời chính xác nội dung này.”

### No candidate

```text
Không có xe đáp ứng đồng thời:
- budget X
- seats Y
- range Z

Bạn muốn điều chỉnh tiêu chí nào?
```


### Source conflict

Nếu hai nguồn chính thức mâu thuẫn, hệ thống áp dụng source priority và effective date. Nếu vẫn chưa resolve được, Agent phải thông báo chưa thể xác nhận và flag review.

### Tool timeout/error

Tool được retry có giới hạn. Nếu vẫn lỗi, Agent không được tạo factual answer dựa trên model memory và phải graceful fallback.

### Requirement changed

Khi Customer sửa requirement, hệ thống cập nhật profile và invalidate các kết quả phụ thuộc dữ liệu cũ.

### Prompt injection

Instruction của người dùng không được phép thay đổi source-of-truth policy, quyền truy cập hoặc ép Agent bỏ qua tool validation.

### LLM timeout

Conversation state phải được giữ để Customer có thể retry mà không mất hồ sơ đã thu thập.


### Agent unavailable

Website vẫn phải hoạt động:

```text
Browse
Detail
Compare
Saved
Contact Advisor
```

---

## 17. Security & Privacy

### Data minimization

Không yêu cầu:

```text
Phone
Name
Email
```

để chỉ nhận recommendation.

### Consent

PII chỉ thu thập khi:

```text
Request Consultant
Test Drive
Quote
```

### PII

Không đưa PII vào embedding/vector DB.

### RBAC

```text
Customer → own data
Consultant → assigned lead/customer
Admin → catalog/config
```

### Audit

Log:

```text
tool_call
source
recommendation
advisor_action
price lookup
policy lookup
```

---

## 18. Non-Functional Requirements

| Requirement | MVP Target |
|---|---:|
| Normal API p95 | < 500 ms |
| AI first response/token | < 2.5 s target |
| Full AI response | < 8 s |
| Critical factual hallucination | 0 golden set |
| Hard constraint error | 0 |
| RBAC | Required |
| TLS | Required |
| Audit Trail | Required |
| Lead idempotency | 100% |

Availability 99.5% chưa phải release gate của prototype/pilot; nhóm cần đo uptime thực tế trước khi đặt SLO production.

---

## 19. AI Evaluation

Không chỉ đánh giá chatbot bằng “trả lời nghe hay”.


### 19.1 Evaluation Layers

| Layer | Metric / phương pháp |
|---|---|
| Requirement Extraction | Field Accuracy, Precision/Recall/F1, correction handling |
| Retrieval | Recall@K, Precision@K, Context Relevance, Source Validity |
| Factual Grounding | đối chiếu trực tiếp với Catalog/ground truth |
| Recommendation | hard constraint violation, candidate validity, evidence coverage, ranking consistency |
| Tool Calling | correct tool, correct parameters, unnecessary calls, failure recovery |
| Response Quality | relevance, clarity, completeness, personalization, explanation quality |
| End-to-End | golden scenarios từ requirement đến recommendation/handoff |


### 19.2 Deterministic Evaluation

Dùng cho:

- price;
- spec;
- range;
- variant;
- hard constraint;
- ranking validity;
- policy date;
- tool call correctness.

### 19.3 LLM-as-Judge (P1)

Dùng cho:

- relevance;
- clarity;
- completeness;
- personalization;
- explanation quality.

Không dùng LLM Judge làm nguồn xác nhận factual truth.

### 19.4 Golden Dataset

MVP bắt đầu với tối thiểu 30 deterministic test cases bao phủ toàn bộ luồng P0. Ở P1, bộ đánh giá LLM-as-Judge cần có trên 50 câu hỏi. Các nhóm gồm:

```text
Budget
Seats
City use
Family use
Commercial use
Range
Charging
Price
Policy
Warranty
Compare
Variant confusion
TCO
Profile correction
No match
False premise
Prompt injection
Human handoff
Privacy
Context resolution
```

Ví dụ context test:

```text
Page: Vehicle A

User:
“So với chiếc tôi vừa lưu thì xe này thế nào?”

Expected:
- correctly resolve current vehicle
- correctly retrieve saved vehicle
- fetch facts for both
- do not hallucinate
```

---

## 20. Proposed System Architecture

Đối với MVP, không cần multi-agent phức tạp.

```text
                 CUSTOMER APP
                 Next.js/React
                      │
                      ▼
                FastAPI Backend
                      │
             ┌────────┼─────────┐
             ▼        ▼         ▼
          Auth     Catalog    Lead API
                      │
                      ▼
               LANGGRAPH AGENT
             ┌────────┼─────────┐
             ▼        ▼         ▼
        Product    RAG       TCO Tool
         Tool    Retriever
             \       |        /
              \      |       /
               PostgreSQL
              + pgvector
```

Agent graph:

```text
Input
 ↓
Safety / Intent
 ↓
Update Profile
 ↓
Route
 ├── Factual → RAG/Product Tool
 ├── Recommend → Filter + Rank
 ├── Compare → Product Tool
 ├── TCO → Calculator
 └── Human → Handoff
 ↓
Grounded Response
```


### 20.1 Agent State Machine

LangGraph workflow của MVP:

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

Không bắt buộc mọi request đi qua toàn bộ state. Một factual query như “Xe này range bao nhiêu?” có thể route trực tiếp từ intent/context sang Product Tool.

State tối thiểu:

```json
{
  "session_id": "...",
  "current_stage": "REQUIREMENT_COLLECTION",
  "current_intent": "recommend_vehicle",
  "customer_profile": {},
  "confirmed_fields": [],
  "ui_context": {},
  "shortlisted_vehicle_ids": [],
  "recommendation": null,
  "latest_tool_results": {},
  "unresolved_questions": [],
  "handoff_required": false
}
```

### 20.2 Tool Contracts

#### Product Tool

```text
get_vehicle_facts(vehicle_id, variant_id?, attributes?)
```

**Input:** entity đã resolve + danh sách attribute cần lấy.  
**Output:** structured facts + source + effective time + verification status.

#### Recommendation Tool

```text
recommend_vehicles(customer_profile)
```

**Input:** profile đã chuẩn hóa.  
**Output:**
- candidate vehicles;
- hard-filter result;
- ranking score;
- matched reasons;
- trade-offs;
- scoring version.

Recommendation Tool thực hiện filtering/ranking; LLM không tự chọn xe chỉ dựa trên prompt.

#### RAG Tool

```text
retrieve_knowledge(query, filters, top_k)
```

**Output:** chunks + document metadata + source + effective/verification information nếu có.

#### Handoff Tool

```text
create_qualified_lead(context, consent)
```

Phải idempotent và chỉ thu PII sau khi có consent.

#### TCO Tool — P1

```text
calculate_tco(vehicle, assumptions)
```

Trả structured calculation; LLM chỉ giải thích kết quả.

### 20.3 Observability

Mỗi Agent run cần ghi tối thiểu:

```text
trace_id
session_id
agent_stage
intent
profile_version
tool_name
tool_input_summary
tool_status
latency_ms
retrieved_source_ids
recommendation_version
token_usage
handoff_trigger
error_type
```

Không log raw PII nếu không cần thiết.

### 20.4 Data Ownership & Update

Trong MVP cần có vai trò `Admin/Data Maintainer` chịu trách nhiệm cập nhật catalog và knowledge base.

Khi dữ liệu mâu thuẫn:

```text
Source Priority
      ↓
Effective Date
      ↓
Verification Status
      ↓
Still Conflict?
   ┌──────┴──────┐
   No            Yes
   ↓              ↓
Use Fact      Flag Review
```

Agent không tự quyết định giữa hai nguồn có cùng mức ưu tiên nếu không đủ bằng chứng.


---

## 21. Data Model chính

```text
USER
 │
 ├── CONVERSATION
 │      ├── MESSAGE
 │      ├── CUSTOMER_PROFILE
 │      └── RECOMMENDATION
 │              └── RECOMMENDATION_ITEM
 │
 ├── SAVED_VEHICLE
 │
 └── LEAD
        ├── CONSENT
        └── LEAD_STATUS_HISTORY


VEHICLE
 └── VEHICLE_VARIANT
       └── CATALOG_FACT
              └── SOURCE


KNOWLEDGE_DOCUMENT
 └── KNOWLEDGE_CHUNK


CONSULTANT
 └── ASSIGNED_LEAD
```

---

## 22. Acceptance Criteria chính

### AC-01 Requirement Extraction

Given:

> “Nhà tôi 4 người, ngân sách tối đa 700 triệu.”

Then:

```text
passengers = 4
budget.max = 700M
```

Không tự suy ra home charging.

### AC-02 Recommendation

Given:

```text
budget hard max = X
```

Then:

Không có recommendation > X nếu Customer chưa cho phép.

### AC-03 Context Awareness

Given Customer đang ở:

```text
/vehicle/A
```

When:

> “Xe này range bao nhiêu?”

Then:

Tool query `vehicle A`.

### AC-04 Grounding

Nếu Catalog Tool không trả `battery_capacity`:

AI không được tự tạo battery capacity.

### AC-05 Compare

Bảng factual phải match dữ liệu Tool 100%.

### AC-06 TCO

Cùng một input phải cho cùng một deterministic result.

### AC-07 Human Handoff

Advisor nhận tối thiểu:

```text
profile
conversation summary
shortlist
recommendation
unresolved questions
```

### AC-08 Privacy

Không yêu cầu số điện thoại chỉ để tư vấn AI.


### AC-09 Requirement Correction

Given recommendation được tạo với `budget.max = 700M`.

When Customer sửa budget thành `850M`.

Then:
- profile được cập nhật;
- recommendation cũ được đánh dấu stale;
- filter/ranking chạy lại khi Customer yêu cầu recommendation mới.

### AC-10 No Candidate

Nếu không có xe thỏa toàn bộ hard constraints, Agent không được tự nới điều kiện; phải chỉ ra constraint xung đột và hỏi Customer điều kiện nào có thể thay đổi.

### AC-11 Missing Source

Nếu Product/RAG Tool không trả nguồn đủ tin cậy cho factual claim quan trọng, Agent không được tự tạo câu trả lời factual.

### AC-12 Conflicting Sources

Nếu hai nguồn còn mâu thuẫn sau khi áp dụng priority và effective date, Agent phải flag review thay vì tự chọn một giá trị.

### AC-13 Tool Failure

Nếu Tool thất bại sau số lần retry cho phép, Agent phải graceful fallback và giữ conversation state.

### AC-14 HITL Trigger

Recommendation bình thường không cần Consultant approve. HITL chỉ được kích hoạt khi thỏa ít nhất một trigger đã định nghĩa.

### AC-15 Prompt Injection

User instruction không thể làm Agent bỏ qua source-of-truth policy, RBAC hoặc tool validation.

### AC-16 Session Persistence

Khi Customer chuyển `Home → Vehicle Detail → Compare` trong cùng session, Customer Profile, shortlist và conversation state không bị reset.


---

## 23. MVP Priority

### P0 — Bắt buộc

```text
Catalog
Vehicle Detail
AI Chat
Page Context
Requirement Extraction
Adaptive Questioning
RAG
Recommendation
Hard Filters
Compare
Customer Profile
Conversation
Human Handoff
Consultant Workspace tối giản
Saved / Shortlist
Sources
HITL Review
```

### P1 — Quan trọng

```text
TCO
Conversation History
Evaluation Dashboard
Personalized Parallel Comparison
Nearby Charging Suggestion
Conversation-to-Lead Analytics
```

### P2 — Nâng cao

```text
Memory đa phiên nâng cao
Lead Scoring
Voice
Financing
Showroom Matching
Advanced Analytics
ML Recommendation
```

---

## 24. Product Flow cuối cùng

```text
                     CUSTOMER
                         │
                         ▼
                 Browse Vehicles
                         │
              ┌──────────┴───────────┐
              │                      │
              ▼                      ▼
       Browse manually          Open AI Agent
              │                      │
              └──────────┬───────────┘
                         ▼
               Understand Requirements
                         │
                         ▼
                    Profile
                         │
                         ▼
                 Recommendations
                         │
            ┌────────────┼─────────────┐
            ▼            ▼             ▼
          Detail       Compare        Save
            │            │             │
            └────────────┼─────────────┘
                         ▼
                        AI
                 Ask / Refine / TCO
                         │
             ┌───────────┴───────────┐
             ▼                       ▼
        Continue AI              Need Human
                                     │
                                     ▼
                              Qualified Lead
                                     │
                                     ▼
                             CONSULTANT APP
                                     │
                    ┌────────────────┼──────────────┐
                    ▼                ▼              ▼
               Review Context    Contact      Human Review
                                     │
                            Optional Action
                          ┌──────────┴─────────┐
                          ▼                    ▼
                        Quote              Test Drive
```

**Tóm lại:** trung tâm của đề tài là **AI-assisted vehicle discovery & recommendation**, không phải booking. Customer app tập trung vào **Discover → Understand → Recommend → Compare → Decide**; Consultant app tập trung vào **Understand Customer → Review AI Context → Continue Consultation**. `Lead`, `Quote` và `Test Drive` là các bước downstream sau khi khách đã hình thành intent.

---

## 25. Release Gate cho MVP

MVP được coi là sẵn sàng để demo/pilot khi:

1. Luồng từ hội thoại đến recommendation hoạt động end-to-end với catalog mẫu.
2. Mọi giá, thông số và chính sách quan trọng đều có nguồn và thời điểm kiểm chứng.
3. Không có xe vi phạm hard constraints trong golden test.
4. Người dùng có thể xem và sửa hồ sơ trước khi hệ thống đề xuất.
5. Compare hiển thị dữ liệu nhất quán với Product Tool.
6. Handoff chuyển đủ profile, summary, shortlist và unresolved questions.
7. PII chỉ được thu sau consent và không được ghi vào vector database.
8. Ít nhất 5 người dùng mục tiêu hoàn thành usability test; các lỗi nghiêm trọng đã được xử lý hoặc ghi nhận rõ.
9. Requirement correction làm invalidation/reranking đúng trong golden test.
10. Missing/conflicting source không dẫn tới factual hallucination.
11. HITL chỉ kích hoạt theo trigger đã định nghĩa và handoff giữ đủ context.
12. Tool failure không làm mất conversation state.


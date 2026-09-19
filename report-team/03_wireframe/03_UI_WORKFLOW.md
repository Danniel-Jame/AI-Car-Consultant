# UI Workflow - Xe X AI Agent

## 1. Mục tiêu

Workflow mô tả cách hai vai trò Customer và Consultant tương tác với web application. Luồng chính cần chứng minh được vòng giá trị:

```text
Khám phá nhu cầu → Xác nhận hồ sơ → Đề xuất có căn cứ
→ So sánh/TCO → Human handoff → Consultant duyệt và tiếp tục tư vấn
```

## 2. Customer workflow

```mermaid
flowchart TD
    A[Đăng nhập hoặc tiếp tục với Guest] --> B[Danh mục xe]
    B --> C{Hành động của khách}
    C -->|Xem thủ công| D[Chi tiết xe]
    C -->|Mở AI Agent| E[AI tư vấn nhu cầu]
    D -->|Hỏi về xe đang xem| E

    E --> F[Agent trích xuất hồ sơ]
    F --> G{Đủ trường cốt lõi?}
    G -->|Chưa đủ| H[Hỏi một câu có giá trị cao nhất]
    H --> F
    G -->|Đã đủ| I[Xác nhận nhu cầu]

    I -->|Chỉnh sửa| E
    I -->|Xác nhận| J[Hard filter + ranking]
    J --> K{Có candidate hợp lệ?}
    K -->|Không| L[Hiển thị ràng buộc xung đột]
    L -->|Điều chỉnh tiêu chí| E
    K -->|Có| M[Recommendation 1-3 xe]

    M --> N{Khách muốn làm gì?}
    N -->|Chi tiết| D
    N -->|Lưu xe| O[Saved / Shortlist]
    N -->|So sánh| P[Compare 2-3 xe]
    N -->|Tính chi phí| Q[TCO cá nhân hóa]
    N -->|Hỏi tiếp| E

    O --> P
    P --> Q
    P --> R[Yêu cầu tư vấn viên]
    Q --> R
    R --> S[Giải thích dữ liệu và xin consent]
    S -->|Đồng ý| T[Nhập thông tin liên hệ]
    S -->|Không đồng ý| M
    T --> U[Handoff thành công]
```

## 3. Consultant workflow

```mermaid
flowchart TD
    A[Đăng nhập tư vấn viên] --> B[Danh sách tư vấn]
    B --> C[Lọc theo trạng thái, ưu tiên, hoạt động]
    C --> D[Chọn một khách hàng]
    D --> E[Chi tiết hội thoại]

    E --> F[Kiểm tra Customer Profile]
    E --> G[Đọc AI Summary và transcript]
    E --> H[Kiểm tra shortlist, TCO và nguồn]
    E --> I[Kiểm tra câu hỏi chưa giải quyết]

    F --> J[Duyệt đề xuất]
    G --> J
    H --> J
    I --> J

    J --> K{Quyết định}
    K -->|Duyệt| L[Đề xuất sẵn sàng gửi]
    K -->|Chỉnh sửa| M[Cập nhật đề xuất và lý do]
    K -->|Từ chối| N[Ghi lý do và yêu cầu đánh giá lại]
    M --> L
    N --> E

    L --> O[Ghi chú tư vấn viên]
    O --> P[Cập nhật trạng thái lead]
    P --> Q[Liên hệ khách hàng]
    Q --> R[Tiếp tục tư vấn / Báo giá / Lái thử]
```

## 4. Trạng thái của AI Agent trên UI

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Collecting: Khách bắt đầu hội thoại
    Collecting --> Extracting: Có câu trả lời mới
    Extracting --> Collecting: Thiếu trường cốt lõi
    Extracting --> AwaitingConfirmation: Đủ hồ sơ
    AwaitingConfirmation --> Collecting: Khách chỉnh sửa
    AwaitingConfirmation --> Retrieving: Khách xác nhận
    Retrieving --> Recommending: Dữ liệu hợp lệ
    Retrieving --> MissingData: Thiếu nguồn xác minh
    Recommending --> NoMatch: Không có candidate
    NoMatch --> Collecting: Khách nới tiêu chí
    Recommending --> Ready: Có 1-3 đề xuất
    Ready --> HumanHandoff: Khách yêu cầu tư vấn viên
    HumanHandoff --> ConsultantReview: Đã có consent
    ConsultantReview --> Completed: Tư vấn viên duyệt/liên hệ
    MissingData --> HumanHandoff: Cần người xử lý
```

## 5. Screen inventory và liên kết PRD

| ID | Màn hình | Vai trò | Yêu cầu chính |
|---|---|---|---|
| C01 | Đăng nhập | Customer | Guest/Customer authentication |
| C02 | Danh mục xe | Customer | FR-01, search/filter, mở Agent |
| C03 | AI tư vấn nhu cầu | Customer | FR-02 đến FR-06, page context |
| C04 | Xác nhận nhu cầu | Customer | FR-07, chỉnh sửa field |
| C05 | Xe phù hợp với bạn | Customer | Recommendation, evidence, trade-off |
| C06 | So sánh & TCO | Customer | Compare, TCO, request consultant |
| S01 | Đăng nhập tư vấn viên | Consultant | RBAC |
| S02 | Danh sách tư vấn | Consultant | Queue, filter, priority |
| S03 | Chi tiết hội thoại | Consultant | Profile, summary, transcript, source |
| S04 | Duyệt đề xuất & Handoff | Consultant | HITL, note, lead status, contact |

## 6. Quy tắc điều hướng

- AI Agent là panel tồn tại xuyên suốt Catalog, Vehicle Detail, Recommendation và Compare; đổi trang không làm mất session.
- Câu hỏi “xe này” được resolve bằng `vehicle_id` và `variant_id` của trang hiện tại.
- Khách được xem recommendation mà không cần cung cấp PII.
- Chỉ mở form thông tin liên hệ sau khi khách chọn `Yêu cầu tư vấn viên`, `Báo giá` hoặc `Lái thử`.
- Không hiển thị recommendation vượt hard budget khi khách chưa đồng ý nới ngân sách.
- Mỗi factual claim quan trọng phải có nguồn và thời điểm kiểm chứng.
- Consultant chỉ xem lead được phân công; mọi thao tác duyệt, sửa và từ chối phải được ghi audit log.

## 7. Trạng thái ngoại lệ cần thiết kế khi làm prototype

| Trạng thái | Cách hiển thị | Hành động tiếp theo |
|---|---|---|
| Agent đang xử lý | Progress trong chat, không khóa toàn trang | Cho phép hủy hoặc tiếp tục duyệt catalog |
| Thiếu dữ liệu | Nêu rõ dữ liệu nào chưa có | Hỏi thêm hoặc chuyển tư vấn viên |
| Không có xe phù hợp | Hiển thị các ràng buộc xung đột | Chọn tiêu chí muốn điều chỉnh |
| Nguồn mâu thuẫn | Cảnh báo và không khẳng định factual claim | Human review |
| Agent unavailable | Catalog, Detail, Compare vẫn hoạt động | Thử lại hoặc liên hệ tư vấn viên |
| Handoff thành công | Mã yêu cầu và trạng thái | Quay lại shortlist hoặc theo dõi yêu cầu |
| Không có quyền | Trang 403 rõ vai trò | Quay lại dashboard phù hợp |


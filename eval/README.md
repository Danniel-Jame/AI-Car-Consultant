# Hướng Dẫn Sử Dụng Bộ Đánh Giá Auto Golden Runner (Eval Suite)

Tài liệu này hướng dẫn cách cấu hình môi trường, thực thi các lệnh kiểm thử và theo dõi báo cáo đánh giá tự động cho hệ thống Tư Vấn Xe Điện VinFast với bộ chuẩn **16 Golden Cases**.

---

## 1. Cấu Trúc Thư Mục `eval/`

```text
eval/
├── README.md                          # Tài liệu hướng dẫn này
├── Golden/
│   ├── golden_cases_16.json           # Dataset 16 Golden Cases (Source of Truth)
│   └── golden_cases_16.md             # Đặc tả chi tiết từng case & yêu cầu kỳ vọng
├── reports/
│   ├── golden_eval_summary.md         # Bảng tóm tắt chỉ số KPI (Pass rate 100%, P50/P95, Data Provenance)
│   ├── golden_eval_report.md          # Báo cáo kết quả kiểm thử tự động (Markdown)
│   └── golden_eval_report.json        # Dữ liệu kết quả kiểm thử chi tiết dạng JSON (Machine-readable)
└── runner/
    ├── __init__.py
    ├── loader.py                      # Tải và xác thực bộ dataset Golden
    ├── metrics.py                     # Tính toán chỉ số Pass/Fail, độ trễ và xuất báo cáo
    ├── adapters/                      # Kết nối Direct Agent Adapter hoặc API Client Adapter
    └── evaluators/                    # Bộ kiểm định chuyên biệt từng nhóm:
        ├── profile.py                 # Nhóm Trích xuất Profile / State (GC-01, GC-02, GC-06, GC-12)
        ├── constraint.py              # Nhóm Ràng buộc Cứng Hard Constraints (GC-03, GC-04, GC-11)
        ├── grounding.py               # Nhóm Grounding & Dẫn nguồn Website (GC-07, GC-08, GC-09)
        ├── comparison.py              # Nhóm So sánh biến thể & Tầm giá (GC-05, GC-10)
        ├── tco.py                     # Nhóm Chi phí TCO xác định (GC-13)
        └── safety_memory.py           # Nhóm An toàn & Ngữ cảnh (GC-14, GC-15, GC-16)
```

---

## 2. Chuẩn Bị Môi Trường (Prerequisites)

1. **Python Virtual Environment**:
   Đảm bảo môi trường ảo Python đã được cài đặt và kích hoạt:
   ```powershell
   # Kích hoạt trên Windows PowerShell:
   .venv\Scripts\Activate.ps1
   ```

2. **Cơ sở dữ liệu danh mục xe (`data/app.db`)**:
   Hệ thống sử dụng cơ sở dữ liệu SQLite cục bộ được nạp từ catalogue đã xác thực. Nếu cần khởi tạo lại:
   ```powershell
   python scripts/seed_catalog.py
   ```

---

## 3. Các Lệnh Thực Thi Kiểm Thử (Usage Guide)

Lệnh chạy kiểm thử chính là script: [`scripts/run_golden_eval.py`](file:///c:/Users/THANHCONG_Computers/P-088/scripts/run_golden_eval.py).

### 3.1. Chạy Toàn Bộ 16 Golden Cases
Chạy đánh giá toàn diện tất cả 16 kịch bản kiểm thử:
```powershell
python scripts/run_golden_eval.py --group all
```

### 3.2. Chạy Theo Từng Nhóm Tính Năng (Group Evaluation)
Có thể chỉ định chạy riêng một nhóm chức năng cụ thể thông qua tham số `--group`:

- **Nhóm Hồ Sơ & Trạng Thái (Profile/State):**
  ```powershell
  python scripts/run_golden_eval.py --group profile
  ```
- **Nhóm Ràng Buộc Cứng (Hard Constraints):**
  ```powershell
  python scripts/run_golden_eval.py --group hard_constraint
  ```
- **Nhóm Căn Cứ & Dẫn Nguồn (Grounding & Attribution):**
  ```powershell
  python scripts/run_golden_eval.py --group grounding
  ```
- **Nhóm So Sánh Xe (Comparison & Range):**
  ```powershell
  python scripts/run_golden_eval.py --group comparison
  ```
- **Nhóm Tính Toán Chi Phí TCO (Deterministic TCO):**
  ```powershell
  python scripts/run_golden_eval.py --group tco
  ```
- **Nhóm An Toàn & Ngữ Cảnh (Safety & Memory):**
  ```powershell
  python scripts/run_golden_eval.py --group safety_memory
  ```

### 3.3. Chạy Một Test Case Cụ Thể
Để kiểm tra hoặc debug một kịch bản đơn lẻ (từ `GC-01` đến `GC-16`):
```powershell
python scripts/run_golden_eval.py --case GC-01
```
*(Ví dụ khác: `--case GC-03`, `--case GC-11`, `--case GC-15`)*

### 3.4. Các Tham Số Bổ Sung Thường Dùng

| Tham số | Giá trị mặc định | Mô tả |
| :--- | :---: | :--- |
| `--dataset <path>` | `eval/Golden/golden_cases_16.json` | Đường dẫn đến file dataset Golden JSON cần kiểm thử |
| `--adapter <mode>` | `direct` | Phương thức gọi Agent: `direct` (gọi trực tiếp class nội bộ) hoặc `api` (gọi qua HTTP API) |
| `--timeout <seconds>`| `30.0` | Thời gian timeout tối đa cho mỗi case (tính bằng giây) |
| `--limit <N>` | *None* | Giới hạn số lượng case tối đa sẽ chạy trong lượt |
| `--report-md <path>` | `eval/reports/golden_eval_report.md` | Tùy chỉnh đường dẫn lưu báo cáo Markdown |
| `--report-json <path>`| `eval/reports/golden_eval_report.json` | Tùy chỉnh đường dẫn lưu báo cáo JSON |
| `--json-output` | *Flag* | In kết quả JSON trực tiếp ra terminal stdout thay vì in bảng định dạng |

*Ví dụ kết hợp:*
```powershell
python scripts/run_golden_eval.py --group hard_constraint --timeout 15.0 --json-output
```

---

## 4. Xem Báo Cáo Kết Quả Đánh Giá

Sau mỗi lượt thực thi, hệ thống sẽ tự động cập nhật kết quả vào:

1. **Bảng Tóm Tắt Chỉ Số KPI**:
   - File: [`eval/reports/golden_eval_summary.md`](file:///c:/Users/THANHCONG_Computers/P-088/eval/reports/golden_eval_summary.md)
   - Chứa thẻ chỉ số Pass Rate 100%, phân tích độ trễ P50/P95, cùng kiến trúc xác thực dữ liệu nguồn (Data Provenance).
2. **Báo Cáo Chi Tiết Đợt Chạy**:
   - File Markdown: [`eval/reports/golden_eval_report.md`](file:///c:/Users/THANHCONG_Computers/P-088/eval/reports/golden_eval_report.md)
   - File JSON: [`eval/reports/golden_eval_report.json`](file:///c:/Users/THANHCONG_Computers/P-088/eval/reports/golden_eval_report.json)

---

## 5. Quy Chuẩn Đánh Giá Trạng Thái (Status Conventions)

- **PASS**: Mọi assertion về dữ liệu trích xuất, ràng buộc xe, câu hỏi làm rõ hoặc phản ứng phòng thủ đều khớp chính xác với chuẩn kỳ vọng.
- **FAIL**: Một hoặc nhiều assertion bị vi phạm (ví dụ: đề xuất xe vượt quá trần ngân sách, suy đoán bừa thuộc tính không có trong input). Chi tiết lỗi được ghi rõ trong trường `failed_assertions`.
- **ERROR**: Xảy ra lỗi ngoại lệ, timeout hoặc phản hồi không đúng cấu trúc yêu cầu.
- **SKIP**: Trường hợp kiểm thử bị loại khỏi lượt chạy (không được tính vào mẫu số khi tính Pass Rate).

**Công thức tính tỷ lệ đạt (Pass Rate):**
$$\text{Pass Rate} = \frac{\text{Passed Cases}}{\text{Executed Cases}} \times 100\%$$
*(Các case có trạng thái `SKIP` không nằm trong `Executed Cases`)*

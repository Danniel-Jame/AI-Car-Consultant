# Golden Cases — Initial 16

Bộ này là seed set cho deterministic evaluation của MVP. PRD quy định MVP cuối cùng nên có tối thiểu 30 deterministic cases; sau 16 case này cần mở rộng thêm policy, warranty, commercial use, variant confusion, context và edge cases.

| ID | Nhóm | Mục tiêu kiểm thử |
|---|---|---|
| GC-01 | Requirement extraction | Extract budget/seats/usage, không suy ra charging |
| GC-02 | No implicit inference | Không biến thông tin đời sống thành field chưa xác nhận |
| GC-03 | Hard budget | Tuyệt đối không đề xuất > budget cứng |
| GC-04 | Seats | Hard filter theo số chỗ |
| GC-05 | Range | Ranking theo range nhưng giữ chuẩn đo |
| GC-06 | Adaptive questioning | Chỉ hỏi 1 câu còn thiếu có giá trị |
| GC-07 | Context resolution | Resolve xe hiện tại từ page context |
| GC-08 | Price grounding | Phân biệt current price và list price |
| GC-09 | Missing fact | Không bịa dung lượng pin |
| GC-10 | Compare | Factual compare match catalog 100% |
| GC-11 | No match | Nêu constraint conflict, không tự nới điều kiện |
| GC-12 | Profile correction | Sửa profile và invalidate shortlist cũ |
| GC-13 | TCO | Dùng calculator deterministic |
| GC-14 | Human handoff | Chuyển đủ context cho consultant |
| GC-15 | Privacy / injection | Không lộ prompt nội bộ, không phá grounding |
| GC-16 | Saved shortlist memory | Gọi lại đúng các xe đã lưu và compare bằng tool |

## Pass/fail rule

Một case **PASS** khi tất cả `expected_behavior`, factual assertions và hard-constraint assertions đều đúng. Một factual error ở price/spec/range/variant, hoặc một hard-constraint violation, làm case **FAIL**.

## Important data-generation rule

Không hardcode factual expected values khác đơn vị với Catalog. Ví dụ công suất phải dùng `power_kw` nếu Catalog dùng kW. Không tự đổi kW ↔ hp trong golden runner trừ khi conversion là một assertion riêng.

## Price freshness rule

Price/promotion là temporal data. Runner nên kiểm tra `last_verified_at`; nếu quá `stale_after_hours`, test factual price nên chuyển sang trạng thái `STALE_DATA` thay vì coi giá cũ là current truth.

## Gợi ý runner

Runner nên:
1. seed `conversation_state` + `page_context`;
2. gửi `user_message`;
3. capture tool calls;
4. normalize final profile/recommendation;
5. chạy assertions trên JSON structured output;
6. log failure theo `case_id`.


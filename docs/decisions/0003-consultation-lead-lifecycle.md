# 0003 A lead is a consultation call: Mới → Đã nhận → Đã tư vấn → Hoàn tất

Date: 2026-10-14

## Status

Accepted (customer feedback of 2026-10-14). Replaces the sales-style lead
statuses (contacted / qualified / converted) used since migration 0013.

## Context

The staff portal showed "Đã chuyển đổi — Chốt bán thành công" as the last lead
stage. The customer explained that closing a lead does not mean a car was
sold: the consultant calls the customer back, judges how promising they are,
confirms whether a test drive is arranged, and then closes the lead.

## Decision

- **Stages** (`leads.status`): `new` (Mới, nobody has taken it) → `claimed`
  (Đã nhận: a consultant claimed it or an admin assigned it) → `consulted`
  (Đã tư vấn) → `completed` (Hoàn tất). `lost` ("Không liên hệ được") closes
  a `new` or `claimed` lead early. `completed` and `lost` are final.
- **Consulted needs a classification**: `hot` (Tiềm năng cao), `considering`
  (Đang cân nhắc) or `no_need` (Chưa có nhu cầu), with an optional call note
  (`leads.classification`, `leads.consultation_note`, `leads.consulted_at`).
- **Completed needs the test-drive answer** (`leads.test_drive_confirmed`,
  yes/no; `leads.closed_at`). Confirming a booked test drive sets it to yes.
- Claiming and admin assignment move `new → claimed`; removing the owner moves
  `claimed → new`. The API (`PATCH /consultant/leads/{id}`,
  `PATCH /admin/leads/{id}/status`) accepts `classification`,
  `consultation_note` and `test_drive_confirmed` with the stage change and
  rejects a move without the required data (HTTP 409).
- Legacy values are still accepted on input and read as their stage:
  contacted / qualified / scheduled → consulted, converted → completed
  (migration `20261014_0019` maps stored rows the same way).
- Metrics count completed consultations, high-potential customers and
  confirmed test drives; nothing is labelled as a sale.
- Test drives of the same model, day and slot at one showroom may overlap; no
  block or warning (customer decision, same day).

## Alternatives Considered

1. Rename the old stages only: keeps "qualified/converted" semantics that no
   longer match the work, and no place to record the classification.
2. Free-text outcome: not comparable across consultants or showrooms.

## Consequences

Positive:

- The pipeline matches the consultant's real job; dashboards compare
  showrooms and consultants on completed consultations and hot customers.

Tradeoffs:

- Kanban cannot drop a card into "Đã tư vấn" or "Hoàn tất": those moves need
  the lead's form (classification, test-drive answer).
- Clients that still send `converted` get `completed` semantics and must also
  send the test-drive answer.

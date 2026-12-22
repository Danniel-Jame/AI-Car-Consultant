# 0002 Showroom lead pool with first-claim-wins, one staff portal for every role

Date: 2026-10-13

## Status

Accepted (customer request of 2026-10-13), amended 2026-10-14 (see the end). Supersedes the "fewest open
leads wins" routing rule and the staff role picker of
[0001](0001-showroom-lead-routing-and-portal-login.md); the rest of 0001
(showrooms as data, showroom → city → global fallback, portal-scoped
sign-in) stands.

## Context

The customer asked that:

- Consultants and admins share one portal frame instead of choosing a role at
  sign-in. Every account sees the same menu; a feature its role may not use
  says "Tài khoản của bạn không có quyền sử dụng chức năng này". Admins hold
  the highest permission and can use everything.
- The portal has a notification bell. When a lead arrives at a showroom
  (e.g. Long Biên), every consultant of that showroom is notified in real
  time; whoever clicks first takes the lead and the others' notice changes to
  "already taken".

## Decision

- **Sign-in.** `/staff/login` has no role choice and sends `portal=staff`
  only; the backend admits consultants and admins and refuses customers.
  `role=` stays accepted for older clients.
- **One menu.** The same navigation for every staff role. Admin-only tools
  (Showroom & đội ngũ, Khách hàng, Dòng xe & thông số, Màu sắc & media) show
  a lock for consultants and render a no-permission panel; their `/admin/*`
  endpoints still require the admin role. Admins can use every page,
  including Pipeline (`PATCH /admin/leads/{id}/status`, same transitions).
- **Lead pool.** Routing picks a pool, not a person: active consultants of
  the chosen showroom → of the customer's city → everyone
  (`src/services/lead_routing.py`). The lead stays unassigned
  (`consultant_id NULL`, `assignment_reason` = pool) and each pool member
  gets a `lead_pool` notice; every active admin gets a `lead_new` notice.
- **First claim wins.** `POST /staff/leads/{id}/claim` (consultant, must be in
  the pool) sets the owner with one conditional `UPDATE … WHERE
  consultant_id IS NULL`; a later claim gets HTTP 409 naming the owner. Admin
  assignment (`manual`) also closes the pool and notifies the assignee
  (`lead_assigned`). Admin "reroute" now re-opens the lead to its pool.
- **Realtime.** `GET /staff/notifications/stream` is server-sent events,
  authenticated with the bearer header (read with `fetch`, never a token in
  the URL). Every change to a lead pushes the fresh state of all its notices.
  Notice text and state (`open` / `mine` / `taken`) are derived from the lead
  on read, so they never go stale. Clients reload the list on (re)connect.
- A test-drive booked later at another showroom re-offers the lead only while
  it is still `new` and unclaimed.

## Alternatives Considered

1. Keep automatic assignment and only notify: does not give the team the
   "first to click takes it" behaviour the customer asked for.
2. WebSocket: two-way traffic is not needed; SSE works through the existing
   Vite/nginx `/api` proxy and plain HTTP auth.
3. Polling: not real time, and the losing consultant would see a stale
   "Nhận lead" button.

## Consequences

Positive:

- A lead reaches the people who can serve it, and nobody works it twice.
- Admins see every new lead and who took it.

Tradeoffs:

- A lead nobody claims stays unassigned; admins watch "Chỉ lead chưa phân
  bổ" and assign manually. No automatic timeout fallback yet.
- The event broker is in-process (one uvicorn worker, like the rate limiter).
  Several backend replicas would need Redis pub/sub or Postgres
  LISTEN/NOTIFY; claims stay correct regardless because the database decides.
- Proxies in front of the API must not buffer `text/event-stream`
  (the endpoint sends `X-Accel-Buffering: no` and a 15 s keep-alive).

## Follow-Up

- Optional: auto-assign or escalate a lead left unclaimed for N minutes.
- Optional: browser push / sound for notices while the tab is in the background.

## Amendment 2026-10-14

Customer feedback of 2026-10-14 changes three points; the pool and
first-claim-wins rules stand.

- **Menu follows the role.** Consultants no longer see the admin tools with a
  lock; the Quản trị group and "Xu hướng dòng xe" are hidden for them. A
  direct URL still renders the no-permission panel and the `/admin/*`
  endpoints still require the admin role. The pipeline is the Kanban view of
  the lead page (`/staff/leads?view=kanban`; `/staff/pipeline` redirects).
- **Admins are notified only when a lead needs them.** No `lead_new` notice
  per lead. `lead_no_team`: the chosen showroom has no active consultant (the
  lead fell back to the city or everyone) or no pool exists. `lead_unclaimed`:
  a new lead nobody claimed within 30 minutes, created when an admin's list is
  read (the admin bell reloads every 60 s). Both are marked read once the lead
  has an owner.
- **The team does not see who took a lead.** Other pool members read
  "Đã được tiếp nhận"; the 409 on a late claim says "Lead đã được tiếp nhận."
  without the owner's name. Admin notices keep the owner.

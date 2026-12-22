# 0001 Showroom lead routing and role-scoped sign-in portals

Date: 2026-10-12

## Status

Accepted (customer feedback round of 2026-10-12)

Routing by fewest open leads and the staff role picker are superseded by
[0002](0002-showroom-lead-pool-and-unified-staff-portal.md).

## Context

Every new lead went to the earliest-created consultant, and registering a
consultant swept all unassigned leads to that account. Admin accounts could
sign in on the customer site. The customer asked that a lead go to a
consultant of the showroom the customer chose, that each role sign in only on
its own page, and that consultant and admin share one portal with features
split by role.

## Decision

- Showrooms are first-class data (`showrooms`). Consultants belong to one
  showroom; leads and test drives record the chosen showroom.
- Routing (`src/services/lead_routing.py`): consultants of the chosen showroom
  → consultants of the customer's city → all active consultants. Inside a pool
  the consultant with the fewest open leads (new, contacted, qualified) wins;
  ties go to the least recently assigned, then the oldest account. The pool
  used is stored as `assignment_reason` (`showroom`, `city`, `global`,
  `manual` for admin reassignment).
- The web test-drive form requires a showroom. The API keeps `showroom_id`
  optional for older clients; such leads route by city, then globally.
- `/auth/token` accepts `portal=customer|staff` and `role=consultant|admin`.
  The customer page sends `portal=customer`; the staff page sends
  `portal=staff&role=…`. A mismatch is HTTP 403 after the password check, so
  a wrong password never reveals the account's role.
- One staff portal at `/staff/*`; navigation and data scope follow the role.
  Admin-only pages are guarded in the router and every `/admin/*` endpoint
  requires the admin role. Old `/consultant/*` and `/admin/*` URLs redirect.

## Alternatives Considered

1. Round-robin across all consultants: ignores where the customer can
   actually drive the car.
2. Separate sign-in endpoints per role: duplicates the lockout and token
   logic that `/auth/token` already owns.

## Consequences

Positive:

- Leads reach a consultant who can host the test drive; admins can see why.
- A staff account cannot obtain a token through the customer page.

Tradeoffs:

- A showroom without an active consultant falls back to its city; admins must
  keep showroom staffing current (Showroom & đội ngũ page).
- Clients that omit `portal` keep the previous behaviour (any role).

## Follow-Up

- Consider making `portal` mandatory once all clients send it.
- Consultant capacity (working hours, leave) is not modelled yet.

# EventHub — Booking Scenarios Test Scenarios

Generated: 2026-12-10
Scope: Booking Management — creation, viewing, cancellation, clear-all, refund eligibility, admin booking operations, and the FIFO/seat/security rules that govern bookings.
Sources: `.claude/skills/eventhub-domain/*.md`, `backend/src/services/bookingService.js`, `backend/src/services/eventService.js` (seat math consumed by bookings), `backend/src/controllers/bookingController.js`, `backend/src/validators/bookingValidator.js`, `backend/src/repositories/bookingRepository.js`, `frontend/app/{events/[id],bookings,admin/bookings}/*`, `frontend/components/bookings/BookingCard.jsx`.

---

## Happy Path

### TC-001: Book an event successfully
**Category**: Happy Path
**Priority**: P0
**Preconditions**: Logged in; event has ≥1 available seat
**Steps**:
1. On `/events/:id`, set quantity (1–10, capped at available seats)
2. Fill customer name, email, phone
3. Click "Confirm Booking"
**Expected Results**: `POST /api/bookings` returns 201; confirmation card shows booking ref, customer, tickets, total
**Business Rule**: Flow 3 — Book an Event; `bookingService.createBooking`
**Suggested Layer**: E2E

---

### TC-002: Booking reference displayed matches the API response
**Category**: Happy Path
**Priority**: P1
**Preconditions**: Same as TC-001
**Steps**:
1. Complete a booking
2. Read the `bookingRef` shown in the confirmation card
**Expected Results**: Ref is visible, mono-font, matches format `X-XXXXXX`
**Business Rule**: Business rule #7 — Booking Reference Format
**Suggested Layer**: E2E

---

### TC-003: Navigate to "View My Bookings" after booking
**Category**: Happy Path
**Priority**: P2
**Preconditions**: Just completed a booking
**Steps**:
1. On the confirmation card, click "View My Bookings"
**Expected Results**: Navigates to `/bookings`; the new booking appears in the list
**Business Rule**: Flow 3, step 6–7
**Suggested Layer**: E2E

---

### TC-004: View bookings list with existing bookings
**Category**: Happy Path
**Priority**: P0
**Preconditions**: User has ≥1 confirmed booking
**Steps**:
1. Navigate to `/bookings`
**Expected Results**: Booking cards render with ref, event name, quantity, total, "View Details" link
**Business Rule**: Flow 4 — Manage Bookings
**Suggested Layer**: E2E

---

### TC-005: View single booking detail page
**Category**: Happy Path
**Priority**: P0
**Preconditions**: User has ≥1 booking
**Steps**:
1. From `/bookings`, click "View Details"
**Expected Results**: `/bookings/:id` shows event details, customer details, payment summary, refund section, and booking metadata
**Business Rule**: Flow 4
**Suggested Layer**: E2E

---

### TC-006: Refund eligibility — single ticket is eligible
**Category**: Happy Path
**Priority**: P1
**Preconditions**: Booking with `quantity === 1`
**Steps**:
1. On the booking detail page, click "Check eligibility for refund?"
2. Wait for the 4-second check to resolve
**Expected Results**: Result shows "Eligible for refund. Single-ticket bookings qualify for a full refund."
**Business Rule**: Business rule #8 — Refund Eligibility
**Suggested Layer**: Component

---

### TC-007: Cancel a single booking from the detail page
**Category**: Happy Path
**Priority**: P0
**Preconditions**: Booking with `status === 'confirmed'`
**Steps**:
1. Click "Cancel Booking" → confirm in the dialog
**Expected Results**: Success toast; redirected to `/bookings`; booking no longer listed
**Business Rule**: `bookingService.cancelBooking`
**Suggested Layer**: E2E

---

### TC-008: Clear all bookings
**Category**: Happy Path
**Priority**: P1
**Preconditions**: ≥1 booking exists
**Steps**:
1. On `/bookings`, click "Clear all bookings" → confirm the browser dialog
**Expected Results**: All bookings removed; empty state shown
**Business Rule**: `bookingService.clearAllBookings`
**Suggested Layer**: E2E

---

### TC-009: Admin — view all bookings with a status filter
**Category**: Happy Path
**Priority**: P2
**Preconditions**: Bookings exist
**Steps**:
1. Navigate to `/admin/bookings`
2. Select "Confirmed" from the status dropdown
**Expected Results**: Table shows only matching bookings; page resets to 1
**Business Rule**: `bookingService.getBookings` status filter
**Suggested Layer**: API

---

### TC-010: Admin — view booking detail in a modal
**Category**: Happy Path
**Priority**: P2
**Preconditions**: ≥1 booking exists
**Steps**:
1. On `/admin/bookings`, click "View" on a row
**Expected Results**: Modal opens showing reference, status, event, customer, tickets, total, booked-on date
**Business Rule**: Flow 5 (admin booking management)
**Suggested Layer**: Component

---

### TC-011: Admin — cancel a booking from the admin bookings page
**Category**: Happy Path
**Priority**: P2
**Preconditions**: A confirmed booking exists
**Steps**:
1. Click "Cancel" on a row → confirm
**Expected Results**: "Booking cancelled" toast; row's status updates (or row removed on refetch)
**Business Rule**: `bookingService.cancelBooking`
**Suggested Layer**: E2E

---

### TC-012: Look up a booking by reference code
**Category**: Happy Path
**Priority**: P2
**Preconditions**: A booking with a known `bookingRef` exists, owned by the caller
**Steps**:
1. `GET /api/bookings/ref/:ref` with the owner's token
**Expected Results**: 200, returns the booking with `event` included
**Business Rule**: `bookingService.getBookingByRef`
**Suggested Layer**: API

---

## Business Rules

### TC-100: Booking reference prefix matches event title's first character
**Category**: Business Rule
**Priority**: P0
**Preconditions**: Any bookable event, e.g. title "Tech Summit"
**Steps**:
1. Book the event
2. Inspect `bookingRef`
**Expected Results**: Ref starts with `T-` (uppercased first character of the title)
**Business Rule**: `randomRef(eventTitle)` — `bookingService.js:11`
**Suggested Layer**: Unit + API

---

### TC-101: Price calculation — totalPrice = price × quantity
**Category**: Business Rule
**Priority**: P0
**Preconditions**: Event with a known price, e.g. $199
**Steps**:
1. Book 3 tickets
**Expected Results**: `totalPrice` = 199 × 3 = 597
**Business Rule**: `bookingService.js:99`
**Suggested Layer**: Unit + API

---

### TC-102: Max 9 bookings per user — FIFO prunes the oldest on the 10th
**Category**: Business Rule
**Priority**: P0
**Preconditions**: User already has 9 bookings across ≥2 different events
**Steps**:
1. Create a 10th booking for an event different from the oldest booking's event
**Expected Results**: The oldest booking (for a different event) is deleted; 9 bookings remain, including the new one
**Business Rule**: Business rule #4; `bookingService.js:70-78`, `findOldestUserBookingExcludingEvent`
**Suggested Layer**: API

---

### TC-103: FIFO same-event fallback permanently burns a seat
**Category**: Business Rule
**Priority**: P0
**Preconditions**: User has 9 bookings, all for the same single event
**Steps**:
1. Create a 10th booking for that same event
**Expected Results**: The oldest booking (necessarily the same event) is pruned; `eventRepository.decrementSeats` is called so the event's DB `availableSeats` permanently drops by the new booking's quantity
**Business Rule**: `sameEventFallback` branch — `bookingService.js:94-97`
**Suggested Layer**: API

---

### TC-104: Static event seat availability is a fixed shared DB value, displayed per-user
**Category**: Business Rule
**Priority**: P1
**Preconditions**: A static event with a known `availableSeats`, as seen by both User A and User B
**Steps**:
1. Book N tickets as User A
2. Fetch the event as User A and as User B
**Expected Results**: The static event's stored seat count stays fixed and shared; each user sees it minus only their own bookings. User A sees `availableSeats` reduced by N; User B sees it unchanged. Same per-user computation as dynamic events (see TC-105) — booking never writes the DB field (except the FIFO same-event fallback, TC-103). Verified on the live API: A 224 → 222, B 224 → 224
**Business Rule**: Business rule #6
**Suggested Layer**: API

---

### TC-105: Dynamic event seat availability is computed per-user
**Category**: Business Rule
**Priority**: P0
**Preconditions**: A dynamic event with `totalSeats = 10`, owned by User A
**Steps**:
1. User A books 3 tickets
2. User A re-fetches the event
**Expected Results**: User A sees `availableSeats = 7` (10 − 3), computed as `totalSeats − Σ(this user's bookings)`, not a shared decremented field
**Business Rule**: Business rule #6; `eventService.withPersonalSeats`
**Suggested Layer**: API

---

### TC-106: Same user can book the same dynamic event multiple times
**Category**: Business Rule
**Priority**: P1
**Preconditions**: Dynamic event with sufficient seats
**Steps**:
1. Book 2 tickets for the event
2. Book 2 more tickets for the same event
**Expected Results**: Both bookings succeed; per-user available seats = `totalSeats − 4` after both
**Business Rule**: Business rule #6 — "allows the same user to book the same event multiple times for testing"
**Suggested Layer**: API

---

### TC-107: Cancelling a dynamic-event booking does not touch the event's DB seat field
**Category**: Business Rule
**Priority**: P1
**Preconditions**: A dynamic-event booking exists
**Steps**:
1. Cancel the booking
2. Re-fetch the event
**Expected Results**: Event's raw `availableSeats` column is unchanged; the booking's removal simply drops out of the per-user sum used to compute displayed availability, so perceived availability increases
**Business Rule**: `bookingService.cancelBooking` comment — "no event update needed" for dynamic events
**Suggested Layer**: API

---

### TC-108: Deleting a dynamic event cascades to delete its bookings
**Category**: Business Rule
**Priority**: P1
**Preconditions**: A dynamic event with ≥1 booking against it
**Steps**:
1. Delete the event
2. Attempt to fetch the booking that referenced it
**Expected Results**: Event deleted; associated booking(s) are gone too (Prisma `onDelete: Cascade` on `Booking.event`); `GET /api/bookings/:id` → 404
**Business Rule**: `schema.prisma` — `Booking.event` relation cascade
**Suggested Layer**: API

---

### TC-109: Booking quantity UI is capped at `min(10, availableSeats)`
**Category**: Business Rule
**Priority**: P1
**Preconditions**: An event with `availableSeats` between 1 and 9
**Steps**:
1. On the event detail page, click "+" repeatedly
**Expected Results**: Quantity stops incrementing at `availableSeats` (not 10) when seats are the binding constraint
**Business Rule**: `events/[id]/page.tsx` — `maxQty = Math.min(10, event.availableSeats)`
**Suggested Layer**: Component

---

### TC-110: Refund eligibility rule — exactly quantity=1 is eligible, any quantity>1 is ineligible
**Category**: Business Rule
**Priority**: P1
**Preconditions**: Bookings with quantity 1 and quantity >1 (e.g. 2, 5, 10)
**Steps**:
1. Check refund eligibility for each
**Expected Results**: Only `quantity === 1` returns "Eligible"; every value from 2–10 returns "Not eligible… (N tickets) are non-refundable"
**Business Rule**: Business rule #8
**Suggested Layer**: Component

---

### TC-111: Refund eligibility check always takes exactly 4 seconds
**Category**: Business Rule
**Priority**: P2
**Preconditions**: Any booking
**Steps**:
1. Click "Check eligibility for refund?" and measure time to result
**Expected Results**: Spinner visible immediately; result appears at ~4000ms, not before
**Business Rule**: `RefundEligibility` — `setTimeout(…, 4000)`
**Suggested Layer**: Component

---

## Security

### TC-200: Cross-user `GET /api/bookings/:id` returns 403
**Category**: Security
**Priority**: P0
**Preconditions**: User A owns booking #N; acting as User B
**Steps**:
1. `GET /api/bookings/:N` with User B's token
**Expected Results**: 403 Forbidden
**Business Rule**: `bookingService.getBookingById` — `booking.userId !== userId` — `bookingService.js:57`
**Suggested Layer**: API

---

### TC-201: Cross-user `DELETE /api/bookings/:id` returns 403
**Category**: Security
**Priority**: P0
**Preconditions**: Same as TC-200
**Steps**:
1. `DELETE /api/bookings/:N` as User B
**Expected Results**: 403 Forbidden; the booking is NOT deleted
**Business Rule**: `bookingService.cancelBooking` — `bookingService.js:129`
**Suggested Layer**: API

---

### TC-202: Cross-user `GET /api/bookings/ref/:ref` returns 403
**Category**: Security
**Priority**: P1
**Preconditions**: Same as TC-200, using the booking's ref instead of its id
**Steps**:
1. `GET /api/bookings/ref/:ref` as User B
**Expected Results**: 403 Forbidden
**Business Rule**: `bookingService.getBookingByRef` — `bookingService.js:64`
**Suggested Layer**: API

---

### TC-203: Unauthenticated `GET /api/bookings` returns 401
**Category**: Security
**Priority**: P0
**Preconditions**: None
**Steps**:
1. Call the endpoint with no `Authorization` header
**Expected Results**: 401 `{ success:false, error:"Unauthorized" }`
**Business Rule**: `authMiddleware.js`
**Suggested Layer**: API

---

### TC-204: Unauthenticated `GET /api/bookings/:id` returns 401
**Category**: Security
**Priority**: P1
**Preconditions**: None
**Steps**:
1. Call with no token
**Expected Results**: 401 Unauthorized
**Business Rule**: `authMiddleware.js`
**Suggested Layer**: API

---

### TC-205: Unauthenticated `DELETE /api/bookings/:id` returns 401
**Category**: Security
**Priority**: P1
**Preconditions**: None
**Steps**:
1. Call with no token
**Expected Results**: 401 Unauthorized; booking is untouched
**Business Rule**: `authMiddleware.js`
**Suggested Layer**: API

---

### TC-206: Frontend renders "Access Denied" (not "not found") for a cross-user booking
**Category**: Security
**Priority**: P1
**Preconditions**: Two accounts; User A's booking id known to User B
**Steps**:
1. As User B, navigate to `/bookings/:userA_booking_id`
**Expected Results**: `EmptyState` title is exactly "Access Denied" (branch keyed on `error.status === 403`), not the generic "Booking not found"
**Business Rule**: `app/bookings/[id]/page.tsx:118-128`; Flow 6 — Cross-User Security
**Suggested Layer**: E2E

---

### TC-207: XSS payload in booking customer fields is not executed
**Category**: Security
**Priority**: P1
**Preconditions**: None
**Steps**:
1. Book an event with `customerName = "<script>alert(1)</script>"`
2. View the booking detail page
**Expected Results**: Name is stored/returned as plain text and rendered as inert text by React (no script execution); no stored-XSS
**Business Rule**: React's default escaping; no server-side sanitization/escaping bug
**Suggested Layer**: E2E

---

## Negative / Error Scenarios

### TC-300: Create booking with quantity = 0 returns 400
**Category**: Negative
**Priority**: P0
**Preconditions**: Valid event
**Steps**:
1. `POST /api/bookings` with `quantity: 0`
**Expected Results**: 400, field `quantity`, `"Quantity must be an integer between 1 and 10"`
**Business Rule**: `bookingValidator.js:39`
**Suggested Layer**: API

---

### TC-301: Create booking with quantity = 11 returns 400
**Category**: Negative
**Priority**: P0
**Preconditions**: Valid event with ≥11 available seats
**Steps**:
1. `POST /api/bookings` with `quantity: 11`
**Expected Results**: 400, quantity validation error (max 10)
**Business Rule**: `bookingValidator.js:39`
**Suggested Layer**: API

---

### TC-302: Create booking with missing required fields returns 400 with per-field details
**Category**: Negative
**Priority**: P1
**Preconditions**: None
**Steps**:
1. `POST /api/bookings` with only `eventId`, omitting `customerName`/`customerEmail`/`customerPhone`/`quantity`
**Expected Results**: 400, `details[]` lists each missing field with its message
**Business Rule**: `bookingValidator.js`
**Suggested Layer**: API

---

### TC-303: Create booking with an invalid customer email returns 400
**Category**: Negative
**Priority**: P2
**Preconditions**: None
**Steps**:
1. `POST /api/bookings` with `customerEmail: "not-valid"`
**Expected Results**: 400, field `customerEmail`
**Business Rule**: `bookingValidator.js` `.isEmail()`
**Suggested Layer**: API

---

### TC-304: Create booking with a phone under 10 digits returns 400
**Category**: Negative
**Priority**: P2
**Preconditions**: None
**Steps**:
1. `POST /api/bookings` with `customerPhone: "12345"`
**Expected Results**: 400, field `customerPhone`, min-length message
**Business Rule**: `bookingValidator.js:33`
**Suggested Layer**: API

---

### TC-305: Create booking with letters in the phone field returns 400
**Category**: Negative
**Priority**: P2
**Preconditions**: None
**Steps**:
1. `POST /api/bookings` with `customerPhone: "abcdefghij"`
**Expected Results**: 400 — fails both the length-as-digits intent and the `matches()` charset rule
**Business Rule**: `bookingValidator.js:34`
**Suggested Layer**: API

---

### TC-306: Create booking for a non-existent eventId returns 404
**Category**: Negative
**Priority**: P0
**Preconditions**: None
**Steps**:
1. `POST /api/bookings` with `eventId: 999999`
**Expected Results**: 404 `"Event with id 999999 not found"`
**Business Rule**: `bookingService.js:83`
**Suggested Layer**: API

---

### TC-307: Create booking requesting more tickets than available returns 400
**Category**: Negative
**Priority**: P0
**Preconditions**: Event with `personalAvailable < quantity` requested
**Steps**:
1. Request `quantity` greater than remaining personal availability
**Expected Results**: 400 `"Only N seat(s) available, but Q requested"`
**Business Rule**: `bookingService.js:88-91`, `InsufficientSeatsError`
**Suggested Layer**: API

---

### TC-308: `GET /api/bookings/:id` for a non-existent id returns 404
**Category**: Negative
**Priority**: P1
**Preconditions**: None
**Steps**:
1. `GET /api/bookings/999999`
**Expected Results**: 404
**Business Rule**: `bookingService.getBookingById`
**Suggested Layer**: API

---

### TC-309: `GET /api/bookings/ref/:ref` for an unknown ref returns 404
**Category**: Negative
**Priority**: P2
**Preconditions**: None
**Steps**:
1. `GET /api/bookings/ref/Z-ZZZZZZ`
**Expected Results**: 404
**Business Rule**: `bookingService.getBookingByRef`
**Suggested Layer**: API

---

### TC-310: Cancelling an already-deleted/non-existent booking returns 404
**Category**: Negative
**Priority**: P1
**Preconditions**: Booking id that doesn't exist (or was already cancelled)
**Steps**:
1. `DELETE /api/bookings/:id` twice in a row (second call)
**Expected Results**: Second call returns 404 `"Booking with id :id not found"`
**Business Rule**: `bookingService.cancelBooking` — `findById` returns null
**Suggested Layer**: API

---

### TC-311: Bookings list shows "Couldn't load bookings" + Retry on server error
**Category**: Negative
**Priority**: P1
**Preconditions**: Mock `GET /api/bookings` to fail
**Steps**:
1. Load `/bookings`
**Expected Results**: `EmptyState` "Couldn't load bookings" + "Retry" button calls `refetch()`
**Business Rule**: `app/bookings/page.tsx` `isError` branch
**Suggested Layer**: Component

---

### TC-312: Admin bookings page shows "Couldn't load bookings" + Retry on server error
**Category**: Negative
**Priority**: P2
**Preconditions**: Mock `GET /api/bookings` (admin query) to fail
**Steps**:
1. Load `/admin/bookings`
**Expected Results**: `EmptyState` + Retry
**Business Rule**: `app/admin/bookings/page.tsx` `isError` branch
**Suggested Layer**: Component

---

### TC-313: Booking detail page for a deleted booking shows "Booking not found"
**Category**: Negative
**Priority**: P1
**Preconditions**: A booking id that no longer exists
**Steps**:
1. Navigate to `/bookings/:deletedId`
**Expected Results**: `EmptyState` "Booking not found" (404 branch, distinct from the 403 "Access Denied" branch — see TC-206)
**Business Rule**: `app/bookings/[id]/page.tsx:118-128`
**Suggested Layer**: Component

---

## Edge Cases

### TC-400: Creating the 9th booking does not trigger FIFO pruning; the 10th does
**Category**: Edge Case
**Priority**: P0
**Preconditions**: User has exactly 8 bookings
**Steps**:
1. Create a 9th booking → verify no pruning
2. Create a 10th booking → verify pruning occurs
**Expected Results**: Exactly at the boundary — 9 bookings is allowed with no deletion; the moment a 10th is attempted, the oldest is removed first
**Business Rule**: `MAX_USER_BOOKINGS = 9`, `count >= MAX_USER_BOOKINGS` check
**Suggested Layer**: API

---

### TC-401: Decrement button disabled at quantity = 1
**Category**: Edge Case
**Priority**: P1
**Preconditions**: On the event detail booking form
**Steps**:
1. Observe the "−" button at the initial quantity of 1
**Expected Results**: Button is disabled (`disabled={form.quantity <= 1}`); quantity never goes below 1
**Business Rule**: `events/[id]/page.tsx:122`
**Suggested Layer**: Component

---

### TC-402: Increment button disabled at `maxQty`
**Category**: Edge Case
**Priority**: P1
**Preconditions**: Event with `availableSeats >= 10` (so `maxQty = 10`)
**Steps**:
1. Click "+" until quantity reaches 10
**Expected Results**: "+" button disables at 10; quantity never exceeds `min(10, availableSeats)`
**Business Rule**: `events/[id]/page.tsx:127-129`
**Suggested Layer**: Component

---

### TC-403: Refund eligibility at the quantity=2 boundary is ineligible
**Category**: Edge Case
**Priority**: P1
**Preconditions**: Booking with `quantity = 2` (lowest multi-ticket value)
**Steps**:
1. Check refund eligibility
**Expected Results**: "Not eligible… (2 tickets) are non-refundable" — confirms the cutoff is strictly `quantity === 1`, not `<= 2` or similar
**Business Rule**: Business rule #8
**Suggested Layer**: Component

---

### TC-404: Event title starting with a digit — ref prefix is that digit
**Category**: Edge Case
**Priority**: P2
**Preconditions**: Event titled e.g. `"100 Days Festival"`
**Steps**:
1. Book the event
**Expected Results**: `bookingRef` starts with `1-`
**Business Rule**: `randomRef` uses `title[0]` verbatim (uppercased), no alpha-only filtering
**Suggested Layer**: Unit

---

### TC-405: Event title starting with a lowercase letter — ref prefix is uppercased
**Category**: Edge Case
**Priority**: P2
**Preconditions**: Event titled e.g. `"meetup night"`
**Steps**:
1. Book the event
**Expected Results**: `bookingRef` starts with `M-`
**Business Rule**: `randomRef(eventTitle)` — `.toUpperCase()`
**Suggested Layer**: Unit

---

### TC-406: Booking reference collision retry eventually falls back to a timestamp suffix
**Category**: Edge Case
**Priority**: P2
**Preconditions**: Mock `bookingRepository.findByRef` to always return a match (simulate persistent collision)
**Steps**:
1. Trigger `generateUniqueRef` with the mocked always-colliding repository
**Expected Results**: After 10 attempts, falls back to `<prefix>-<base36 timestamp>` instead of looping forever
**Business Rule**: `bookingService.js:21-32`
**Suggested Layer**: Unit

---

### TC-407: Booking the last available seat results in a SOLD OUT state
**Category**: Edge Case
**Priority**: P1
**Preconditions**: Event with `availableSeats = 1`
**Steps**:
1. Book the last seat (quantity 1)
2. Re-view the event detail page
**Expected Results**: `availableSeats` becomes 0; UI shows "SOLD OUT" in red; "Confirm Booking" button becomes disabled and reads "Sold Out"
**Business Rule**: `events/[id]/page.tsx:83,152-153,241`
**Suggested Layer**: E2E

---

### TC-408: Requesting exactly one more ticket than available returns the precise remaining count
**Category**: Edge Case
**Priority**: P2
**Preconditions**: Event with `personalAvailable = 3`
**Steps**:
1. `POST /api/bookings` with `quantity: 4`
**Expected Results**: 400 `"Only 3 seat(s) available, but 4 requested"` — message numbers are accurate, not generic
**Business Rule**: `bookingService.js:89-91`
**Suggested Layer**: API

---

### TC-409: Decimal ticket price produces an exact, non-floating-point-glitched total
**Category**: Edge Case
**Priority**: P2
**Preconditions**: Event priced at e.g. $49 (Marathon Chennai) or a custom $0.10 dynamic event
**Steps**:
1. Book 3 tickets at $0.10 each
**Expected Results**: `totalPrice = 0.30` exactly (Prisma `Decimal` arithmetic, with `parseFloat()` applied before JS multiplication) — verify no `0.30000000000000004`-style drift in the stored/returned value
**Business Rule**: `bookingService.js:99`, `Event.price @db.Decimal(10,2)`
**Suggested Layer**: API

---

### TC-410: Rapid double-click on "Confirm Booking" does not create two bookings
**Category**: Edge Case
**Priority**: P1
**Preconditions**: Valid booking form state
**Steps**:
1. Double-click "Confirm Booking" as fast as possible
**Expected Results**: Button becomes `disabled` the instant `isPending` flips true, so only one `POST /api/bookings` is sent
**Business Rule**: `Button.jsx` — `disabled={disabled || loading}`
**Suggested Layer**: Component

---

### TC-411: "Clear all bookings" with zero existing bookings is a no-op, not an error
**Category**: Edge Case
**Priority**: P3
**Preconditions**: User has 0 bookings
**Steps**:
1. `DELETE /api/bookings` (clear all)
**Expected Results**: 200, `"0 booking(s) cleared"` — no error even though nothing was deleted
**Business Rule**: `bookingService.clearAllBookings` / `deleteMany` returns `count: 0` safely
**Suggested Layer**: API

---

### TC-412: A rejected booking at the 9-booking cap does not FIFO-prune an existing booking
**Category**: Edge Case
**Priority**: P1
**Preconditions**: User has exactly 9 bookings, all on a 12-seat user-created event (3 seats personally available)
**Steps**:
1. `POST /api/bookings` for that event with `quantity: 5`
**Expected Results**: 400 `InsufficientSeatsError`; all 9 existing bookings are still present (a rejected request has no side effects)
**Business Rule**: `bookingService.createBooking` — FIFO prune (`:70-78`) must only run for a booking that will actually be created. **Currently fails**: the prune runs before the event lookup / seat check (`:80-91`), so the oldest booking is deleted even though the request is rejected (observed: 9 → 8 bookings, error reports "Only 4 seat(s) available")
**Suggested Layer**: API

---

## UI State

### TC-500: Bookings list loading skeleton
**Category**: UI State
**Priority**: P2
**Preconditions**: `isLoading = true` (mocked)
**Steps**:
1. Render `/bookings` mid-fetch
**Expected Results**: 5 `BookingCardSkeleton` placeholders
**Business Rule**: `app/bookings/page.tsx:66-70`
**Suggested Layer**: Component

---

### TC-501: Bookings list empty state
**Category**: UI State
**Priority**: P1
**Preconditions**: Zero bookings
**Steps**:
1. Load `/bookings` with no bookings
**Expected Results**: "No bookings yet" + "Browse Events" CTA link to `/events`
**Business Rule**: `app/bookings/page.tsx:80-92`
**Suggested Layer**: Component

---

### TC-502: Booking detail full-screen spinner while loading
**Category**: UI State
**Priority**: P2
**Preconditions**: `isLoading = true` (mocked)
**Steps**:
1. Render `/bookings/:id` mid-fetch
**Expected Results**: Centered `Spinner size="lg"` only, no partial content flash
**Business Rule**: `app/bookings/[id]/page.tsx:114-116`
**Suggested Layer**: Component

---

### TC-503: Cancel button hidden for non-confirmed bookings
**Category**: UI State
**Priority**: P2
**Preconditions**: A booking with `status !== 'confirmed'`
**Steps**:
1. View its detail page
**Expected Results**: "Cancel Booking" button is not rendered (conditionally shown only when `status === 'confirmed'`)
**Business Rule**: `app/bookings/[id]/page.tsx:166-168`
**Suggested Layer**: Component

---

### TC-504: Refund eligibility full state machine — idle → checking → result
**Category**: UI State
**Priority**: P2
**Preconditions**: quantity = 1 booking
**Steps**:
1. Observe the "Check eligibility" link, click it, observe spinner, then result
**Expected Results**: Link disappears once clicked; spinner (`#refund-spinner`) shows during the 4s wait, then is replaced entirely by the result block (`#refund-result`) — never both visible at once
**Business Rule**: `RefundEligibility` component state machine
**Suggested Layer**: Component

---

### TC-505: "Clear all bookings" shows a transient "Clearing…" disabled state
**Category**: UI State
**Priority**: P2
**Preconditions**: ≥1 booking
**Steps**:
1. Click "Clear all bookings", observe the button during the in-flight request
**Expected Results**: Button text becomes "Clearing…" and is `disabled` until the request resolves
**Business Rule**: `app/bookings/page.tsx:54-61`
**Suggested Layer**: Component

---

### TC-506: Confirm dialogs block cancellation until explicitly confirmed
**Category**: UI State
**Priority**: P1
**Preconditions**: Cancel-booking confirm dialog open (from either `BookingCard` or the booking detail page)
**Steps**:
1. Open the dialog, then click outside / "Cancel" / the close icon (not the confirm button)
**Expected Results**: No API call is made; the booking remains unchanged and still `confirmed`
**Business Rule**: `ConfirmDialog` usage in `BookingCard.jsx:90-98` and `bookings/[id]/page.tsx:215-223`
**Suggested Layer**: Component

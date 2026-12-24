import { test, expect } from '@playwright/test';
import { users } from '../data/testData.js';
import {
  authHeaders, createEvent, deleteEvent, createBooking, requestBooking,
  getEvent, listBookings, clearAllBookings,
} from './helpers.js';

// ── API-layer coverage for TC-307 (over-requesting seats returns 400) and TC-412 ──
// Rule: bookingService.createBooking — personalAvailable = event.availableSeats − my booked
// quantity for that event; if personalAvailable < quantity → InsufficientSeatsError (400)
// "Only N seat(s) available, but Q requested".
//
// Each test creates its own small user-created event so the precondition is exact and
// doesn't depend on the live site's shared, depleting static-event seats. These tests
// clear the shared account's bookings, so they rely on `workers: 1` (playwright.config.ts).

test.describe.configure({ mode: 'serial' });

test.describe('Insufficient seats (API) — TC-307, TC-412', () => {
  let headers;
  let event;

  test.beforeEach(async ({ request }) => {
    headers = await authHeaders(request, users.primary);
    await clearAllBookings(request, headers);
  });

  test.afterEach(async ({ request }) => {
    // try/finally: a failed booking clear must not leak the event toward the 6-event FIFO cap
    try {
      await clearAllBookings(request, headers);
    } finally {
      if (event) expect((await deleteEvent(request, headers, event.id)).ok(), `could not delete event ${event.id}`).toBeTruthy();
      event = undefined;
    }
  });

  test('TC-307: requesting more tickets than personally available returns 400 and books nothing', async ({ request }) => {
    const TOTAL_SEATS = 3;
    const ALREADY_BOOKED = 1;
    const REQUESTED = 3;
    const remaining = TOTAL_SEATS - ALREADY_BOOKED; // 2

    // -- Step 1: Create a 3-seat event and book 1 of its seats --
    event = await createEvent(request, headers, { title: `Seat Limit ${Date.now()}`, totalSeats: TOTAL_SEATS });
    await createBooking(request, headers, event.id, ALREADY_BOOKED);
    expect((await getEvent(request, headers, event.id)).availableSeats).toBe(remaining);

    // -- Step 2: Request 3 tickets when only 2 remain --
    const res = await requestBooking(request, headers, event.id, REQUESTED);

    // -- Assert: 400 with the exact InsufficientSeatsError message --
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({
      success: false,
      error: `Only ${remaining} seat(s) available, but ${REQUESTED} requested`,
    });

    // -- Assert: no side effects — seats unchanged, still exactly one booking --
    expect((await getEvent(request, headers, event.id)).availableSeats).toBe(remaining);
    const bookings = await listBookings(request, headers);
    expect(bookings).toHaveLength(1);
  });

  test('TC-307: booking exactly the remaining seats succeeds (boundary)', async ({ request }) => {
    const TOTAL_SEATS = 3;

    // -- Step 1: Create a 3-seat event --
    event = await createEvent(request, headers, { title: `Seat Boundary ${Date.now()}`, totalSeats: TOTAL_SEATS });

    // -- Step 2: Book all 3 seats (quantity === personalAvailable must NOT be rejected) --
    const booking = await createBooking(request, headers, event.id, TOTAL_SEATS);

    // -- Assert: booked, and the event is now personally sold out --
    expect(booking.quantity).toBe(TOTAL_SEATS);
    expect((await getEvent(request, headers, event.id)).availableSeats).toBe(0);
  });

  test('TC-412: a rejected over-request at the 9-booking cap must not prune an existing booking', async ({ request }) => {
    const TOTAL_SEATS = 12;
    const CAP = 9;
    const REQUESTED = 5; // > 12 − 9 = 3, and > 4 even after a prune frees one seat

    // -- Step 1: Create a 12-seat event and fill the account to the 9-booking cap on it --
    event = await createEvent(request, headers, { title: `Seat Cap ${Date.now()}`, totalSeats: TOTAL_SEATS });
    const created = [];
    for (let i = 0; i < CAP; i++) created.push(await createBooking(request, headers, event.id, 1));

    // KNOWN APP BUG (verified on the live API: 9 → 8 bookings after a 400): createBooking runs
    // the FIFO prune (bookingService.js:70-78) BEFORE the event lookup and seat check (:80-91),
    // so a request that is then rejected has already deleted the user's oldest booking.
    // Marked here, after setup, so a setup failure still reports as a real failure.
    // Remove test.fail() once the prune is moved after validation.
    test.fail(true, 'Rejected booking at the 9-booking cap still FIFO-prunes the oldest booking');

    // -- Step 2: Over-request --
    const res = await requestBooking(request, headers, event.id, REQUESTED);
    expect(res.status()).toBe(400);

    // -- Assert: the rejected request left all 9 bookings in place --
    const bookings = await listBookings(request, headers);
    expect(bookings.map((b) => b.id).sort()).toEqual(created.map((b) => b.id).sort());
  });
});

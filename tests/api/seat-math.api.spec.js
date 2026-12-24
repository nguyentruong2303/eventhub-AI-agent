import { test, expect } from '@playwright/test';
import { users } from '../data/testData.js';
import {
  authHeaders, bookableEvents, createEvent, createBooking, cancelBooking,
  getEvent, listBookings, clearAllBookings, cleanUpSandbox,
} from './helpers.js';

// ── API-layer coverage for per-user seat math (business rule #6) ────────────────
// eventService.withPersonalSeats: displayed availableSeats = event.availableSeats (raw DB
// field) − Σ(the *requesting* user's booking quantities for that event), for ALL events.
// createBooking / cancelBooking never write the raw field (except the FIFO same-event
// fallback, not exercised here — every test stays well below the 9-booking cap).
//
// TC-104: static event — the raw field is fixed and shared; each user sees only their own deduction
// TC-105: dynamic event — availableSeats = totalSeats − Σ my bookings
// TC-106: the same user can book the same dynamic event repeatedly; quantities sum
// TC-107: cancelling a dynamic-event booking leaves the raw field untouched
//
// These tests clear the shared account's bookings, so they rely on `workers: 1`.

const DYNAMIC_TOTAL_SEATS = 10;

test.describe('Seat math (API) — TC-104, TC-105, TC-106, TC-107', () => {
  let headers;
  let event;

  test.beforeEach(async ({ request }) => {
    headers = await authHeaders(request, users.primary);
    await clearAllBookings(request, headers);
  });

  test.afterEach(async ({ request }) => {
    await cleanUpSandbox(request, headers, [event]);
    event = undefined;
  });

  // TC-104 ───────────────────────────────────────────────────────────────────
  test('TC-104: static-event bookings reduce only the booking user\'s availableSeats; the shared DB value is unchanged', async ({ request }) => {
    const QUANTITY = 2;
    const otherUserHeaders = await authHeaders(request, users.secondary);

    // -- Step 1: Pick a static event and record what both users see --
    const [staticEvent] = await bookableEvents(request, headers, 1, QUANTITY, { staticOnly: true });
    const ownerBefore = (await getEvent(request, headers, staticEvent.id)).availableSeats;
    const otherBefore = (await getEvent(request, otherUserHeaders, staticEvent.id)).availableSeats;

    // -- Step 2: User A books N tickets --
    await createBooking(request, headers, staticEvent.id, QUANTITY);

    // -- Assert: User A sees −N; User B is unaffected (no shared global counter) --
    // Note: this reads a shared live event. If another real user hits the FIFO same-event
    // fallback (TC-103) on it between the readings, the stored count drops by 1 and BOTH
    // assertions fail by exactly 1 — that's outside interference, not a regression.
    expect((await getEvent(request, headers, staticEvent.id)).availableSeats).toBe(ownerBefore - QUANTITY);
    expect((await getEvent(request, otherUserHeaders, staticEvent.id)).availableSeats).toBe(otherBefore);
    // (booking is removed by cleanUpSandbox; no static seats are consumed)
  });

  // TC-105 ───────────────────────────────────────────────────────────────────
  test('TC-105: dynamic-event availableSeats = totalSeats − Σ the user\'s bookings', async ({ request }) => {
    const QUANTITY = 3;

    // -- Step 1: Create a 10-seat event --
    event = await createEvent(request, headers, { title: `Seat Math ${Date.now()}`, totalSeats: DYNAMIC_TOTAL_SEATS });
    expect(event.availableSeats).toBe(DYNAMIC_TOTAL_SEATS);

    // -- Step 2: Book 3 tickets and re-fetch --
    await createBooking(request, headers, event.id, QUANTITY);
    const refetched = await getEvent(request, headers, event.id);

    // -- Assert: 10 − 3 = 7, and totalSeats itself is untouched --
    expect(refetched.availableSeats).toBe(DYNAMIC_TOTAL_SEATS - QUANTITY);
    expect(refetched.totalSeats).toBe(DYNAMIC_TOTAL_SEATS);
  });

  // TC-106 ───────────────────────────────────────────────────────────────────
  test('TC-106: the same user can book the same dynamic event twice and the quantities sum', async ({ request }) => {
    const QUANTITY = 2;

    // -- Step 1: Create a 10-seat event --
    event = await createEvent(request, headers, { title: `Seat Repeat ${Date.now()}`, totalSeats: DYNAMIC_TOTAL_SEATS });

    // -- Step 2: Book 2 tickets, then 2 more, for the same event --
    const first = await createBooking(request, headers, event.id, QUANTITY);
    const second = await createBooking(request, headers, event.id, QUANTITY);

    // -- Assert: two distinct bookings exist --
    expect(second.id).not.toBe(first.id);
    expect(second.bookingRef).not.toBe(first.bookingRef);
    const ids = (await listBookings(request, headers)).map((b) => b.id);
    expect(ids).toEqual(expect.arrayContaining([first.id, second.id]));

    // -- Assert: availability reflects both bookings: 10 − 4 = 6 --
    expect((await getEvent(request, headers, event.id)).availableSeats).toBe(DYNAMIC_TOTAL_SEATS - 2 * QUANTITY);
  });

  // TC-107 ───────────────────────────────────────────────────────────────────
  test('TC-107: cancelling a dynamic-event booking restores availability without touching the raw seat field', async ({ request }) => {
    const QUANTITY = 3;

    // -- Step 1: Create a 10-seat event and book 3 tickets --
    event = await createEvent(request, headers, { title: `Seat Cancel ${Date.now()}`, totalSeats: DYNAMIC_TOTAL_SEATS });
    const booking = await createBooking(request, headers, event.id, QUANTITY);

    // 7 here proves the raw field was NOT decremented on booking (that would show 10 − 3 − 3 = 4)
    expect((await getEvent(request, headers, event.id)).availableSeats).toBe(DYNAMIC_TOTAL_SEATS - QUANTITY);

    // -- Step 2: Cancel the booking and re-fetch --
    const cancelRes = await cancelBooking(request, headers, booking.id);
    expect(cancelRes.ok()).toBeTruthy();

    // -- Assert: back to exactly totalSeats — the booking simply dropped out of the per-user sum.
    //    (Had cancel incremented the raw field, this would read 10 + 3 = 13.) --
    expect((await getEvent(request, headers, event.id)).availableSeats).toBe(DYNAMIC_TOTAL_SEATS);
  });
});

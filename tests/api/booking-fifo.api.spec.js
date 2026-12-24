import { test, expect } from '@playwright/test';
import { users } from '../data/testData.js';
import { authHeaders, createEvent, deleteEvent, createBooking, listBookings, getEvent, clearAllBookings } from './helpers.js';

// ── API-layer coverage for the 9-booking FIFO cap ───────────────────────────────
// TC-102: FIFO prunes the oldest booking for a DIFFERENT event than the new one
//         (bookingService.js:70-78, findOldestUserBookingExcludingEvent)
// TC-103: same-event fallback permanently burns a seat from the event's DB field
//         (bookingService.js:94-97, eventRepository.decrementSeats)
// TC-400: the 9th booking does not prune; the 10th does (MAX_USER_BOOKINGS = 9)
//
// NOTE ON ISOLATION: these tests clear-and-rebuild the shared test account's
// entire booking list to get an exact count, so they must not run concurrently
// with any other spec file hitting the same account (rahulshetty1@gmail.com).
// playwright.config.ts enforces this with `workers: 1` (spec files run one at a time).

// Each test runs on two of its own user-created events (created in beforeEach, deleted in
// afterEach), so the suite never burns seats from the live site's shared static events.
// 12 seats covers the most any test books on one event (10, all quantity 1).
const EVENT_SEATS = 12;

// All three tests clear-and-rebuild the shared account's entire booking list, so
// they must not run concurrently with each other — enforce that at the file level
// rather than relying on playwright.config.ts's global fullyParallel: false.
test.describe.configure({ mode: 'serial' });

test.describe('Booking FIFO Rules (API) — TC-102, TC-103, TC-400', () => {
  let headers;
  let eventA;
  let eventB;

  test.beforeEach(async ({ request }) => {
    headers = await authHeaders(request, users.primary);
    await clearAllBookings(request, headers);
    const stamp = Date.now();
    eventA = await createEvent(request, headers, { title: `FIFO A ${stamp}`, totalSeats: EVENT_SEATS });
    eventB = await createEvent(request, headers, { title: `FIFO B ${stamp}`, totalSeats: EVENT_SEATS });
  });

  test.afterEach(async ({ request }) => {
    // try/finally: a failed booking clear must not leak events toward the 6-event FIFO cap
    try {
      await clearAllBookings(request, headers);
    } finally {
      for (const event of [eventA, eventB].filter(Boolean)) {
        expect((await deleteEvent(request, headers, event.id)).ok(), `could not delete event ${event.id}`).toBeTruthy();
      }
      eventA = eventB = undefined;
    }
  });

  // TC-400 ───────────────────────────────────────────────────────────────────
  test('TC-400: the 9th booking does not prune; the 10th prunes the oldest', async ({ request }) => {
    const event = eventA;

    const created = [];
    for (let i = 0; i < 8; i++) created.push(await createBooking(request, headers, event.id));

    // -- 8 bookings so far: no pruning possible yet (below the cap) --
    let bookings = await listBookings(request, headers);
    expect(bookings).toHaveLength(8);

    // -- 9th booking: exactly at MAX_USER_BOOKINGS, still no pruning --
    const ninth = await createBooking(request, headers, event.id);
    created.push(ninth);
    bookings = await listBookings(request, headers);
    expect(bookings).toHaveLength(9);
    expect(bookings.map((b) => b.id).sort()).toEqual(created.map((b) => b.id).sort());

    // -- 10th booking: crosses the cap, the oldest (created[0]) is pruned --
    const tenth = await createBooking(request, headers, event.id);
    bookings = await listBookings(request, headers);
    expect(bookings).toHaveLength(9);
    const ids = bookings.map((b) => b.id);
    expect(ids).not.toContain(created[0].id);
    expect(ids).toContain(tenth.id);
  });

  // TC-102 ───────────────────────────────────────────────────────────────────
  test('TC-102: FIFO prunes the oldest booking for a different event, excluding the new booking\'s own event', async ({ request }) => {
    // Booking #1 (globally oldest) is for event B — the SAME event as the eventual 10th booking.
    const first = await createBooking(request, headers, eventB.id);
    // Bookings #2-#9 are for event A (a different event).
    const middle = [];
    for (let i = 0; i < 8; i++) middle.push(await createBooking(request, headers, eventA.id));

    // 10th booking: event B again. A naive "delete the globally oldest" would prune `first`.
    // The real rule excludes bookings that share the new booking's event, so it must prune
    // middle[0] (the oldest *different-event* booking) instead, leaving `first` untouched.
    const tenth = await createBooking(request, headers, eventB.id);

    const bookings = await listBookings(request, headers);
    expect(bookings).toHaveLength(9);
    const ids = bookings.map((b) => b.id);
    expect(ids).toContain(first.id);
    expect(ids).not.toContain(middle[0].id);
    expect(ids).toContain(tenth.id);
  });

  // TC-103 ───────────────────────────────────────────────────────────────────
  test('TC-103: same-event FIFO fallback permanently burns a seat from the event\'s availableSeats', async ({ request }) => {
    const event = eventA;
    const availableSeatsBefore = (await getEvent(request, headers, event.id)).availableSeats;

    // 9 bookings, all for the same event.
    const created = [];
    for (let i = 0; i < 9; i++) created.push(await createBooking(request, headers, event.id));

    // 10th booking for that SAME event — every existing booking shares its event, so the
    // "excluding" search finds nothing and falls back to the literal oldest (created[0]),
    // which is for the same event as the new booking → the same-event fallback burns a seat.
    const tenth = await createBooking(request, headers, event.id);

    const bookings = await listBookings(request, headers);
    expect(bookings).toHaveLength(9);
    const ids = bookings.map((b) => b.id);
    expect(ids).not.toContain(created[0].id);
    expect(ids).toContain(tenth.id);

    // My own 9 surviving bookings (qty 1 each) account for a 9-seat reduction in my
    // personally-computed availableSeats; the fallback burns exactly one more, permanently,
    // in the event's raw DB field (eventRepository.decrementSeats applies to any event, and
    // getEventById computes personal seats the same way for user-created events).
    const availableSeatsAfter = (await getEvent(request, headers, event.id)).availableSeats;
    expect(availableSeatsAfter).toBe(availableSeatsBefore - 9 - 1);
  });

});

import { test, expect } from '@playwright/test';
import { users } from '../data/testData.js';
import { API_BASE_URL } from '../config.js';
import { authHeaders, createEvent, createBooking, cancelBooking, cleanUpSandbox } from './helpers.js';

// ── API-layer coverage for booking ownership + auth boundaries ──────────────────
// TC-200: cross-user GET    /api/bookings/:id     → 403 (bookingService.getBookingById)
// TC-201: cross-user DELETE /api/bookings/:id     → 403, booking survives (bookingService.cancelBooking)
// TC-202: cross-user GET    /api/bookings/ref/:ref → 403 (bookingService.getBookingByRef)
// TC-203: unauthenticated GET /api/bookings       → 401 { success:false, error:"Unauthorized" }
//
// User A (owner) = users.primary, User B (attacker) = users.secondary.
// Each test creates its own event + one booking for User A (no shared static seats used);
// both are removed in afterEach.

test.describe('Booking ownership (API) — TC-200, TC-201, TC-202', () => {
  let ownerHeaders;
  let attackerHeaders;
  let event;
  let booking;

  test.beforeEach(async ({ request }) => {
    // -- Precondition: User A owns a booking; we act as User B --
    ownerHeaders = await authHeaders(request, users.primary);
    attackerHeaders = await authHeaders(request, users.secondary);
    event = await createEvent(request, ownerHeaders, { title: `Ownership ${Date.now()}`, totalSeats: 5 });
    booking = await createBooking(request, ownerHeaders, event.id);
  });

  test.afterEach(async ({ request }) => {
    // -- Clean up as the owner: bookings first, then the event (leak-proof) --
    await cleanUpSandbox(request, ownerHeaders, [event]);
    event = booking = undefined;
  });

  test('TC-200: another user cannot read a booking by id', async ({ request }) => {
    // -- Step 1: User B requests User A's booking by id --
    const res = await request.get(`${API_BASE_URL}/bookings/${booking.id}`, { headers: attackerHeaders });

    // -- Assert: 403, and none of the booking's data leaks --
    expect(res.status()).toBe(403);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.data).toBeUndefined();
  });

  test('TC-201: another user cannot cancel a booking — the booking survives', async ({ request }) => {
    // -- Step 1: User B tries to delete User A's booking --
    const res = await cancelBooking(request, attackerHeaders, booking.id);

    // -- Assert: the request is refused as a client error (a 5xx would be a crash, not a refusal) --
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
    expect((await res.json()).success).toBe(false);

    // -- Assert: the owner can still fetch the booking, unchanged --
    const ownerRes = await request.get(`${API_BASE_URL}/bookings/${booking.id}`, { headers: ownerHeaders });
    expect(ownerRes.status()).toBe(200);
    const { data: survivor } = await ownerRes.json();
    expect(survivor.bookingRef).toBe(booking.bookingRef);
  });

  test('TC-201: cross-user cancel returns 403 Forbidden', async ({ request }) => {
    // -- Step 1: User B tries to delete User A's booking --
    const res = await cancelBooking(request, attackerHeaders, booking.id);

    // KNOWN APP BUG: cancelBooking looks the booking up with findById(id, userId), which is
    // already scoped to the caller, so a non-owner gets 404 "not found" and the 403 ownership
    // branch (bookingService.js:129) is unreachable. Marked after the request so only the
    // status check is expected to fail. Remove test.fail() once fixed.
    test.fail(true, 'App returns 404 instead of 403 for cross-user DELETE /api/bookings/:id');

    // -- Assert: 403 Forbidden, per TC-201 / api-reference "Cross-user booking access" --
    expect(res.status()).toBe(403);
  });

  test('TC-202: another user cannot read a booking by reference', async ({ request }) => {
    // -- Step 1: User B looks up User A's booking by its ref --
    const res = await request.get(`${API_BASE_URL}/bookings/ref/${booking.bookingRef}`, { headers: attackerHeaders });

    // -- Assert: 403, and none of the booking's data leaks --
    expect(res.status()).toBe(403);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.data).toBeUndefined();
  });
});

test.describe('Auth boundary (API) — TC-203', () => {
  test('TC-203: listing bookings without a token returns 401 Unauthorized', async ({ request }) => {
    // -- Step 1: Call the endpoint with no Authorization header --
    const res = await request.get(`${API_BASE_URL}/bookings`);

    // -- Assert: 401 with the exact middleware error body --
    expect(res.status()).toBe(401);
    expect(await res.json()).toEqual({ success: false, error: 'Unauthorized' });
  });
});

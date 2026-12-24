import { test, expect } from '@playwright/test';
import { users } from '../data/testData.js';
import { authHeaders, bookableEvents, createBooking, cancelBooking } from './helpers.js';

// ── API-layer coverage for TC-100 and TC-101 ────────────────────────────────────
// Pure logic is covered at Unit (backend/src/services/bookingService.test.js);
// these tests confirm the same rules survive a real request → DB → response
// round trip against the live deployed backend.

const QUANTITY = 2;

test.describe('Booking Rules (API) — TC-100, TC-101', () => {
  test('TC-100 / TC-101: booking ref is prefixed from the event title and totalPrice = price × quantity', async ({ request }) => {
    // -- Step 1: Log in to get a bearer token --
    const headers = await authHeaders(request, users.primary);

    // -- Step 2: Find an event with enough available seats --
    const [event] = await bookableEvents(request, headers, 1, QUANTITY);

    // -- Step 3: Create a booking for that event --
    const booking = await createBooking(request, headers, event.id, QUANTITY);

    try {
      // -- Step 4 (TC-100): ref is prefixed with the event title's first character, uppercased --
      const expectedPrefix = event.title[0].toUpperCase();
      expect(booking.bookingRef).toMatch(new RegExp(`^${expectedPrefix}-[A-Z0-9]{6}$`));

      // -- Step 5 (TC-101): totalPrice = price × quantity --
      const expectedTotal = parseFloat(event.price) * QUANTITY;
      expect(parseFloat(booking.totalPrice)).toBeCloseTo(expectedTotal, 5);
    } finally {
      // -- Step 6: Clean up so the shared test account doesn't accumulate bookings --
      await cancelBooking(request, headers, booking.id);
    }
  });
});

import { test, expect } from '@playwright/test';
import { users, bookingCustomers } from '../data/testData.js';

// ── API-layer coverage for TC-100 and TC-101 ────────────────────────────────────
// Pure logic is covered at Unit (backend/src/services/bookingService.test.js);
// these tests confirm the same rules survive a real request → DB → response
// round trip against the live deployed backend.

const API_BASE_URL = 'https://api.eventhub.rahulshettyacademy.com/api';
const QUANTITY = 2;

test.describe('Booking Rules (API) — TC-100, TC-101', () => {
  test('TC-100 / TC-101: booking ref is prefixed from the event title and totalPrice = price × quantity', async ({ request }) => {
    // -- Step 1: Log in to get a bearer token --
    const loginRes = await request.post(`${API_BASE_URL}/auth/login`, {
      data: { email: users.primary.email, password: users.primary.password },
    });
    expect(loginRes.ok()).toBeTruthy();
    const { token } = await loginRes.json();
    const headers = { Authorization: `Bearer ${token}` };

    // -- Step 2: Find an event with enough available seats --
    const eventsRes = await request.get(`${API_BASE_URL}/events?limit=20`, { headers });
    expect(eventsRes.ok()).toBeTruthy();
    const { data: events } = await eventsRes.json();
    const event = events.find((e) => e.availableSeats >= QUANTITY);
    expect(event, 'expected at least one event with enough available seats').toBeTruthy();

    // -- Step 3: Create a booking for that event --
    const bookingRes = await request.post(`${API_BASE_URL}/bookings`, {
      headers,
      data: {
        eventId: event.id,
        customerName: bookingCustomers.valid.name,
        customerEmail: bookingCustomers.valid.email,
        customerPhone: bookingCustomers.valid.phone,
        quantity: QUANTITY,
      },
    });
    expect(bookingRes.status()).toBe(201);
    const { data: booking } = await bookingRes.json();

    try {
      // -- Step 4 (TC-100): ref is prefixed with the event title's first character, uppercased --
      const expectedPrefix = event.title[0].toUpperCase();
      expect(booking.bookingRef).toMatch(new RegExp(`^${expectedPrefix}-[A-Z0-9]{6}$`));

      // -- Step 5 (TC-101): totalPrice = price × quantity --
      const expectedTotal = parseFloat(event.price) * QUANTITY;
      expect(parseFloat(booking.totalPrice)).toBeCloseTo(expectedTotal, 5);
    } finally {
      // -- Step 6: Clean up so the shared test account doesn't accumulate bookings --
      await request.delete(`${API_BASE_URL}/bookings/${booking.id}`, { headers });
    }
  });
});

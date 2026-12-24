import { expect } from '@playwright/test';
import { bookingCustomers, eventTemplates } from '../data/testData.js';
import { API_BASE_URL } from '../config.js';

// Shared request helpers for the API-layer specs — the API counterpart of tests/pages/.
// Like page objects, these return data; the only expects are precondition guards.

/** Logs in and returns `{ Authorization: 'Bearer …' }` headers. */
export async function authHeaders(request, { email, password }) {
  const res = await request.post(`${API_BASE_URL}/auth/login`, { data: { email, password } });
  expect(res.ok(), `login failed for ${email}: ${res.status()} ${await res.text()}`).toBeTruthy();
  const { token } = await res.json();
  return { Authorization: `Bearer ${token}` };
}

/**
 * Returns the `count` events with the most available seats, each having at least `minSeats`.
 * Static-event seats are a shared, slowly-depleting DB field on the live site, so pick the
 * roomiest events rather than the first ones listed. Pass `{ staticOnly: true }` for seeded events only.
 */
export async function bookableEvents(request, headers, count = 1, minSeats = 1, { staticOnly = false } = {}) {
  const res = await request.get(`${API_BASE_URL}/events?limit=20`, { headers });
  expect(res.ok()).toBeTruthy();
  const { data: events } = await res.json();
  const candidates = events
    .filter((e) => e.availableSeats >= minSeats && (!staticOnly || e.isStatic))
    .sort((a, b) => b.availableSeats - a.availableSeats);
  expect(candidates.length, `expected at least ${count} event(s) with ${minSeats}+ available seats`).toBeGreaterThanOrEqual(count);
  return candidates.slice(0, count);
}

/** Creates a booking and returns the created booking (`data`). */
export async function createBooking(request, headers, eventId, quantity = 1) {
  const res = await requestBooking(request, headers, eventId, quantity);
  expect(res.status(), `create booking failed: ${await res.text()}`).toBe(201);
  const { data } = await res.json();
  return data;
}

export async function listBookings(request, headers) {
  const res = await request.get(`${API_BASE_URL}/bookings?limit=20`, { headers });
  expect(res.ok()).toBeTruthy();
  const { data } = await res.json();
  return data;
}

export async function getEvent(request, headers, eventId) {
  const res = await request.get(`${API_BASE_URL}/events/${eventId}`, { headers });
  expect(res.ok()).toBeTruthy();
  const { data } = await res.json();
  return data;
}

export async function cancelBooking(request, headers, bookingId) {
  return request.delete(`${API_BASE_URL}/bookings/${bookingId}`, { headers });
}

export async function clearAllBookings(request, headers) {
  const res = await request.delete(`${API_BASE_URL}/bookings`, { headers });
  expect(res.ok(), `clear all bookings failed: ${res.status()}`).toBeTruthy();
}

/** Creates a user-created event 30 days out and returns it (`data`). */
export async function createEvent(request, headers, { title, totalSeats, ...overrides }) {
  const eventDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const res = await request.post(`${API_BASE_URL}/events`, {
    headers,
    data: { ...eventTemplates.lowCapacity, title, totalSeats, eventDate, ...overrides },
  });
  expect(res.status(), `create event failed: ${await res.text()}`).toBe(201);
  const { data } = await res.json();
  return data;
}

export async function deleteEvent(request, headers, eventId) {
  return request.delete(`${API_BASE_URL}/events/${eventId}`, { headers });
}

/** Raw POST /bookings (no status assertion) — for negative tests that inspect the response. */
export async function requestBooking(request, headers, eventId, quantity) {
  return request.post(`${API_BASE_URL}/bookings`, {
    headers,
    data: {
      eventId,
      customerName: bookingCustomers.valid.name,
      customerEmail: bookingCustomers.valid.email,
      customerPhone: bookingCustomers.valid.phone,
      quantity,
    },
  });
}

/**
 * Leak-proof sandbox cleanup: clears the user's bookings, then deletes the given events even if
 * the clear fails, so leftovers never accumulate toward the 6-event FIFO cap.
 */
export async function cleanUpSandbox(request, headers, events = []) {
  try {
    await clearAllBookings(request, headers);
  } finally {
    for (const event of events.filter(Boolean)) {
      const res = await deleteEvent(request, headers, event.id);
      expect(res.ok(), `could not delete event ${event.id}: ${res.status()}`).toBeTruthy();
    }
  }
}

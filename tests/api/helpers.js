import { expect } from '@playwright/test';
import { bookingCustomers, eventTemplates } from '../data/testData.js';

// Shared request helpers for the API-layer specs — the API counterpart of tests/pages/.
// Like page objects, these return data; the only expects are precondition guards.

export const API_BASE_URL = 'https://api.eventhub.rahulshettyacademy.com/api';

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
 * roomiest events rather than the first ones listed.
 */
export async function bookableEvents(request, headers, count = 1, minSeats = 1) {
  const res = await request.get(`${API_BASE_URL}/events?limit=20`, { headers });
  expect(res.ok()).toBeTruthy();
  const { data: events } = await res.json();
  const candidates = events
    .filter((e) => e.availableSeats >= minSeats)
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

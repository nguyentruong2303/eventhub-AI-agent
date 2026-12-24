import { API_BASE_URL } from '../config.js';

// Network-mocking setup for Component-layer UI tests (best-practices §6: API mocking).
// The real deployed page renders in a real browser, but every backend call is answered
// here — no login, no DB, no shared-account state. Any API call NOT explicitly mocked is
// aborted and recorded, so "no real network" is enforced rather than assumed.

const TOKEN_KEY = 'eventhub_token'; // lib/hooks/useAuth.tsx

/**
 * Seeds a fake JWT and mocks GET /auth/me so AuthGuard treats the session as logged in.
 * Must run before the first navigation.
 * @returns {Promise<string[]>} live list of unmocked API URLs that were blocked
 */
export async function mockAuthenticatedSession(page, user = { userId: 1, email: 'mock.user@example.com' }) {
  const blocked = [];

  // Registered first = matched last: the catch-all for anything not mocked below.
  await page.route(`${API_BASE_URL}/**`, (route) => {
    blocked.push(`${route.request().method()} ${route.request().url()}`);
    return route.abort();
  });

  await page.route(`${API_BASE_URL}/auth/me`, (route) =>
    route.fulfill({ json: { success: true, user } }));

  await page.addInitScript(([key]) => window.localStorage.setItem(key, 'mock-jwt-token'), [TOKEN_KEY]);
  return blocked;
}

/** Mocks GET /bookings/:id for the given booking payload. */
export async function mockBookingDetail(page, booking) {
  await page.route(`${API_BASE_URL}/bookings/${booking.id}`, (route) =>
    route.fulfill({ json: { success: true, data: booking } }));
}

export const users = {
  primary: { email: 'rahulshetty1@gmail.com', password: 'Magiclife1!' },
  // Documented cross-user account (user-flows.md) — the "attacker" in ownership tests.
  secondary: { email: 'rahulshetty1@yahoo.com', password: 'Magiclife1!' },
};

export const bookingCustomers = {
  valid: { name: 'Test User', email: 'testuser@example.com', phone: '9876543210' },
};

// Base payload for a user-created event; specs override title/totalSeats per test.
export const eventTemplates = {
  lowCapacity: {
    description: 'Created by the Playwright API suite; deleted after the test.',
    category: 'Workshop',
    venue: 'QA Lab',
    city: 'Bangalore',
    price: 100,
  },
};

// Refund eligibility copy (business rule #8; RefundEligibility in bookings/[id]/page.tsx).
export const refundMessages = {
  checkLink: 'Check eligibility for refund?',
  eligible: 'Eligible for refund. Single-ticket bookings qualify for a full refund.',
  ineligible: (quantity) => `Not eligible for refund. Group bookings (${quantity} tickets) are non-refundable.`,
};
export const REFUND_CHECK_MS = 4000;

/** A complete booking-detail API payload (GET /bookings/:id → data) for mocked UI tests. */
export function mockBooking({ id = 900001, quantity = 1, status = 'confirmed', price = 100 } = {}) {
  return {
    id,
    bookingRef: `M-${String(id).slice(-6).padStart(6, '0')}`,
    status,
    quantity,
    totalPrice: String(price * quantity),
    customerName: bookingCustomers.valid.name,
    customerEmail: bookingCustomers.valid.email,
    customerPhone: bookingCustomers.valid.phone,
    createdAt: '2026-12-01T10:00:00.000Z',
    eventId: 1,
    userId: 1,
    event: {
      id: 1,
      title: 'Mocked Refund Event',
      category: 'Workshop',
      eventDate: '2027-01-15T18:00:00.000Z',
      venue: 'QA Lab',
      city: 'Bangalore',
      price: String(price),
    },
  };
}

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

// Mock the Prisma-backed modules so this stays a true unit test: no DB, no
// query engine. (Also sidesteps this machine's generated Prisma client missing
// a darwin-arm64 engine binary — see schema.prisma's generator.binaryTargets.)
jest.mock('../config/database', () => ({}));
jest.mock('../repositories/bookingRepository');
jest.mock('../repositories/eventRepository');

const { randomRef, calculateTotalPrice } = require('./bookingService');

describe('bookingService unit tests', () => {
  // TC-100: Booking reference prefix matches event title's first character
  test('TC-100: randomRef() prefixes the ref with the event title\'s first character, uppercased', () => {
    const ref = randomRef('Tech Summit');
    expect(ref).toMatch(/^T-[A-Z0-9]{6}$/);
  });

  test('TC-100: randomRef() falls back to "E" when no title is given', () => {
    expect(randomRef(undefined)).toMatch(/^E-[A-Z0-9]{6}$/);
  });

  // TC-101: Price calculation — totalPrice = price × quantity
  test('TC-101: calculateTotalPrice() computes price × quantity, parsing a Decimal-style string price', () => {
    // event.price arrives as a string here in production (Prisma Decimal serialized
    // over JSON), not a plain number — this input shape is what parseFloat() is for.
    expect(calculateTotalPrice('199.00', 3)).toBe(597);
  });
});

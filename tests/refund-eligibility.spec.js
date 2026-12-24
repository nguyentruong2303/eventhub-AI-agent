import { test, expect } from '@playwright/test';
import { BookingDetailPage } from './pages/BookingDetailPage.js';
import { mockAuthenticatedSession, mockBookingDetail } from './fixtures/mockApi.js';
import { installClock, freezeClockAfterLoad } from './fixtures/clock.js';
import { mockBooking, refundMessages, REFUND_CHECK_MS } from './data/testData.js';

// ── Component-layer coverage for refund eligibility (business rule #8) ──────────
// TC-006: quantity 1 → eligible              TC-403: quantity 2 (boundary) → ineligible
// TC-110: quantities 3–10 → ineligible       TC-111: result appears at exactly 4000 ms
// TC-504: state machine idle → checking → result, never two states at once
//
// The project has no component-test runner, so these run the REAL /bookings/:id page in a
// real browser with every API call mocked (tests/fixtures/mockApi.js) — no login, no backend,
// no shared-account data — and Playwright's fake clock drives RefundEligibility's 4-second
// setTimeout, so each test runs in about a second instead of waiting 4s in real time.

// After advancing the fake clock the UI must update almost instantly (measured: ~6 ms). A
// 1 s cap means a real-time 4 s timer can never satisfy a timing assertion by accident.
const AFTER_CLOCK_TICK = { timeout: 1000 };

test.describe('Refund eligibility (Component) — TC-006, TC-110, TC-403, TC-111, TC-504', () => {
  let detailPage;
  let blockedApiCalls;

  /** Renders the detail page for a mocked booking and freezes time once it is interactive. */
  async function openBooking(page, quantity) {
    const booking = mockBooking({ quantity });
    blockedApiCalls = await mockAuthenticatedSession(page);
    await mockBookingDetail(page, booking);

    await installClock(page);
    detailPage = new BookingDetailPage(page);
    await detailPage.open(booking.id);
    await expect(detailPage.checkRefundButton).toBeVisible();

    // From here the 4s timer only advances when a test calls page.clock.runFor().
    await freezeClockAfterLoad(page);
  }

  test.afterEach(() => {
    // Enforces the Component-layer "no real network" criterion.
    expect(blockedApiCalls, 'unexpected unmocked API calls').toEqual([]);
  });

  // TC-006 ───────────────────────────────────────────────────────────────────
  test('TC-006: a single-ticket booking is eligible for a refund', async ({ page }) => {
    // -- Step 1: Open a quantity-1 booking and start the check --
    await openBooking(page, 1);
    await detailPage.checkRefundEligibility();

    // -- Step 2: Let the 4-second check resolve --
    await page.clock.runFor(REFUND_CHECK_MS);

    // -- Assert: eligible copy --
    await expect(detailPage.refundResult).toHaveText(refundMessages.eligible);
  });

  // TC-403 ───────────────────────────────────────────────────────────────────
  test('TC-403: quantity 2 (lowest group size) is not eligible — the cutoff is strictly quantity === 1', async ({ page }) => {
    // -- Step 1: Open a quantity-2 booking and run the check --
    await openBooking(page, 2);
    await detailPage.checkRefundEligibility();
    await page.clock.runFor(REFUND_CHECK_MS);

    // -- Assert: ineligible copy naming 2 tickets --
    await expect(detailPage.refundResult).toHaveText(refundMessages.ineligible(2));
  });

  // TC-110 ───────────────────────────────────────────────────────────────────
  // Quantities 1 and 2 are covered by TC-006 / TC-403; this sweeps the rest of the 1–10 range.
  for (const quantity of [3, 4, 5, 6, 7, 8, 9, 10]) {
    test(`TC-110: quantity ${quantity} is not eligible for a refund`, async ({ page }) => {
      await openBooking(page, quantity);
      await detailPage.checkRefundEligibility();
      await page.clock.runFor(REFUND_CHECK_MS);

      await expect(detailPage.refundResult).toHaveText(refundMessages.ineligible(quantity));
    });
  }

  // TC-111 ───────────────────────────────────────────────────────────────────
  test('TC-111: the result appears at exactly 4000 ms — not a millisecond before', async ({ page }) => {
    // -- Step 1: Start the check; the spinner shows immediately (0 ms elapsed) --
    await openBooking(page, 1);
    await detailPage.checkRefundEligibility();
    await expect(detailPage.refundSpinner).toBeVisible();

    // -- Step 2: At 3999 ms the check is still running --
    await page.clock.runFor(REFUND_CHECK_MS - 1);
    await expect(detailPage.refundSpinner).toBeVisible();
    await expect(detailPage.refundResult).toBeHidden();

    // -- Step 3: At 4000 ms the result replaces the spinner --
    await page.clock.runFor(1);
    await expect(detailPage.refundResult).toBeVisible(AFTER_CLOCK_TICK);
    await expect(detailPage.refundSpinner).toBeHidden();
  });

  // TC-504 ───────────────────────────────────────────────────────────────────
  test('TC-504: idle → checking → result, with exactly one state visible at a time', async ({ page }) => {
    // -- State 1 (idle): only the "Check eligibility" link --
    await openBooking(page, 1);
    await expect(detailPage.checkRefundButton).toHaveText(refundMessages.checkLink);
    await expect(detailPage.refundSpinner).toBeHidden();
    await expect(detailPage.refundResult).toBeHidden();

    // -- State 2 (checking): link gone, only the spinner --
    await detailPage.checkRefundEligibility();
    await expect(detailPage.refundSpinner).toBeVisible();
    await expect(detailPage.checkRefundButton).toBeHidden();
    await expect(detailPage.refundResult).toBeHidden();

    // -- State 3 (result): spinner replaced entirely by the result; link does not return --
    await page.clock.runFor(REFUND_CHECK_MS);
    await expect(detailPage.refundResult).toBeVisible(AFTER_CLOCK_TICK);
    await expect(detailPage.refundSpinner).toBeHidden();
    await expect(detailPage.checkRefundButton).toBeHidden();
  });
});

import { test, expect } from '@playwright/test';
import { LoginPage } from './pages/LoginPage.js';
import { EventsPage } from './pages/EventsPage.js';
import { BookingsPage } from './pages/BookingsPage.js';
import { users, bookingCustomers } from './data/testData.js';

// ── Test Suite ─────────────────────────────────────────────────────────────────
// Scope: first 3 E2E "Critical Happy Path" rows from docs/test-strategy.md §2
// (TC-001/TC-002/TC-003, TC-004, TC-005 in docs/test-scenarios.md)

test.describe('Booking Flow — Critical Happy Paths', () => {
  let loginPage;
  let bookingsPage;
  let eventsPage;

  test.beforeEach(async ({ page }) => {
    // -- Login --
    loginPage = new LoginPage(page);
    await loginPage.open();
    await loginPage.login(users.primary.email, users.primary.password);
    await expect(loginPage.browseEventsLink.first()).toBeVisible();

    // -- Clear existing bookings so each test starts from a known state --
    bookingsPage = new BookingsPage(page);
    await bookingsPage.open();
    await bookingsPage.clearAllBookings();

    eventsPage = new EventsPage(page);
  });

  // TC-001 + TC-002 + TC-003 ───────────────────────────────────────────────────
  test('TC-001/002/003: books an event, shows a correctly formatted reference, and the booking appears in the list via "View My Bookings"', async ({ page }) => {
    // -- Step 1 (TC-001): Book the first available event; confirmation card appears with a ref --
    await eventsPage.open();
    const { eventTitle, eventDetailPage } = await eventsPage.bookFirstAvailableEvent();
    await expect(page).toHaveURL(/\/events\/\d+/);

    const bookingRef = await eventDetailPage.bookTicket(bookingCustomers.valid);

    // -- Step 2 (TC-002): Reference matches the event-title-prefix business rule and the X-XXXXXX format --
    const expectedPrefix = eventTitle[0].toUpperCase();
    expect(bookingRef).toMatch(new RegExp(`^${expectedPrefix}-[A-Z0-9]{6}$`));
    console.log(`Booking confirmed. Ref: "${bookingRef}" correctly prefixed from event "${eventTitle}"`);

    // -- Step 3 (TC-003): Click "View My Bookings" → navigates to /bookings → new booking is listed --
    const bookingsPageAfter = await eventDetailPage.viewMyBookings();
    await expect(page).toHaveURL(/\/bookings$/);

    const bookingCard = bookingsPageAfter.cardByRef(bookingRef);
    await expect(bookingCard).toBeVisible();
    await expect(bookingCard).toContainText(eventTitle);
  });

  // TC-004 ───────────────────────────────────────────────────────────────────
  test('TC-004: displays a booking card on the bookings list page', async ({ page }) => {
    // -- Step 1: Create one booking --
    await eventsPage.open();
    const { eventTitle, eventDetailPage } = await eventsPage.bookFirstAvailableEvent();
    const bookingRef = await eventDetailPage.bookTicket(bookingCustomers.valid);

    // -- Step 2: Navigate to /bookings --
    await bookingsPage.open();

    // -- Step 3: Assert booking card appears with correct data --
    const card = bookingsPage.cardByRef(bookingRef);
    await expect(card).toBeVisible();
    await expect(card).toContainText(eventTitle);
    await expect(card).toContainText('confirmed');
    await expect(card).toContainText(bookingRef);
  });

  // TC-005 ───────────────────────────────────────────────────────────────────
  test('TC-005: shows all sections on the booking detail page', async ({ page }) => {
    // -- Step 1: Create one booking --
    await eventsPage.open();
    const { eventTitle, eventDetailPage } = await eventsPage.bookFirstAvailableEvent();
    const bookingRef = await eventDetailPage.bookTicket(bookingCustomers.valid);

    // -- Step 2: Navigate to /bookings and open the booking's detail page --
    await bookingsPage.open();
    const bookingDetailPage = await bookingsPage.viewDetails(bookingRef);
    await expect(page).toHaveURL(/\/bookings\/\d+/);

    // -- Step 3: Verify breadcrumb/header shows the booking ref --
    await expect(bookingDetailPage.breadcrumbRef).toContainText(bookingRef);

    // -- Step 4: Verify event details section --
    await expect(bookingDetailPage.eventDetailsHeading).toBeVisible();
    await expect(bookingDetailPage.eventDetail(eventTitle)).toBeVisible();

    // -- Step 5: Verify customer details section --
    await expect(bookingDetailPage.customerDetailsHeading).toBeVisible();
    await expect(bookingDetailPage.customerDetail(bookingCustomers.valid.name)).toBeVisible();

    // -- Step 6: Verify payment summary section --
    await expect(bookingDetailPage.paymentSummaryHeading).toBeVisible();
    await expect(bookingDetailPage.totalPaidLabel).toBeVisible();

    // -- Step 7: Verify refund eligibility check entry point is present --
    await expect(bookingDetailPage.checkRefundButton).toBeVisible();
  });

  // TC-007 ───────────────────────────────────────────────────────────────────
  test('TC-007: cancels a booking from the detail page', async ({ page }) => {
    // Known live-app bug (diagnosed via network/console logging): DELETE /api/bookings/:id
    // succeeds (200), but the success toast never renders and router.push('/bookings')
    // never visibly takes effect — the page gets stuck on the now-404ing detail route
    // showing "Booking not found," even after waiting 10+ seconds. Reproduced identically
    // in both headless and headed mode. Local source (bookings/[id]/page.tsx:101-112) is
    // correct, so this is a live-deployment issue, not a test bug. Keep this failing (not
    // silenced) so it surfaces the moment the real fix ships. test.fail() is declared just
    // before the cancel (Step 3) so a broken login/booking/navigation setup still fails loudly.

    // -- Step 1: Create one booking --
    await eventsPage.open();
    const { eventDetailPage } = await eventsPage.bookFirstAvailableEvent();
    const bookingRef = await eventDetailPage.bookTicket(bookingCustomers.valid);

    // -- Step 2: Navigate to its detail page --
    await bookingsPage.open();
    const bookingDetailPage = await bookingsPage.viewDetails(bookingRef);

    // -- Step 3: Cancel it and confirm the dialog --
    test.fail(true, 'Cancel-booking success toast + redirect do not fire on the live site despite the DELETE succeeding — see comment above');
    const bookingsPageAfter = await bookingDetailPage.cancelBooking();

    // -- Step 4: Assert success toast, redirect to /bookings, and the booking is gone --
    await expect(bookingDetailPage.toastMessage('Booking cancelled successfully')).toBeVisible();
    await expect(page).toHaveURL(/\/bookings$/);
    await expect(bookingsPageAfter.noBookingsText).toBeVisible();
  });

  // TC-008 ───────────────────────────────────────────────────────────────────
  test('TC-008: clears all bookings and shows empty state', async ({ page }) => {
    // -- Step 1: Create one booking --
    await eventsPage.open();
    const { eventDetailPage } = await eventsPage.bookFirstAvailableEvent();
    await eventDetailPage.bookTicket(bookingCustomers.valid);

    // -- Step 2: Navigate to /bookings and verify the booking exists --
    await bookingsPage.open();
    await expect(bookingsPage.bookingCards.first()).toBeVisible();

    // -- Step 3: Clear all bookings and confirm the dialog --
    await bookingsPage.clearAllBookings();

    // -- Step 4: Assert empty state --
    await expect(bookingsPage.noBookingsText).toBeVisible();
  });

});

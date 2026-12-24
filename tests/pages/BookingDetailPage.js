import { BasePage } from './BasePage.js';
import { BookingsPage } from './BookingsPage.js';

export class BookingDetailPage extends BasePage {
  constructor(page) {
    super(page);
    // data-testid="booking-detail-ref" is added in source (bookings/[id]/page.tsx); the CSS
    // fallback keeps tests green until that change is deployed — drop it afterwards.
    this.breadcrumbRef = page.getByTestId('booking-detail-ref').or(page.locator('span.font-mono.font-bold').first());
    this.eventDetailsHeading = page.getByRole('heading', { name: 'Event Details' });
    this.customerDetailsHeading = page.getByRole('heading', { name: 'Customer Details' });
    this.paymentSummaryHeading = page.getByRole('heading', { name: 'Payment Summary' });
    // DetailSection renders <div><h2>{title}</h2><div>…fields…</div></div>, so a section is
    // its heading's parent. Scoping keeps a title that also appears in the breadcrumb/header
    // from satisfying the check.
    this.eventDetailsSection = this.eventDetailsHeading.locator('..');
    this.customerDetailsSection = this.customerDetailsHeading.locator('..');
    this.totalPaidLabel = page.getByText('Total Paid');
    this.checkRefundButton = page.getByTestId('check-refund-btn');
    this.refundSpinner = page.getByTestId('refund-spinner');
    this.refundResult = page.getByTestId('refund-result');
    this.cancelBookingButton = page.getByRole('button', { name: 'Cancel Booking' });
    this.confirmCancelButton = page.getByTestId('confirm-dialog-yes');
  }

  async open(bookingId) {
    await this.goto(`/bookings/${bookingId}`);
  }

  /** Starts the client-side refund check (RefundEligibility: idle → checking; result after 4s). */
  async checkRefundEligibility() {
    await this.checkRefundButton.click();
  }

  /** A field value inside the "Event Details" section (e.g. the booked event's title). */
  eventDetail(text) {
    return this.eventDetailsSection.getByText(text, { exact: true });
  }

  /** A field value inside the "Customer Details" section (e.g. the customer's name). */
  customerDetail(text) {
    return this.customerDetailsSection.getByText(text, { exact: true });
  }

  /**
   * Clicks "Cancel Booking", confirms the dialog, and returns a BookingsPage
   * immediately — it does not wait for the resulting toast or redirect to
   * /bookings to actually happen; the caller's assertions are what verify that.
   * @returns {Promise<BookingsPage>}
   */
  async cancelBooking() {
    await this.cancelBookingButton.click();
    await this.confirmCancelButton.click();
    return new BookingsPage(this.page);
  }
}

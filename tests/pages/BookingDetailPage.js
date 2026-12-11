import { BasePage } from './BasePage.js';
import { BookingsPage } from './BookingsPage.js';

export class BookingDetailPage extends BasePage {
  constructor(page) {
    super(page);
    this.breadcrumbRef = page.locator('span.font-mono.font-bold').first();
    this.eventDetailsHeading = page.getByText('Event Details');
    this.customerDetailsHeading = page.getByText('Customer Details');
    this.paymentSummaryHeading = page.getByText('Payment Summary');
    this.totalPaidLabel = page.getByText('Total Paid');
    this.checkRefundButton = page.getByTestId('check-refund-btn');
    this.cancelBookingButton = page.getByRole('button', { name: 'Cancel Booking' });
    this.confirmCancelButton = page.getByTestId('confirm-dialog-yes');
  }

  /** Locator for a specific piece of text within the page (e.g. the booked event's title). */
  textLocator(text) {
    return this.page.getByText(text).first();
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

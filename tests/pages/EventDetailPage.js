import { BasePage } from './BasePage.js';
import { BookingsPage } from './BookingsPage.js';

export class EventDetailPage extends BasePage {
  constructor(page) {
    super(page);
    this.fullNameInput = page.getByLabel('Full Name');
    this.emailInput = page.getByTestId('customer-email');
    this.phoneInput = page.getByPlaceholder('+91 98765 43210');
    this.confirmButton = page.locator('#confirm-booking');
    // data-testid="booking-ref" exists in source (events/[id]/page.tsx:40) but not yet on the
    // live deployment; the class fallback keeps tests green until it ships — drop it afterwards.
    this.bookingRef = page.getByTestId('booking-ref').or(page.locator('.booking-ref'));
    this.viewMyBookingsLink = page.getByRole('link', { name: 'View My Bookings' });
  }

  /**
   * Fills the booking form, confirms, and waits for the confirmation card.
   * @param {{ name: string, email: string, phone: string }} customer
   * @returns {Promise<string>} the booking reference shown on the confirmation card
   */
  async bookTicket(customer) {
    await this.fullNameInput.fill(customer.name);
    await this.emailInput.fill(customer.email);
    await this.phoneInput.fill(customer.phone);
    await this.confirmButton.click();
    await this.bookingRef.waitFor({ state: 'visible' });
    return (await this.bookingRef.textContent())?.trim() ?? '';
  }

  async viewMyBookings() {
    await this.viewMyBookingsLink.click();
    return new BookingsPage(this.page);
  }
}

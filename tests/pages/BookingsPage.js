import { BasePage } from './BasePage.js';
import { BookingDetailPage } from './BookingDetailPage.js';

export class BookingsPage extends BasePage {
  constructor(page) {
    super(page);
    this.bookingCards = page.getByTestId('booking-card');
    this.clearAllButton = page.getByRole('button', { name: /clear all bookings/i });
    this.noBookingsText = page.getByText('No bookings yet');
  }

  async open() {
    await this.goto('/bookings');
  }

  cardByRef(bookingRef) {
    return this.bookingCards.filter({ hasText: bookingRef });
  }

  /** Clears all bookings via the "Clear all bookings" dialog. Safe to call when already empty. */
  async clearAllBookings() {
    const alreadyEmpty = await this.noBookingsText.isVisible().catch(() => false);
    if (alreadyEmpty) return;

    this.page.once('dialog', (dialog) => dialog.accept());
    await this.clearAllButton.click();
    await this.noBookingsText.waitFor({ state: 'visible' });
  }

  async viewDetails(bookingRef) {
    await this.cardByRef(bookingRef).getByRole('link', { name: 'View Details' }).click();
    return new BookingDetailPage(this.page);
  }
}

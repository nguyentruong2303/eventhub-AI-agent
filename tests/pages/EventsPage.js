import { BasePage } from './BasePage.js';
import { EventDetailPage } from './EventDetailPage.js';

export class EventsPage extends BasePage {
  constructor(page) {
    super(page);
    this.eventCards = page.getByTestId('event-card');
    this.bookNowButton = page.getByTestId('book-now-btn');
  }

  async open() {
    await this.goto('/events');
  }

  /** First event card that still has a visible "Book Now" button (i.e. not sold out). */
  availableCard() {
    return this.eventCards.filter({ has: this.bookNowButton }).first();
  }

  /**
   * Opens the first available event's detail page.
   * @returns {Promise<{ eventTitle: string, eventDetailPage: EventDetailPage }>}
   */
  async bookFirstAvailableEvent() {
    const card = this.availableCard();
    await card.waitFor({ state: 'visible' });
    const eventTitle = (await card.locator('h3').textContent())?.trim() ?? '';

    await card.getByTestId('book-now-btn').click();

    return { eventTitle, eventDetailPage: new EventDetailPage(this.page) };
  }
}

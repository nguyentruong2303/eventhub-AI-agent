import { BasePage } from './BasePage.js';
import { EventDetailPage } from './EventDetailPage.js';

export class EventsPage extends BasePage {
  constructor(page) {
    super(page);
    this.eventCards = page.getByTestId('event-card');
    this.bookNowButton = page.getByTestId('book-now-btn');
    // Sold-out cards still render book-now-btn (text "Sold Out", aria-disabled), so match on the label.
    this.enabledBookNowButton = this.bookNowButton.getByText('Book Now', { exact: true });
  }

  async open() {
    await this.goto('/events');
  }

  /** First event card whose button reads "Book Now" (sold-out cards read "Sold Out"). */
  availableCard() {
    return this.eventCards.filter({ has: this.enabledBookNowButton }).first();
  }

  /** Title element inside an event card. data-testid="event-title" is added in source; h3 fallback until deployed. */
  cardTitle(card) {
    return card.getByTestId('event-title').or(card.locator('h3'));
  }

  /**
   * Opens the first available event's detail page.
   * @returns {Promise<{ eventTitle: string, eventDetailPage: EventDetailPage }>}
   */
  async bookFirstAvailableEvent() {
    const card = this.availableCard();
    await card.waitFor({ state: 'visible' });
    const eventTitle = (await this.cardTitle(card).textContent())?.trim() ?? '';

    await card.getByTestId('book-now-btn').click();

    return { eventTitle, eventDetailPage: new EventDetailPage(this.page) };
  }
}

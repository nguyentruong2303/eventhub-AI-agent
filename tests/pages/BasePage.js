export class BasePage {
  constructor(page) {
    this.page = page;
  }

  async goto(path) {
    await this.page.goto(path);
  }

  /** Locator for a toast notification containing the given message (toasts have no test hook, see Toast.tsx). */
  toastMessage(text) {
    return this.page.getByText(text);
  }
}

// Fake-clock helpers for UI tests that exercise timers (e.g. the 4s refund check).

/**
 * Installs Playwright's fake clock. Call BEFORE the first navigation so the page's
 * setTimeout/Date are faked from the start; time keeps flowing until frozen.
 */
export async function installClock(page) {
  await page.clock.install();
}

/**
 * Freezes the fake clock once the page is interactive, so timers advance only via
 * page.clock.runFor(ms). Pauses 1s ahead of the page's current time (pauseAt must not
 * go backwards); any timers in that window fire before the test's first action.
 */
export async function freezeClockAfterLoad(page) {
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 1000);
}

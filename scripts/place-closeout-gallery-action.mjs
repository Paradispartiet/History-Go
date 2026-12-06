// Playwright may resolve a gallery button just before the PlaceCard rerenders.
// Retry only the non-mutating scroll on a detached node. Never retry a click.
export async function scrollGalleryAction(locator, { timeout = 15000, now = Date.now } = {}) {
  const deadline = now() + timeout;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const remaining = deadline - now();
    if (remaining <= 0) throw new Error('Gallery scroll deadline exhausted');
    try {
      await locator.scrollIntoViewIfNeeded({ timeout: remaining });
      return;
    } catch (error) {
      if (attempt === 3 || now() >= deadline || !/Element is not attached to the DOM/i.test(String(error?.message || error))) throw error;
    }
  }
}

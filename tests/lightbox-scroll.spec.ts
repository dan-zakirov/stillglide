import { expect, test } from '@playwright/test';

for (const scroller of ['window', 'body', 'section']) {
  test(`keeps the ${scroller} scroll position while opening and closing a lightbox`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/scroll-test', route => route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <link rel="stylesheet" href="/src/lightbox.css">
        <style>
          html, body { height: 100%; }
          body { margin: 0; overflow: auto; }
          ${scroller === 'body' ? 'html { overflow: hidden; }' : ''}
          ${scroller === 'section' ? 'body { overflow: hidden; } section { height: 100%; overflow: auto; }' : ''}
          main { box-sizing: border-box; height: 3856px; padding-top: 1395px; }
        </style>
        <section><main><a data-air-lightbox="story" href="/photographs/still-water.webp">Slide 1</a></main></section>
        <script type="module">
          import { AirLightbox } from '/src/lightbox.ts';
          AirLightbox.bind('[data-air-lightbox]', { hash: false });
        </script>`,
    }));
    await page.goto('/scroll-test');
    await page.evaluate(name => {
      const target = name === 'window' ? window : document.querySelector(name)!;
      target.scrollTo(0, 1260);
    }, scroller);
    const trigger = page.locator('[data-air-lightbox]');
    const position = () => trigger.evaluate(link => ({
      window: scrollY, body: document.body.scrollTop, section: link.closest('section')!.scrollTop,
      top: link.getBoundingClientRect().top, height: document.documentElement.scrollHeight,
    }));
    const before = await position();
    expect(before).toMatchObject({ [scroller]: 1260 });
    const body = page.locator('body');
    for (let i = 0; i < 2; i++) {
      await trigger.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(body).toHaveCSS('overflow-y', scroller === 'body' ? 'auto' : 'hidden');
      expect(await position()).toEqual(before);
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
      await expect(page.locator('html')).not.toHaveAttribute('data-air-scroll-locked');
      await expect(body).toHaveCSS('overflow-y', scroller === 'section' ? 'hidden' : 'auto');
      expect(await position()).toEqual(before);
    }
  });
}

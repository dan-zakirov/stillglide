import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/lightbox-slugs', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html>
      <html lang="en"><title>Gallery links</title>
      <link rel="stylesheet" href="/src/lightbox.css">
      <a href="#notes">Notes</a><h1 id="notes">Field notes</h1>
      <a href="#cat" data-air-lightbox="aurora" data-air-slide-slug="aurora-cat">Cat</a>
      <a href="#dog" data-air-lightbox="aurora" data-air-slide-slug="aurora-dog">Dog</a>
      <a href="#bird" data-air-lightbox="aurora" data-air-slide-slug="series-1">Bird</a>
      <a href="#deer" data-air-lightbox="aurora">Deer</a>
      <a href="#cat" data-air-lightbox="plain">Plain</a>
      <a href="#dog" data-air-lightbox="disabled" data-air-slide-slug="disabled-dog">Disabled</a>
      <section id="cat" hidden><h2>Cat portrait</h2></section>
      <section id="dog" hidden><h2>Dog portrait</h2></section>
      <section id="bird" hidden><h2>Bird portrait</h2></section>
      <section id="deer" hidden><h2>Deer portrait</h2></section>
      <button id="programmatic">Open programmatically</button>
      <button id="unbind">Unbind</button>
      <script type="module">
        import { AirLightbox } from '/src/lightbox.ts';
        const options = { transition: 'none', slideTransition: 'none', labels: { mediaViewer: 'Photo archive' } };
        const unbind = AirLightbox.bind('[data-air-lightbox="aurora"]', { ...options, hash: 'series' });
        AirLightbox.bind('[data-air-lightbox="plain"]', options);
        AirLightbox.bind('[data-air-lightbox="disabled"]', { ...options, hash: false });
        document.querySelector('#unbind').addEventListener('click', unbind);
        document.querySelector('#programmatic').addEventListener('click', () => AirLightbox.show([
          { type: 'html', src: '<h2>Introduction</h2>' },
          { type: 'html', src: '<h2>Pine portrait</h2>', slug: 'pine' },
          { type: 'html', src: '<h2>Birch portrait</h2>', slug: 'birch' },
        ], options));
      </script>
      </html>`,
  }));
});

test('individual hashes open the selected item and coexist with numbered group URLs', async ({ page }) => {
  await page.goto('/lightbox-slugs#aurora-dog');
  const dialog = page.getByRole('dialog', { name: 'Photo archive' });
  const count = dialog.locator('.air-count');
  await expect(count).toHaveText('2 / 4');
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/#series-1$/);
  await expect(count).toHaveText('3 / 4');
  await page.reload();
  await expect(count).toHaveText('3 / 4');
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/#series-4$/);
  await page.reload();
  await expect(count).toHaveText('4 / 4');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/lightbox-slugs$/);
});

test('individual hashes preserve the previous anchor and restore the selected slide with Forward', async ({ page }) => {
  await page.goto('/lightbox-slugs#notes');
  const dialog = page.getByRole('dialog', { name: 'Photo archive' });
  await expect(dialog).toHaveCount(0);
  const cat = page.getByRole('link', { name: 'Cat', exact: true });
  await cat.click();
  await expect(page).toHaveURL(/#aurora-cat$/);
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/#aurora-dog$/);
  await page.goBack();
  await expect(page).toHaveURL(/#notes$/);
  await expect(dialog).toHaveCount(0);
  await expect(cat).toBeFocused();
  await page.goForward();
  await expect(dialog.locator('.air-count')).toHaveText('2 / 4');
  await page.evaluate(() => { location.hash = 'series-1'; });
  await expect(dialog.locator('.air-count')).toHaveText('3 / 4');
  await expect(dialog).toHaveCount(1);
});

test('programmatic slugs acquire a history entry when first needed', async ({ page }) => {
  await page.goto('/lightbox-slugs#notes');
  await page.getByRole('button', { name: 'Open programmatically' }).click();
  const dialog = page.getByRole('dialog', { name: 'Photo archive' });
  await expect(dialog.getByRole('heading', { name: 'Introduction' })).toBeVisible();
  await expect(page).toHaveURL(/#notes$/);
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/#pine$/);
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/#birch$/);
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/#notes$/);
});

test('unbinding and disabling hashes preserve ordinary anchors', async ({ page }) => {
  await page.goto('/lightbox-slugs#disabled-dog');
  const dialog = page.getByRole('dialog', { name: 'Photo archive' });
  await expect(dialog).toHaveCount(0);
  await page.getByRole('link', { name: 'Notes', exact: true }).click();
  await page.getByRole('link', { name: 'Disabled', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Dog portrait' })).toBeVisible();
  await expect(page).toHaveURL(/#notes$/);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.getByRole('link', { name: 'Plain', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Cat portrait' })).toBeVisible();
  await expect(page).toHaveURL(/#notes$/);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Unbind' }).click();
  await page.evaluate(() => { location.hash = 'aurora-dog'; });
  await expect(page).toHaveURL(/#aurora-dog$/);
  await expect(dialog).toHaveCount(0);
});

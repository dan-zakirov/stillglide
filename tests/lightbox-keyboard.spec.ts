import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { AirLightboxOptions } from '../src/lightbox';

async function prepareGallery(page: Page, options: AirLightboxOptions = {}) {
  await page.evaluate(async options => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const trigger = document.createElement('button');
    trigger.textContent = 'Open keyboard gallery';
    trigger.addEventListener('click', () => AirLightbox.show(
      ['still-water', 'first-light', 'low-cloud', 'last-light'].map(name => ({ src: `/photographs/${name}.webp` })),
      { startIndex: 1, transition: 'none', slideTransition: 'none', ...options },
    ));
    document.body.prepend(trigger);
  }, options);
  const launcher = page.getByRole('button', { name: 'Open keyboard gallery' });
  await launcher.focus();
  await page.keyboard.press('Enter');
  return launcher;
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('default navigation and dismissal keys work in an RTL viewer', async ({ page }) => {
  const launcher = await prepareGallery(page, { carousel: { direction: 'rtl' } });
  const dialog = page.getByRole('dialog');
  const count = dialog.locator('.air-count');
  await expect(dialog).toHaveAttribute('dir', 'rtl');
  for (const [key, index] of [
    ['PageUp', '3'], ['PageDown', '2'], ['ArrowDown', '3'], ['ArrowUp', '2'],
    ['ArrowRight', '3'], ['ArrowLeft', '2'],
  ]) {
    await page.keyboard.press(key);
    await expect(count).toHaveText(`${index} / 4`);
  }
  for (const key of ['Alt+ArrowRight', 'Control+ArrowRight', 'Shift+ArrowRight', 'Meta+ArrowRight']) {
    await page.keyboard.press(key);
    await expect(count).toHaveText('2 / 4');
  }
  for (const key of ['Delete', 'Backspace', 'Escape']) {
    await page.keyboard.press(key);
    await expect(launcher).toBeFocused();
    await expect(dialog).toHaveCount(0);
    if (key !== 'Escape') {
      await page.keyboard.press('Enter');
      await expect(count).toHaveText('2 / 4');
    }
  }
});

test('Page Up reaches the carousel during the opening transition', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const launcher = document.createElement('button');
    launcher.textContent = 'Open animated gallery';
    launcher.onclick = () => AirLightbox.show(
      ['still-water', 'first-light', 'low-cloud'].map(name => ({ src: `/photographs/${name}.webp` })),
      {
        startIndex: 1,
        on: {
          change: event => {
            const viewer = event.currentTarget as InstanceType<typeof AirLightbox>;
            document.body.dataset.navigationPhase = viewer.dialog.dataset.animating ?? 'open';
          },
        },
      },
    );
    document.body.prepend(launcher);
  });
  const launcher = page.getByRole('button', { name: 'Open animated gallery' });
  await launcher.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('PageUp');
  await expect(page.getByRole('dialog').locator('.air-count')).toHaveText('3 / 3');
  await expect(page.locator('body')).toHaveAttribute('data-navigation-phase', 'opening');
});

test('key overrides keep defaults and subscribers can cancel an individual command', async ({ page }) => {
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    AirLightbox.show(['still-water', 'first-light', 'low-cloud', 'last-light'].map(name => ({ src: `/photographs/${name}.webp` })), {
      transition: 'none', slideTransition: 'none',
      keyboard: { x: 'next', Escape: false, c: viewer => { void viewer.close(); } },
      on: {
        keydown: (event: Event) => {
          const key = (event as CustomEvent<KeyboardEvent>).detail;
          if (key.key === 'ArrowRight') event.preventDefault();
          if (key.key === 'PageUp') key.preventDefault();
        },
      },
    });
  });
  const dialog = page.getByRole('dialog');
  const count = dialog.locator('.air-count');
  await page.keyboard.press('x');
  await expect(count).toHaveText('2 / 4');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('PageUp');
  await expect(count).toHaveText('2 / 4');
  await page.keyboard.press('ArrowDown');
  await expect(count).toHaveText('3 / 4');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('c');
  await expect(dialog).toHaveCount(0);
});

test('keyboard false disables commands while preserving tab access and the close button', async ({ page }) => {
  const launcher = await prepareGallery(page, { keyboard: false });
  const dialog = page.getByRole('dialog');
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    AirLightbox.getInstance()!.addEventListener('keydown', () => { document.body.dataset.keyReceived = ''; });
  });
  for (const key of ['ArrowRight', 'Delete', 'Escape']) await page.keyboard.press(key);
  await expect(dialog.locator('.air-count')).toHaveText('2 / 4');
  await expect(page.locator('body')).not.toHaveAttribute('data-key-received');
  await page.keyboard.press('Tab');
  expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
  await dialog.getByRole('button', { name: 'Close viewer' }).click();
  await expect(launcher).toBeFocused();
});

test('autoFocus false leaves the opener focused until entering the viewer', async ({ page }) => {
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const launcher = document.createElement('button');
    launcher.textContent = 'Open form viewer';
    launcher.addEventListener('click', () => AirLightbox.show([
      { type: 'html', src: '<label>Observation <input value="Lake"></label>' },
      { type: 'html', src: '<p>Another slide</p>' },
    ], { autoFocus: false, transition: 'none', slideTransition: 'none' }));
    document.body.prepend(launcher);
  });
  const launcher = page.getByRole('button', { name: 'Open form viewer' });
  await launcher.focus();
  await page.keyboard.press('Enter');
  const viewer = page.getByRole('dialog');
  await expect(viewer).toBeVisible();
  await expect(launcher).toBeFocused();
  const field = viewer.getByRole('textbox');
  await field.focus();
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('ArrowRight');
  await expect(field).toHaveValue('Lak');
  await expect(viewer.locator('.air-count')).toHaveText('1 / 2');
  await launcher.focus();
  await expect(field).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(launcher).toBeFocused();
});

test('a nontrapping viewer can keep focus outside and suppress return focus', async ({ page }) => {
  const launcher = await prepareGallery(page, { trapFocus: false, returnFocus: false });
  const dialog = page.getByRole('dialog');
  const close = dialog.getByRole('button', { name: 'Close viewer' });
  await expect(dialog).toHaveAttribute('aria-modal', 'false');
  await expect(close).toBeFocused();
  await launcher.focus();
  await expect(launcher).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(dialog.locator('.air-count')).toHaveText('3 / 4');
  await close.focus();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(launcher).not.toBeFocused();
});

test('a nested viewer owns the keys and can return focus to a chosen control', async ({ page }) => {
  await page.evaluate(async () => {
    const entry = '/src/lightbox.ts';
    const { AirLightbox } = await import(entry);
    const launcher = document.createElement('button');
    launcher.textContent = 'Open outer viewer';
    launcher.onclick = () => {
      const outer = AirLightbox.show([
        { type: 'html', src: '<button type="button" class="open-nested">Open nested gallery</button><button type="button" class="review">Review the note</button>' },
        { type: 'html', src: '<p>Second field note</p>' },
      ], { transition: 'none', slideTransition: 'none', labels: { mediaViewer: 'Field notes' } });
      const review = outer.dialog.querySelector<HTMLButtonElement>('.review')!;
      outer.dialog.querySelector('.open-nested')!.addEventListener('click', () => AirLightbox.show(
        [{ src: '/photographs/still-water.webp' }, { src: '/photographs/first-light.webp' }],
        { trapFocus: false, returnFocus: review, transition: 'none', slideTransition: 'none', labels: { gallery: 'Nested gallery' } },
      ));
    };
    document.body.prepend(launcher);
  });
  const launcher = page.getByRole('button', { name: 'Open outer viewer' });
  await launcher.focus();
  await page.keyboard.press('Enter');
  const outer = page.locator('.air-lightbox[aria-label="Field notes"]');
  await outer.getByRole('button', { name: 'Open nested gallery' }).click();
  const inner = page.getByRole('dialog', { name: 'Nested gallery' });
  await page.keyboard.press('ArrowDown');
  await expect(inner.locator('.air-count')).toHaveText('2 / 2');
  await expect(outer.locator('.air-count').first()).toHaveText('1 / 2');
  await page.keyboard.press('Escape');
  await expect(inner).toHaveCount(0);
  await expect(outer.getByRole('button', { name: 'Review the note' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(launcher).toBeFocused();
});

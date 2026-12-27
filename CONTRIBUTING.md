# Contributing to Stillglide

Small reproductions are especially useful for touch, focus and browser-specific issues. Search [existing issues](https://github.com/dan-zakirov/stillglide/issues) first. If you find the same problem, add your device, browser version and a failing example there.

## Reproduce a problem

Start with a [live example](https://dan-zakirov.github.io/stillglide/v/0.1.5/demos/) or the [browser ZIP](https://github.com/dan-zakirov/stillglide/releases/latest). Include the markup, CSS and options needed to trigger the issue. For gestures, describe the direction, speed and timing. Say whether you used a physical device or emulation. Use public sample files and remove credentials and private URLs.

## Work locally

Use Node.js 22.12 or later and branch from `dev`.

```sh
npm ci
npx playwright install chromium
npm run dev
```

Library modules live in `src/`. The demo site and English and Russian documentation live in `site/` and `v/`. Keep translations in sync when changing visible text.

## Verify a change

Add a regression test for behavior changes. For a focused run, use `npx playwright test tests/lightbox.spec.ts` or the matching spec for your module. Run `npm test` before submitting. For site changes, also run `npm run build:pages` and `npm run check:pages`.

Open a pull request against `dev`. Explain what a user can do differently, link the issue if one exists and list the checks you ran. Include a small screenshot for visible changes.

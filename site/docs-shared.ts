export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!);
}

export function enableMenus(): void {
  const menus = Array.from(document.querySelectorAll<HTMLDetailsElement>('[data-site-menu]'));
  for (const menu of menus) {
    menu.addEventListener('toggle', () => {
      if (menu.open) for (const other of menus) if (other !== menu) other.open = false;
    });
    menu.addEventListener('click', event => {
      if ((event.target as Element).closest('a[href]')) menu.open = false;
    });
    menu.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !menu.open) return;
      menu.open = false;
      menu.querySelector('summary')?.focus();
    });
  }
}

export function enableAccordions(): void {
  if (!CSS.supports('selector(::details-content)')) return;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  for (const details of document.querySelectorAll<HTMLDetailsElement>('details.source')) {
    const summary = details.querySelector<HTMLElement>(':scope > summary');
    const body = details.querySelector<HTMLElement>(':scope > .source-body');
    if (!summary || !body) continue;

    let animation: Animation | undefined;
    let opening = false;
    let contentHeight = body.getBoundingClientRect().height;

    const sourceChanges = new MutationObserver(() => {
      const sourceLoaded = Boolean(body.querySelector('pre'));
      if (sourceLoaded) sourceChanges.disconnect();
      if (!details.open) return;
      const height = body.getBoundingClientRect().height;
      const addedHeight = height - contentHeight;
      contentHeight = height;
      if (!addedHeight || (!animation && !sourceLoaded)) return;

      // If loading outlasted the disclosure animation, start from the last visible height.
      animateFrom(details.getBoundingClientRect().height - (animation ? 0 : addedHeight));
    });

    const stop = () => {
      animation?.cancel();
      animation = undefined;
      details.removeAttribute('data-source-motion');
      body.inert = false;
    };

    const animateFrom = (from: number): void => {
      stop();
      const to = details.getBoundingClientRect().height;
      if (Math.abs(to - from) < 1 || reducedMotion.matches) return;

      opening = details.open;
      details.dataset.sourceMotion = opening ? 'opening' : 'closing';
      body.inert = !opening;
      const motion = details.animate({ height: [`${from}px`, `${to}px`] }, {
        duration: 280,
        easing: 'cubic-bezier(.42, 0, .2, 1)',
        fill: 'both',
      });
      animation = motion;
      motion.onfinish = () => { if (animation === motion) stop(); };

      if (opening) contentHeight = body.getBoundingClientRect().height;
    };

    summary.addEventListener('click', event => {
      if (event.defaultPrevented) return;
      if (details.open && body.contains(document.activeElement)) summary.focus({ preventScroll: true });
      if (reducedMotion.matches) return;

      event.preventDefault();
      const from = details.getBoundingClientRect().height;
      details.open = !details.open;
      animateFrom(from);
    });

    details.addEventListener('toggle', () => { if (animation && details.open !== opening) stop(); });
    reducedMotion.addEventListener('change', stop);
    if (details.hasAttribute('data-demo-source')) sourceChanges.observe(body, { childList: true });
  }
}

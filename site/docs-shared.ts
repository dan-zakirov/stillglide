export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!);
}

export function enableMenus(): void {
  const menus = Array.from(document.querySelectorAll<HTMLDetailsElement>('[data-site-menu]'));
  const popup = menus.find(menu => menu.classList.contains('mobile-nav'));
  if (popup) {
    document.addEventListener('pointerdown', event => {
      if (popup.open && event.target instanceof Node && !popup.contains(event.target)) popup.open = false;
    });
    popup.addEventListener('focusout', event => {
      if (event.relatedTarget instanceof Node && !popup.contains(event.relatedTarget)) popup.open = false;
    });
  }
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
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  for (const details of document.querySelectorAll<HTMLDetailsElement>('details.source, details[data-site-menu]')) {
    const summary = details.querySelector<HTMLElement>(':scope > summary');
    const body = details.querySelector<HTMLElement>(':scope > .source-body, :scope > nav');
    if (!summary || !body) continue;

    const popup = details.classList.contains('mobile-nav');
    let animation: Animation | undefined;
    let closing = false;
    let lastHeight = 0;

    function stop() {
      animation?.cancel();
      animation = undefined;
      details.removeAttribute('data-source-motion');
      body!.inert = false;
      closing = false;
    }

    const animate = (from: number, collapse: boolean) => {
      stop();
      details.open = true;
      closing = collapse;
      body.inert = collapse;
      details.dataset.sourceMotion = collapse ? 'closing' : 'opening';
      lastHeight = details.getBoundingClientRect().height;
      const to = collapse ? summary.getBoundingClientRect().height + details.offsetHeight - details.clientHeight : lastHeight;
      const element = popup ? body : details;
      const frames = popup
        ? { opacity: collapse ? [1, 0] : [0, 1], transform: collapse ? ['none', 'translateY(-5px)'] : ['translateY(-5px)', 'none'] }
        : { height: [from + 'px', to + 'px'] };
      const motion = element.animate(frames, { duration: popup ? 170 : 260, easing: 'cubic-bezier(.25,.65,.25,1)' });
      animation = motion;
      motion.onfinish = () => {
        if (animation !== motion) return;
        details.open = !closing;
        stop();
      };
    };

    const sourceChanges = new MutationObserver(() => {
      if (body.querySelector('pre')) sourceChanges.disconnect();
      if (!details.open || closing || !lastHeight || reducedMotion.matches) return;
      animate(animation ? details.getBoundingClientRect().height : lastHeight, false);
    });

    summary.addEventListener('click', event => {
      if (event.defaultPrevented || reducedMotion.matches) return;
      event.preventDefault();
      if (body.contains(document.activeElement)) summary.focus({ preventScroll: true });
      animate(details.getBoundingClientRect().height, details.open && !closing);
    });
    details.addEventListener('toggle', () => { if (!details.open) stop(); });
    reducedMotion.addEventListener('change', () => {
      if (closing) details.open = false;
      stop();
    });
    if (details.hasAttribute('data-demo-source')) sourceChanges.observe(body, { childList: true });
  }
}

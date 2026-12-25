export function lockDocumentScroll(): void {
  const root = document.documentElement;
  if (root.hasAttribute('data-air-scroll-locked')) return;
  const bounds = root.getBoundingClientRect();
  const rootStyle = getComputedStyle(root);
  const bodyStyle = getComputedStyle(document.body);
  // Changing the root overflow would turn a viewport-propagated body into a separate scroller.
  const lockBody = rootStyle.overflow === 'visible' && rootStyle.contain === 'none' && bodyStyle.contain === 'none'
    && bodyStyle.overflowY !== 'visible' && bodyStyle.overflowY !== 'clip';
  const gutters = [
    { edge: 'left', width: Math.max(0, bounds.left + scrollX), padding: bodyStyle.paddingLeft },
    { edge: 'right', width: Math.max(0, innerWidth - bounds.right - scrollX), padding: bodyStyle.paddingRight },
  ];
  const lock = lockBody ? ['body'] : [];
  for (const { edge, width, padding } of gutters) {
    root.style.setProperty(`--air-scrollbar-${edge}`, `${width}px`);
    if (width > 0) {
      document.body.style.setProperty(`--air-lock-padding-${edge}`, `${parseFloat(padding) + width}px`);
      lock.push(edge);
    }
  }
  root.setAttribute('data-air-scroll-locked', lock.join(' '));
}

export function unlockDocumentScroll(): void {
  const root = document.documentElement;
  if (!root.hasAttribute('data-air-scroll-locked') || document.querySelector('.air-lightbox[open], .air-image-lightbox[open]')) return;
  root.removeAttribute('data-air-scroll-locked');
  for (const edge of ['left', 'right']) {
    root.style.removeProperty(`--air-scrollbar-${edge}`);
    document.body.style.removeProperty(`--air-lock-padding-${edge}`);
  }
}

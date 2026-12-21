export function lockDocumentScroll(): void {
  const root = document.documentElement;
  if (root.hasAttribute('data-air-scroll-locked')) return;
  const bounds = root.getBoundingClientRect();
  const bodyStyle = getComputedStyle(document.body);
  const gutters = [
    { edge: 'left', width: Math.max(0, bounds.left + scrollX), padding: bodyStyle.paddingLeft },
    { edge: 'right', width: Math.max(0, innerWidth - bounds.right - scrollX), padding: bodyStyle.paddingRight },
  ];
  const compensated: string[] = [];
  for (const { edge, width, padding } of gutters) {
    root.style.setProperty(`--air-scrollbar-${edge}`, `${width}px`);
    if (width > 0) {
      document.body.style.setProperty(`--air-lock-padding-${edge}`, `${parseFloat(padding) + width}px`);
      compensated.push(edge);
    }
  }
  root.setAttribute('data-air-scroll-locked', compensated.join(' '));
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

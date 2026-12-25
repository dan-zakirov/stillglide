const imagePaths = {
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  zoomIn: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5m-13-10h6m-3-3v6"/>',
  zoomOut: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5m-13-10h6"/>',
};

const paths = {
  ...imagePaths,
  next: '<path d="m10 5 7 7-7 7"/>',
  previous: '<path d="m14 5-7 7 7 7"/>',
  thumbnails: '<rect x="3" y="7" width="5" height="10" rx="1"/><rect x="10" y="5" width="5" height="14" rx="1"/><rect x="17" y="7" width="4" height="10" rx="1"/>',
  expand: '<path d="M13 5h6v6m0-6-5 5M11 19H5v-6m0 6 5-5"/>',
  external: '<path d="M14 4h6v6m0-6L10 14m0-9H5v14h14v-5"/>',
  play: '<path d="m9 5 10 7-10 7z"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  download: '<path d="M12 4v11m-4-4 4 4 4-4M5 16v3h14v-3"/>',
  rotateLeft: '<path d="M7 4v5h5M7 9a7 7 0 1 1-1 6"/>',
  rotateRight: '<path d="M17 4v5h-5m5 0a7 7 0 1 0 1 6"/>',
  flipX: '<path d="M12 4v16M7 8v8H3l4-8zm10 0v8h4l-4-8Z"/>',
  flipY: '<path d="M4 12h16M8 7h8V3L8 7zm0 10h8v4l-8-4Z"/>',
  reset: '<path d="M5 10a7 7 0 1 1 1 7M5 5v5h5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  left: '<path d="M19 12H5m7-7-7 7 7 7"/>',
  right: '<path d="M5 12h14m-7-7 7 7-7 7"/>',
  up: '<path d="M12 19V5m-7 7 7-7 7 7"/>',
  down: '<path d="M12 5v14m-7-7 7 7 7-7"/>',
  fit: '<rect x="5" y="7" width="14" height="10" rx="2"/><path d="M3 9V5h4m10 0h4v4M3 15v4h4m10 0h4v-4"/>',
  cover: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 16l8-8m-8 3V8h3m5 5v3h-3"/>',
  actual: '<path d="M5 9V5h4m6 0h4v4M5 15v4h4m6 0h4v-4"/><rect x="9" y="9" width="6" height="6" rx="1"/>',
  width: '<path d="M4 5v14m16-14v14M7 12h10m-7-3-3 3 3 3m4-6 3 3-3 3"/>',
  height: '<path d="M5 4h14M5 20h14M12 7v10M9 10l3-3 3 3m-6 4 3 3 3-3"/>',
  fullscreen: '<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
};

function svg(path: string): string {
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

export const icon = (name: keyof typeof paths) => svg(paths[name]);
export const pdfIcon = `<svg width="56" height="60" viewBox="0 0 56 60" aria-hidden="true">
  <path fill="#ffe4e2" d="M16 1h21l15 15v36a7 7 0 0 1-7 7H16a7 7 0 0 1-7-7V8a7 7 0 0 1 7-7Z"/>
  <path fill="#f79b98" d="M37 1v10a5 5 0 0 0 5 5h10Z"/>
  <rect x="1" y="27" width="43" height="24" rx="5" fill="#cf3035"/>
  <text x="22.5" y="44" text-anchor="middle" fill="white" font-size="13" font-weight="750">PDF</text>
</svg>`;
export const imageIcon = (name: keyof typeof imagePaths) => svg(imagePaths[name]);

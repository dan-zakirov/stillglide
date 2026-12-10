import {
  AppWindow, ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, Copy,
  Download, GalleryHorizontalEnd, Maximize, RotateCcw, Scan, ZoomIn, ZoomOut, createElement,
} from 'lucide';

const icons = {
  mark: Scan,
  'arrow-left': ArrowLeft,
  'arrow-right': ArrowRight,
  'arrow-up-right': ArrowUpRight,
  chevron: ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  copy: Copy,
  check: Check,
  download: Download,
  lightbox: AppWindow,
  carousel: GalleryHorizontalEnd,
  panzoom: ZoomIn,
  'zoom-out': ZoomOut,
  reset: RotateCcw,
  expand: Maximize,
};

type SiteIcon = keyof typeof icons;

export function siteIcon(name: SiteIcon, size = 18): string {
  return createElement(icons[name], {
    class: `site-icon site-icon-${name}`,
    width: size, height: size, 'stroke-width': 1.7,
    'aria-hidden': 'true', focusable: 'false',
  }).outerHTML;
}

export function addSiteIcons(root: ParentNode): void {
  for (const element of root.querySelectorAll<HTMLElement>('[data-site-icon]')) {
    const name = element.dataset.siteIcon as SiteIcon;
    if (Object.hasOwn(icons, name)) element.innerHTML = siteIcon(name, Number(element.dataset.iconSize) || 18);
  }
}

export function copyLabel(copied = false): string {
  return copied ? `${siteIcon('check', 16)} Copied` : `${siteIcon('copy', 16)} Copy`;
}

export function siteCheckbox(name: string, label: string, checked = false): string {
  return `<label class="site-checkbox"><span class="site-checkbox-control">
    <input type="checkbox" name="${name}"${checked ? ' checked' : ''}>${siteIcon('check', 15)}
  </span> ${label}</label>`;
}

export function styleSelects(root: ParentNode): void {
  for (const select of root.querySelectorAll('select')) {
    if (select.parentElement?.classList.contains('site-select')) continue;
    const wrapper = document.createElement('span');
    wrapper.className = 'site-select';
    const optionLabels = document.createElement('span');
    optionLabels.className = 'site-select-labels';
    optionLabels.setAttribute('aria-hidden', 'true');
    optionLabels.textContent = Array.from(select.options, option => option.label).join('\n');
    select.before(wrapper);
    wrapper.append(optionLabels, select);
    wrapper.insertAdjacentHTML('beforeend', siteIcon('chevron', 16));
  }
}

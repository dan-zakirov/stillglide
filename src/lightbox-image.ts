import type { AirPanzoom } from './panzoom.js';
import { imageIcon } from './icons.js';
import { lockDocumentScroll, unlockDocumentScroll } from './lightbox-scroll.js';

export interface AirImageLightboxOptions {
  backdrop?: 'dark' | 'blur' | 'white';
  closeButtonStyle?: 'plain' | 'circle';
  panzoom?: typeof AirPanzoom;
  zoomButtons?: boolean;
  labels?: Partial<Record<'viewer' | 'close' | 'zoomIn' | 'zoomOut' | 'error', string>>;
}

export interface AirImageSource {
  src: string;
  alt: string;
  caption?: string;
}

export class AirImageLightbox {
  static bind(root: Document | HTMLElement = document, options: AirImageLightboxOptions = {}): () => void {
    let viewer: ReturnType<typeof AirImageLightbox.show> | undefined;
    function open(event: Event) {
      if (!(event instanceof MouseEvent)) return;
      if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('a[data-air-image][href]');
      if (!link || !root.contains(link) || link.hasAttribute('download') || link.target === '_blank') return;
      event.preventDefault();
      viewer?.destroy();
      viewer = AirImageLightbox.show({
        src: link.href, alt: link.querySelector('img')?.alt ?? '', caption: link.dataset.airCaption,
      }, options);
    }
    root.addEventListener('click', open);
    return () => {
      root.removeEventListener('click', open);
      viewer?.destroy();
    };
  }

  static show(item: AirImageSource, options: AirImageLightboxOptions = {}) {
    const labels = {
      viewer: 'Image viewer', close: 'Close viewer', error: 'This image could not be loaded.',
      zoomIn: 'Zoom in', zoomOut: 'Zoom out', ...options.labels,
    };
    const dialog = document.createElement('dialog');
    dialog.className = 'air-image-lightbox';
    dialog.dataset.backdrop = options.backdrop ?? 'dark';
    dialog.setAttribute('aria-label', labels.viewer);
    const tools = document.createElement('div');
    tools.className = 'air-image-tools';
    const stage = document.createElement('div');
    stage.className = 'air-image-stage';
    const image = new Image();
    image.alt = item.alt;
    image.draggable = false;
    stage.append(image);
    dialog.append(tools, stage);
    if (item.caption) {
      const caption = document.createElement('p');
      caption.textContent = item.caption;
      dialog.append(caption);
    }

    // Keep controls above the visible corner, even when the photo is smaller than the stage.
    const align = (spaceX: number, spaceY: number) => {
      tools.style.insetInlineEnd = Math.max(0, spaceX / 2) + 'px';
      tools.style.top = Math.max(0, spaceY / 2) + 'px';
    };
    const layout = new ResizeObserver(() => {
      const content = stage.firstElementChild as HTMLElement;
      align(stage.clientWidth - content.offsetWidth, stage.clientHeight - content.offsetHeight);
      if (item.caption) dialog.style.setProperty('--air-image-gap', tools.style.top);
    });
    let zoom: AirPanzoom | undefined;
    let closing = false;
    const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const destroy = () => {
      if (!dialog.isConnected) return;
      layout.disconnect();
      zoom?.destroy();
      image.onload = image.onerror = null;
      image.removeAttribute('src');
      dialog.close();
      dialog.remove();
      unlockDocumentScroll();
    };
    const close = () => {
      if (closing || !dialog.open) return;
      closing = true;
      if (!motion) return destroy();
      const fade = dialog.animate({ opacity: [getComputedStyle(dialog).opacity, '0'] },
        { duration: 150, easing: 'ease-out', fill: 'forwards' });
      void fade.finished.then(destroy, destroy);
    };
    function button(name: 'close' | 'zoomIn' | 'zoomOut', run: () => void) {
      const control = document.createElement('button');
      control.type = 'button';
      control.setAttribute('aria-label', labels[name]);
      control.innerHTML = imageIcon(name);
      control.addEventListener('click', run);
      tools.append(control);
      return control;
    }
    const Panzoom = options.panzoom;
    const showZoomButtons = Panzoom && options.zoomButtons !== false;
    const dismiss = button('close', close);
    dismiss.dataset.closeStyle = options.closeButtonStyle ?? (showZoomButtons ? 'circle' : 'plain');
    dismiss.autofocus = true;
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    dialog.addEventListener('close', destroy, { once: true });
    let outside = false;
    dialog.addEventListener('pointerdown', event => {
      outside = event.target === dialog || event.target === stage;
    });
    dialog.addEventListener('click', event => {
      if (outside && (event.target === dialog || event.target === stage)) close();
    });
    image.onerror = () => {
      if (!dialog.open) return;
      const message = document.createElement('span');
      message.setAttribute('role', 'alert');
      message.textContent = labels.error;
      stage.replaceChildren(message);
      layout.observe(stage);
    };
    if (!Panzoom) {
      image.onload = () => layout.observe(stage);
    } else {
      image.onload = () => {
        if (!dialog.open || closing) return;
        const out = showZoomButtons && button('zoomOut', () => zoom?.zoomOut());
        const plus = showZoomButtons && button('zoomIn', () => zoom?.zoomIn());
        if (out && plus) tools.prepend(out, plus);
        const update = (view: AirPanzoom) => {
          if (out && plus) {
            out.disabled = !view.canZoomOut();
            plus.disabled = !view.canZoomIn();
          }
          const { viewport, content } = view.getMetrics();
          align(viewport.width - content.width * view.scale, viewport.height - content.height * view.scale);
        };
        zoom = new Panzoom(stage, {
          click: false,
          on: {
            ready: update, afterTransform: update, refresh: update,
            click(view, event) {
              if (!outside) view.zoomTo(view.canZoomOut() ? 'fit' : Math.max(2, view.fullScale), { event });
            },
          },
        });
      };
      dialog.addEventListener('keydown', event => {
        if (!zoom || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.key === '+' || event.key === '=') zoom.zoomIn();
        else if (event.key === '-') zoom.zoomOut();
        else if (event.key === '0') zoom.reset();
        else return;
        event.preventDefault();
      });
    }
    lockDocumentScroll();
    document.body.append(dialog);
    dialog.showModal();
    image.src = item.src;
    if (motion) dialog.animate({ opacity: [0, 1] }, { duration: 180, easing: 'ease-out' });
    return { close, destroy };
  }
}

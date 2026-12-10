import type { AirPanzoom, AirPanzoomAction, AirPanzoomPlugin } from './panzoom.js';
import { icon as toolbarIcon } from './icons.js';

export interface AirPanzoomToolbarItem {
  label: string;
  icon?: string | (() => Node);
  action: AirPanzoomAction | ((instance: AirPanzoom, event: MouseEvent) => void);
}

export interface AirPanzoomToolbarOptions {
  display?: (AirPanzoomAction | 'toggle1to1' | AirPanzoomToolbarItem)[];
  parent?: HTMLElement;
  label?: string;
}

const controls: Record<AirPanzoomAction, [label: string, icon: Parameters<typeof toolbarIcon>[0]]> = {
  zoomIn: ['Zoom in', 'plus'],
  zoomOut: ['Zoom out', 'minus'],
  toggleZoom: ['Actual size / fit', 'actual'],
  toggleCover: ['Toggle cover', 'cover'],
  toggleMax: ['Toggle maximum zoom', 'expand'],
  iterateZoom: ['Next zoom level', 'zoomIn'],
  zoomToFit: ['Fit view', 'fit'],
  zoomToFull: ['Actual size', 'actual'],
  zoomToCover: ['Cover view', 'cover'],
  zoomToMax: ['Maximum zoom', 'expand'],
  panLeft: ['Move left', 'left'],
  panRight: ['Move right', 'right'],
  panUp: ['Move up', 'up'],
  panDown: ['Move down', 'down'],
  rotateCCW: ['Rotate left', 'rotateLeft'],
  rotateCW: ['Rotate right', 'rotateRight'],
  flipX: ['Mirror horizontally', 'flipX'],
  flipY: ['Mirror vertically', 'flipY'],
  fitX: ['Fit width', 'width'],
  fitY: ['Fit height', 'height'],
  reset: ['Reset view', 'reset'],
  toggleFS: ['Full screen', 'fullscreen'],
};

export function AirPanzoomToolbar(options: AirPanzoomToolbarOptions = {}): AirPanzoomPlugin {
  return instance => {
    const document = instance.viewport.ownerDocument;
    const toolbar = document.createElement('div');
    const listeners = new AbortController();
    const buttons = new Map<HTMLButtonElement, AirPanzoomAction>();
    toolbar.className = 'air-panzoom__toolbar';
    toolbar.setAttribute('role', 'group');
    toolbar.setAttribute('aria-label', options.label ?? 'Image controls');
    for (const entry of options.display ?? ['zoomIn', 'zoomOut', 'toggleZoom', 'rotateCCW', 'rotateCW', 'reset', 'toggleFS']) {
      const action = entry === 'toggle1to1' ? 'toggleZoom' : entry;
      const item = typeof action === 'string' ? {
        label: instance.options.l10n?.[action] ?? controls[action][0], icon: controls[action][1], action,
      } : action;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'air-panzoom__button';
      button.title = item.label;
      button.setAttribute('aria-label', item.label);
      button.setAttribute('data-air-panzoom-control', '');
      const icon = item.icon;
      if (typeof action === 'string') button.innerHTML = toolbarIcon(controls[action][1]);
      else if (typeof icon === 'function') button.append(icon());
      else button.textContent = icon ?? item.label;
      const handler = item.action;
      if (typeof handler === 'string') {
        buttons.set(button, handler);
        button.dataset.airPanzoomToolbarAction = handler;
      }
      button.addEventListener('click', event => {
        if (typeof handler === 'string') instance.perform(handler);
        else handler(instance, event);
      }, { signal: listeners.signal });
      toolbar.append(button);
    }

    const update = () => {
      for (const [button, action] of buttons) {
        button.disabled = !instance.actionAvailable(action);
        if (action === 'toggleFS') button.setAttribute('aria-pressed', String(instance.isFullscreen));
      }
    };
    const events = ['afterTransform', 'refresh', 'enterFS', 'exitFS', 'startAnimation'] as const;
    for (const event of events) instance.on(event, update);
    (options.parent ?? instance.viewport).append(toolbar);
    update();
    return () => {
      for (const event of events) instance.off(event, update);
      listeners.abort();
      toolbar.remove();
    };
  };
}

function pinCoordinate(value: string | undefined, fitted: number, original: number): number {
  const amount = Number.parseFloat(value ?? '');
  if (!Number.isFinite(amount)) return fitted / 2;
  return value?.endsWith('%') ? amount * fitted / 100 : fitted * amount / (original || fitted || 1);
}

export function AirPanzoomPins(): AirPanzoomPlugin {
  return instance => {
    const pins = new Map<HTMLElement, { left: string; top: string }>();
    instance.ownClass(instance.viewport, 'air-panzoom--pin-host');
    const update = () => {
      const { content, original } = instance.getMetrics();
      for (const pin of instance.viewport.querySelectorAll<HTMLElement>('[data-air-panzoom-pin]')) {
        if (instance.content.contains(pin)) continue;
        if (!pins.has(pin)) pins.set(pin, { left: pin.style.left, top: pin.style.top });
        const point = instance.contentToViewport({
          x: pinCoordinate(pin.dataset.x, content.width, original.width),
          y: pinCoordinate(pin.dataset.y, content.height, original.height),
        });
        pin.style.left = `${point.x}px`;
        pin.style.top = `${point.y}px`;
      }
    };
    instance.on('afterTransform', update).on('refresh', update);
    update();
    return () => {
      instance.off('afterTransform', update).off('refresh', update);
      for (const [pin, style] of pins) {
        pin.style.left = style.left;
        pin.style.top = style.top;
      }
    };
  };
}

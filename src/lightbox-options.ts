import type { AirLightbox } from './lightbox.js';
import type { AirPanzoomClick } from './panzoom.js';

export type AirLightboxClickCommand = AirPanzoomClick | false | 'zoom' | 'close' | 'next' | 'prev' | 'previous';
export type AirLightboxAction = AirLightboxClickCommand
  | ((viewer: AirLightbox, event: PointerEvent) => AirLightboxClickCommand | void)
  | ((viewer: AirLightbox, event: PointerEvent) => void);

export type AirLightboxKeyAction = false | 'close' | 'next' | 'previous' | 'first' | 'last'
  | 'zoomIn' | 'zoomOut' | 'reset' | 'thumbnails' | 'slideshow'
  | ((viewer: AirLightbox, event: KeyboardEvent) => void);

export type AirLightboxKeyboard = Record<string, AirLightboxKeyAction>;

export const airLightboxKeys: AirLightboxKeyboard = {
  Escape: 'close', Delete: 'close', Backspace: 'close',
  ArrowUp: 'previous', ArrowDown: 'next', ArrowLeft: 'previous', ArrowRight: 'next',
  PageUp: 'next', PageDown: 'previous',
  Home: 'first', End: 'last',
  '+': 'zoomIn', '=': 'zoomIn', '-': 'zoomOut', '0': 'reset',
  t: 'thumbnails', T: 'thumbnails', s: 'slideshow', S: 'slideshow',
};

export type AirToolbarItem = 'count' | 'previous' | 'next' | 'zoom' | 'thumbnails' | 'slideshow' | 'close'
  | 'fullscreen' | 'download' | 'rotateLeft' | 'rotateRight' | 'flipX' | 'flipY' | 'reset';

export interface AirToolbarAction {
  label: string;
  action(viewer: AirLightbox): void;
}

export interface AirToolbarOptions {
  start?: readonly (AirToolbarItem | AirToolbarAction)[];
  center?: readonly (AirToolbarItem | AirToolbarAction)[];
  end?: readonly (AirToolbarItem | AirToolbarAction)[];
}

export const airLightboxLabels = {
  gallery: 'Image gallery', viewer: 'Image viewer', mediaViewer: 'Media viewer', controls: 'Viewer controls', thumbnailGroup: 'Image thumbnails',
  close: 'Close viewer', next: 'Next image', previous: 'Previous image', zoomIn: 'Zoom in', zoomOut: 'Zoom out',
  thumbnails: 'Thumbnails', slide: 'View image', loading: 'Loading…', imageError: 'This image could not be loaded.',
  content: 'Slide content', contentError: 'This content could not be loaded.', empty: 'No content to display.', openSource: 'Open source', caption: 'Caption',
  play: 'Start slideshow', pause: 'Pause slideshow', fullscreen: 'Fullscreen', download: 'Download image',
  rotateLeft: 'Rotate left', rotateRight: 'Rotate right', flipX: 'Flip horizontally', flipY: 'Flip vertically',
  reset: 'Reset image',
  expandDocument: 'Expand document',
};

export type AirLightboxLabels = typeof airLightboxLabels;

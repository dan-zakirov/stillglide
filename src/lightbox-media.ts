import { icon, pdfIcon } from './icons.js';

export interface AirSlideBase {
  id?: string;
  slug?: string;
  alt?: string;
  caption?: string | false;
  captionHtml?: string;
  thumbSrc?: string;
  downloadSrc?: string;
  downloadFilename?: string;
  thumbnail?: HTMLElement | null;
  width?: number;
  height?: number;
  className?: string;
}

export interface AirImage extends AirSlideBase {
  type?: 'image';
  src: string;
  srcset?: string;
  sizes?: string;
  sources?: readonly { srcset: string; media?: string; type?: string; sizes?: string }[];
  aspectRatio?: number;
  protected?: boolean;
  fit?: 'contain' | 'cover';
}

export interface AirHtml extends AirSlideBase {
  type: 'html' | 'inline';
  src: string | HTMLElement;
  mode?: 'move' | 'clone';
}

export interface AirAjax extends AirSlideBase {
  type: 'ajax';
  src: string;
  filter?: string;
  request?: RequestInit;
}

export interface AirVideo extends AirSlideBase {
  type: 'video';
  src: string;
  poster?: string;
  autoplay?: boolean;
  muted?: boolean;
  tracks?: readonly { src: string; language: string; label: string; default?: boolean }[];
}

type PlayerParameters = Record<string, string | number | boolean>;

export interface AirFrame extends AirSlideBase {
  type: 'iframe' | 'pdf' | 'map' | 'youtube' | 'vimeo';
  src: string;
  title?: string;
  params?: PlayerParameters;
  autosize?: boolean;
  preload?: boolean;
  sandbox?: string;
  allow?: string;
}

export type AirLightboxItem = AirImage | AirHtml | AirAjax | AirVideo | AirFrame;
export type AirMediaKind = NonNullable<AirLightboxItem['type']>;

export const isImage = (item: AirLightboxItem): item is AirImage => !item.type || item.type === 'image';
const isMp3 = (pathname: string): boolean => /\.mp3$/i.test(pathname);
const isInlineDocumentUrl = (url: URL): boolean => /^data:text\/html(?:;[^,]*)?,/i.test(url.href);

function preloadsFrame(item: AirLightboxItem): boolean {
  return (item.type === 'iframe' || item.type === 'map') && item.preload !== false;
}

// iOS WebKit clips embedded PDFs, but fits pages in its top-level viewer.
export function needsNativePdf(): boolean {
  return /AppleWebKit/.test(navigator.userAgent) && (/iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
}

export function observesLoading(item: AirLightboxItem): boolean {
  return isImage(item) || item.type === 'ajax' || preloadsFrame(item);
}

export function inferMediaType(source: string): AirMediaKind {
  if (source.startsWith('#')) return 'inline';
  if (source.trimStart().startsWith('<')) return 'html';
  let url: URL;
  try { url = new URL(source, document.baseURI); }
  catch { return 'image'; }
  if (isInlineDocumentUrl(url)) return 'iframe';
  const host = url.hostname.replace(/^(www\.|m\.)/, '');
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') return 'youtube';
  if (host === 'vimeo.com' || host === 'player.vimeo.com') return 'vimeo';
  if (host === 'maps.google.com' || host === 'maps.app.goo.gl' || host === 'google.com' && url.pathname.startsWith('/maps')) return 'map';
  if (/\.pdf$/i.test(url.pathname)) return 'pdf';
  if (isMp3(url.pathname) || /\.(mp4|m4v|webm|ogv)$/i.test(url.pathname)) return 'video';
  return 'image';
}

function webUrl(source: string): URL {
  const url = new URL(source, document.baseURI);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new TypeError('Expected an HTTP or HTTPS address.');
  return url;
}

function mapAddress(source: URL): URL {
  if (!/^(www\.|maps\.)?google\.com$/.test(source.hostname) || source.pathname.startsWith('/maps/embed')) return source;

  const [viewport, latitude, longitude, zoom] = /\/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(\d+(?:\.\d+)?)z(?:\/|$)/.exec(source.pathname) ?? [];
  const locationName = /^\/maps\/(?:search|place)\/([^/]+)/.exec(source.pathname)?.[1];
  const query = source.searchParams.get('query') ?? (locationName ? decodeURIComponent(locationName.replace(/\+/g, ' ')) : null);
  let embed = new URL(source.href);
  if (viewport) {
    embed = new URL('https://maps.google.com/');
    embed.searchParams.set('ll', `${latitude},${longitude}`);
    embed.searchParams.set('z', String(Math.floor(Number(zoom))));
    const data = source.pathname.split('/').find(segment => segment.startsWith('data='));
    if (data) embed.searchParams.set('data', decodeURIComponent(data.slice('data='.length)));
  } else if (query) {
    embed = new URL('https://maps.google.com/maps');
    embed.searchParams.set('q', query);
    const placeId = source.searchParams.get('query_place_id');
    if (placeId) embed.searchParams.set('query_place_id', placeId);
  }
  for (const name of ['hl', 't']) {
    const value = source.searchParams.get(name);
    if (value) embed.searchParams.set(name, value);
  }
  embed.searchParams.set('output', 'embed');
  return embed;
}

function frameAddress(item: AirFrame, source: URL): URL {
  if (isInlineDocumentUrl(source)) return source;
  let url = new URL(source.href);
  if (item.type === 'youtube') {
    const host = source.hostname.replace(/^(www\.|m\.)/, '');
    const parts = source.pathname.split('/').filter(Boolean);
    const id = host === 'youtu.be' ? parts[0] : source.searchParams.get('v') ?? parts[1];
    if (!/^(youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(host) || !id || !/^[\w-]{11}$/.test(id)) throw new TypeError('Invalid YouTube video.');
    url = new URL(`https://www.youtube-nocookie.com/embed/${id}`);
    url.search = source.search;
    url.hash = source.hash;
    const start = url.searchParams.get('t') || url.searchParams.get('start');
    url.searchParams.delete('v');
    url.searchParams.delete('t');
    if (start) {
      const time = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(start);
      const seconds = time ? Number(time[1] || 0) * 3600 + Number(time[2] || 0) * 60 + Number(time[3] || 0) : parseInt(start, 10);
      if (Number.isFinite(seconds)) url.searchParams.set('start', String(seconds));
    }
  } else if (item.type === 'vimeo') {
    const shared = /^\/(?:video\/)?(\d+)(?:\/([a-z0-9]+))?\/?$/i.exec(source.pathname);
    const id = shared?.[1] ?? source.pathname.split('/').reverse().find(part => /^\d+$/.test(part));
    if (!/^(www\.|player\.)?vimeo\.com$/.test(source.hostname) || !id) throw new TypeError('Invalid Vimeo video.');
    url = new URL(`https://player.vimeo.com/video/${id}`);
    url.search = source.search;
    if (!url.searchParams.get('h') && shared?.[2]) url.searchParams.set('h', shared[2]);
    const time = new URLSearchParams(source.hash.slice(1)).get('t');
    if (time) url.hash = new URLSearchParams({ t: time }).toString();
  } else if (item.type === 'map') url = mapAddress(source);
  if ((item.type === 'youtube' || item.type === 'vimeo') && !url.searchParams.has('autoplay')) url.searchParams.set('autoplay', '1');
  for (const [key, value] of Object.entries(item.params ?? {})) {
    url.searchParams.set(key, typeof value === 'boolean' ? String(Number(value)) : String(value));
  }
  return url;
}

export function thumbnailSource(item: AirLightboxItem): string | undefined {
  if (item.thumbSrc) return item.thumbSrc;
  const image = item.thumbnail instanceof HTMLImageElement ? item.thumbnail : item.thumbnail?.querySelector('img');
  const source = image?.currentSrc || image?.getAttribute('src');
  if (source) return source;
  if (isImage(item)) return item.src;
  return item.type === 'video' ? item.poster : undefined;
}

export interface AirVideoPlayback {
  time: number;
  playing: boolean;
  muted: boolean;
  volume: number;
  rate: number;
}

interface MediaCallbacks {
  loading(): void;
  ready(): void;
  error(): void;
  title: string;
  openSource: string;
  openPdf: string;
  expandDocument: string;
  dragToClose: boolean;
  signal: AbortSignal;
  active: boolean;
  playback?: { previous?: AirVideoPlayback; save(state: AirVideoPlayback): void };
}

function observeFrameHeight(frame: HTMLIFrameElement, host: HTMLElement): ResizeObserver | undefined {
  const body = frame.contentDocument?.body;
  const view = body?.ownerDocument.defaultView;
  if (!body || !view) return;
  const property = '--air-media-height';
  const update = () => {
    const { marginTop, marginBottom } = view.getComputedStyle(body);
    const margins = (parseFloat(marginTop) || 0) + (parseFloat(marginBottom) || 0);
    const height = Math.ceil(Math.max(body.scrollHeight, body.offsetHeight) + margins);
    if (height > 0 && host.style.getPropertyValue(property) !== `${height}px`) {
      host.style.setProperty(property, `${height}px`);
    }
  };
  update();
  const observer = new ResizeObserver(update);
  observer.observe(body);
  return observer;
}

export interface AirMountedMedia {
  setActive(active: boolean): void;
  destroy(): void;
}

const idReferenceAttributes = [
  'for', 'form', 'headers', 'list', 'popovertarget', 'commandfor',
  'aria-activedescendant', 'aria-controls', 'aria-describedby', 'aria-details',
  'aria-errormessage', 'aria-flowto', 'aria-labelledby', 'aria-owns',
];
let inlineCopyNumber = 0;

function copyInline(element: HTMLElement): HTMLElement {
  const copy = element.cloneNode(true) as HTMLElement;
  const elements = [copy, ...copy.querySelectorAll('*')];
  const prefix = `air-inline-${++inlineCopyNumber}-`;
  const ids = new Map<string, string>();
  let nodeNumber = 0;

  for (const node of elements) {
    if (!node.id) continue;
    let id = `${prefix}${++nodeNumber}-${node.id}`;
    while (copy.ownerDocument.getElementById(id)) id += '-copy';
    ids.set(node.id, id);
    node.id = id;
  }

  for (const node of elements) {
    for (const name of idReferenceAttributes) {
      const value = node.getAttribute(name);
      if (value) node.setAttribute(name, value.split(/\s+/).map(id => ids.get(id) ?? id).join(' '));
    }
    for (const name of ['href', 'data-air-src']) {
      const value = node.getAttribute(name);
      const id = value?.startsWith('#') ? ids.get(value.slice(1)) : undefined;
      if (id) node.setAttribute(name, `#${id}`);
    }
  }
  return copy;
}

function addDocumentControls(host: HTMLElement, label: string, signal: AbortSignal) {
  const expand = document.createElement('button');
  expand.type = 'button';
  expand.className = 'air-button air-expand-document';
  expand.title = label;
  expand.setAttribute('aria-label', label);
  expand.setAttribute('aria-pressed', 'false');
  expand.innerHTML = icon('expand');
  expand.addEventListener('click', () => {
    expand.setAttribute('aria-pressed', String(host.toggleAttribute('data-expanded')));
  }, { signal });

  const resize = (width: number, height: number) => {
    host.removeAttribute('data-expanded');
    expand.setAttribute('aria-pressed', 'false');
    host.style.setProperty('--air-media-width', `${Math.max(260, width)}px`);
    host.style.setProperty('--air-media-height', `${Math.max(180, height)}px`);
  };
  expand.addEventListener('keydown', event => {
    const dx = event.key === 'ArrowRight' ? 32 : event.key === 'ArrowLeft' ? -32 : 0;
    const dy = event.key === 'ArrowDown' ? 32 : event.key === 'ArrowUp' ? -32 : 0;
    if (!dx && !dy) return;
    event.preventDefault();
    resize(host.offsetWidth + dx, host.offsetHeight + dy);
  }, { signal });
  const corner = document.createElement('span');
  corner.className = 'air-document-resize';
  corner.setAttribute('aria-hidden', 'true');
  corner.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    corner.setPointerCapture(event.pointerId);
    const { width, height } = host.getBoundingClientRect();
    // Both edges move because the document stays centered.
    const move = (next: PointerEvent) => {
      if (next.pointerId !== event.pointerId) return;
      resize(width + 2 * (next.clientX - event.clientX), height + 2 * (next.clientY - event.clientY));
    };
    corner.addEventListener('pointermove', move, { signal });
    corner.addEventListener('lostpointercapture', () => corner.removeEventListener('pointermove', move), { once: true, signal });
  }, { signal });
  host.append(expand, corner);
}

function sourceLink(source: URL): HTMLAnchorElement {
  const link = document.createElement('a');
  link.href = source.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function showPdfLink(host: HTMLElement, item: AirFrame, label: string): void {
  const source = webUrl(item.src);
  let filename = source.pathname.split('/').pop() || '';
  try { filename = decodeURIComponent(filename); } catch { /* Keep malformed escapes readable. */ }
  host.classList.add('air-content-panel', 'air-pdf-panel');
  host.innerHTML = pdfIcon;
  const title = document.createElement('strong');
  title.textContent = item.title || filename || 'PDF';
  title.dir = 'auto';
  host.append(title);
  if (filename && filename !== title.textContent) {
    const name = document.createElement('span');
    name.className = 'air-pdf-name';
    name.textContent = filename;
    name.dir = 'auto';
    host.append(name);
  }
  const link = sourceLink(source);
  link.textContent = label;
  link.insertAdjacentHTML('beforeend', icon('external'));
  host.append(link);
}

export function mountMedia(item: Exclude<AirLightboxItem, AirImage>, host: HTMLElement, callbacks: MediaCallbacks): AirMountedMedia {
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, callbacks.signal]);
  let restore = () => {};
  let setActive = (_active: boolean) => {};
  const ready = () => { if (!signal.aborted) callbacks.ready(); };
  const error = () => { if (!signal.aborted) callbacks.error(); };
  const width = item.width ?? 0;
  const height = item.height ?? 0;
  const fixedHeight = Number.isFinite(height) && height > 0;
  if (Number.isFinite(width) && width > 0) host.style.setProperty('--air-media-width', `${width}px`);
  if (fixedHeight) host.style.setProperty('--air-media-height', `${height}px`);
  const setVideoRatio = (w: number, h: number) => {
    if (w > 0 && h > 0 && Number.isFinite(w / h)) host.style.setProperty('--air-video-ratio', String(w / h));
  };

  try {
    if (item.type === 'html' || item.type === 'inline') {
      host.classList.add('air-content-panel');
      if (item.type === 'html' && typeof item.src === 'string') {
        host.innerHTML = item.src;
      } else {
        const element = typeof item.src === 'string' ? document.querySelector<HTMLElement>(item.src) : item.src;
        if (!element || host.contains(element) || element.contains(host)) throw new TypeError('Slide content is unavailable.');
        const owner = element.closest('.air-media');
        if (item.mode === 'clone' || owner && owner.closest('.air-lightbox') === host.closest('.air-lightbox')) {
          const clone = copyInline(element);
          clone.hidden = false;
          host.append(clone);
          if (getComputedStyle(clone).display === 'none') clone.style.display = 'revert';
        } else {
          const placeholder = document.createComment('Inline content');
          const originalHidden = element.hidden;
          const display = element.style.display;
          element.before(placeholder);
          host.append(element);
          element.hidden = false;
          if (getComputedStyle(element).display === 'none') element.style.display = 'revert';
          restore = () => {
            element.hidden = originalHidden;
            element.style.display = display;
            if (placeholder.parentNode) placeholder.replaceWith(element);
            else element.remove();
          };
        }
      }
      ready();
    } else if (item.type === 'ajax') {
      host.classList.add('air-content-panel');
      callbacks.loading();
      if (!signal.aborted) {
        void fetch(webUrl(item.src), { ...item.request, signal }).then(async response => {
          if (!response.ok) throw new Error(`Request failed (${response.status}).`);
          const markup = await response.text();
          if (signal.aborted) return;
          const parsed = new DOMParser().parseFromString(markup, 'text/html');
          const content = item.filter ? parsed.querySelector(item.filter) : parsed.body;
          if (!content) throw new Error('Requested fragment does not exist.');
          content.querySelectorAll('script').forEach(element => element.remove());
          host.replaceChildren(...content.childNodes);
          ready();
        }).catch(error);
      }
    } else if (item.type === 'pdf' && needsNativePdf()) {
      showPdfLink(host, item, callbacks.openPdf);
      ready();
    } else if (item.type === 'video') {
      const audio = isMp3(new URL(item.src, document.baseURI).pathname);
      const player = document.createElement(audio ? 'audio' : 'video');
      const poster = item.poster || item.thumbSrc;
      const previous = callbacks.playback?.previous;
      let active = callbacks.active;
      let wantsPlayback = previous?.playing ?? item.autoplay ?? true;
      const play = () => {
        if (wantsPlayback) void player.play().catch(() => undefined);
      };
      player.controls = true;
      player.preload = 'auto';
      player.autoplay = active && !previous && wantsPlayback;
      player.muted = previous?.muted ?? item.muted ?? false;
      if (previous) {
        player.volume = previous.volume;
        player.playbackRate = previous.rate;
      }
      if (player instanceof HTMLVideoElement) {
        player.playsInline = true;
        if (poster) player.poster = poster;
        setVideoRatio(width, height);
        const fitVideo = () => setVideoRatio(player.videoWidth, player.videoHeight);
        player.addEventListener('loadedmetadata', fitVideo, { signal });
        player.addEventListener('resize', fitVideo, { signal });
      } else if (poster) {
        const artwork = document.createElement('img');
        artwork.className = 'air-audio-poster';
        artwork.src = poster;
        artwork.alt = '';
        host.append(artwork);
      }
      player.setAttribute('aria-label', item.alt || item.caption || callbacks.title);
      for (const source of item.tracks ?? []) {
        const track = document.createElement('track');
        track.kind = 'captions';
        track.src = source.src;
        track.srclang = source.language;
        track.label = source.label;
        track.default = source.default ?? false;
        player.append(track);
      }
      player.addEventListener('loadedmetadata', () => {
        if (previous) player.currentTime = Math.min(previous.time, player.duration || previous.time);
        if (active && !player.autoplay) play();
      }, { once: true, signal });
      player.addEventListener('error', error, { once: true, signal });
      player.src = item.src;
      host.append(player);
      setActive = next => {
        if (active === next) return;
        active = next;
        if (active) {
          player.autoplay = !previous && wantsPlayback;
          play();
        } else {
          if (player.readyState >= HTMLMediaElement.HAVE_METADATA) wantsPlayback = !player.paused && !player.ended;
          player.autoplay = false;
          player.pause();
        }
      };
      restore = () => {
        if (player.readyState >= HTMLMediaElement.HAVE_METADATA) callbacks.playback?.save({
          time: player.currentTime,
          playing: active ? !player.paused && !player.ended : wantsPlayback,
          muted: player.muted,
          volume: player.volume,
          rate: player.playbackRate,
        });
        player.pause();
        player.removeAttribute('src');
        player.load();
      };
      ready();
    } else {
      const frameItem = item as AirFrame;
      const source = new URL(frameItem.src, document.baseURI);
      const inlineDocument = item.type === 'iframe' && isInlineDocumentUrl(source);
      const address = frameAddress(frameItem, inlineDocument ? source : webUrl(source.href));
      const frame = document.createElement('iframe');
      const provider = item.type === 'youtube' || item.type === 'vimeo';
      if (provider) setVideoRatio(width, height);
      const waitForDocument = preloadsFrame(frameItem);
      const autoplay = provider && /^(1|true)$/i.test(address.searchParams.get('autoplay') ?? '');
      const fitDocument = waitForDocument && item.type === 'iframe' && frameItem.autosize !== false
        && !fixedHeight && !inlineDocument && address.origin === location.origin;
      let sizing: ResizeObserver | undefined;
      const stopSizing = () => { sizing?.disconnect(); };
      if (fitDocument) signal.addEventListener('abort', stopSizing, { once: true });
      let active = callbacks.active;
      let loaded = false;
      frame.inert = !active;
      if (provider && !active) address.searchParams.set('autoplay', '0');
      if (item.type === 'youtube') {
        address.searchParams.set('enablejsapi', '1');
        if (location.origin !== 'null') address.searchParams.set('origin', location.origin);
      }
      const syncPlayer = () => {
        if (!loaded || active && !autoplay) return;
        const command = item.type === 'youtube'
          ? { event: 'command', func: active ? 'playVideo' : 'pauseVideo', args: [] }
          : { method: active ? 'play' : 'pause' };
        frame.contentWindow?.postMessage(JSON.stringify(command), address.origin);
      };
      frame.title = frameItem.title || frameItem.caption || callbacks.title;
      frame.allow = frameItem.allow ?? 'autoplay; fullscreen; picture-in-picture';
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      if (frameItem.sandbox !== undefined) frame.setAttribute('sandbox', frameItem.sandbox);
      frame.addEventListener('load', () => {
        if (fitDocument) {
          stopSizing();
          sizing = observeFrameHeight(frame, host);
          if (!sizing) host.style.removeProperty('--air-media-height');
        }
        loaded = true;
        if (provider) syncPlayer();
        else if (waitForDocument) ready();
      }, { signal });
      frame.addEventListener('error', error, { once: true, signal });
      frame.src = address.href;
      host.append(frame);
      if (!inlineDocument) {
        const link = sourceLink(source);
        link.className = 'air-button air-open-source';
        link.title = callbacks.openSource;
        link.setAttribute('aria-label', callbacks.openSource);
        link.innerHTML = icon('external');
        host.append(link);
      }
      if (item.type === 'pdf') addDocumentControls(host, callbacks.expandDocument, signal);
      setActive = next => {
        if (next === active) return;
        active = next;
        frame.inert = !active;
        if (provider) syncPlayer();
      };
      restore = () => { frame.src = 'about:blank'; };
      if (!waitForDocument) ready();
    }
    if (callbacks.dragToClose && !host.classList.contains('air-content-panel') && host.querySelector(':scope > :is(video, iframe)')) {
      const grip = document.createElement('span');
      grip.className = 'air-media-grip';
      grip.setAttribute('aria-hidden', 'true');
      host.append(grip);
    }
  } catch {
    error();
  }

  return {
    setActive,
    destroy() { controller.abort(); restore(); host.replaceChildren(); },
  };
}

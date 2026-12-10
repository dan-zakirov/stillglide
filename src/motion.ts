export interface Point {
  x: number;
  y: number;
}

interface ThumbnailFrame {
  frame: Keyframe;
  matchingAspect: boolean;
}

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export const translate = (x: number, y: number): string => `translate3d(${x}px, ${y}px, 0)`;

export function tween(element: Element, frames: Keyframe[], duration: number, easing: string): Promise<void> {
  if (!duration) return Promise.resolve();
  const animation = element.animate(frames, { duration, easing, fill: 'both' });
  return animation.finished.then(
    () => animation.cancel(),
    () => undefined,
  );
}

export function thumbnailFrame(thumbnail: HTMLElement | null, image: HTMLImageElement): ThumbnailFrame | undefined {
  if (!thumbnail?.isConnected || !thumbnail.getClientRects().length || getComputedStyle(thumbnail).visibility !== 'visible') return;
  const from = thumbnail.getBoundingClientRect();
  const stage = (image.closest('.air-slide-body') ?? image.closest('.air-slide') ?? image.parentElement)?.getBoundingClientRect();
  const width = image.offsetWidth;
  const height = image.offsetHeight;
  if (!stage || !from.width || !from.height || !width || !height) return;
  const visibleWidth = Math.min(from.right, innerWidth) - Math.max(from.left, 0);
  const visibleHeight = Math.min(from.bottom, innerHeight) - Math.max(from.top, 0);
  if (visibleWidth <= 0 || visibleHeight <= 10) return;

  const scale = Math.max(from.width / width, from.height / height);
  const x = from.left + from.width / 2 - (stage.left + stage.width / 2);
  const y = from.top + from.height / 2 - (stage.top + stage.height / 2);
  const cropX = Math.max(0, (1 - from.width / (width * scale)) * 50);
  const cropY = Math.max(0, (1 - from.height / (height * scale)) * 50);
  const style = getComputedStyle(thumbnail);
  const radius = parseFloat(style.borderRadius || '0') || 0;
  return {
    frame: {
      transform: `${translate(x, y)} scale(${scale})`,
      clipPath: `inset(${cropY}% ${cropX}% round ${radius / scale}px)`,
    },
    matchingAspect: Math.abs(from.width / from.height - width / height) < 0.1,
  };
}

export function returnToThumbnail(
  image: HTMLImageElement, from: Keyframe, thumbnail: ThumbnailFrame,
  backdrop?: { element: HTMLElement; opacity: string },
): Promise<void> {
  const { matchingAspect, frame } = thumbnail;
  const steps = matchingAspect ? 17 : 31;
  const retained = matchingAspect ? 0.67 : 0.8;
  const duration = 1000;
  const timing = { duration, fill: 'both' } as const;
  const animation = image.animate([from, frame], timing);
  const fade = backdrop?.element.animate([{ opacity: backdrop.opacity }, { opacity: 0 }], { ...timing, easing: 'ease-out' });
  animation.pause();
  animation.currentTime = 0;
  if (fade) {
    fade.pause();
    fade.currentTime = 0;
  }
  const finish = () => {
    fade?.finish();
    animation.finish();
  };
  let step = 0;
  const advance = () => {
    step++;
    if (step === steps) finish();
    else {
      animation.currentTime = duration * (1 - retained ** step);
      if (fade) fade.currentTime = duration * step / steps;
      request = requestAnimationFrame(advance);
    }
  };
  let request = requestAnimationFrame(advance);
  // Rendering callbacks may stop when the page is no longer visible.
  const timeout = setTimeout(finish, 650);
  return animation.finished.then(() => undefined, () => undefined).finally(() => {
    cancelAnimationFrame(request);
    clearTimeout(timeout);
    animation.cancel();
    fade?.cancel();
  });
}

export interface AirPanzoomPoint { x: number; y: number }
export interface AirPanzoomRange { min: number; max: number }
export interface AirPanzoomBounds { x: AirPanzoomRange; y: AirPanzoomRange }

export interface AirPanzoomState extends AirPanzoomPoint {
  scale: number;
  angle: number;
  flipX: boolean;
  flipY: boolean;
}

export interface AirPanzoomSize { width: number; height: number }

export interface AirPanzoomMetrics {
  viewport: AirPanzoomSize;
  content: AirPanzoomSize;
  original: AirPanzoomSize;
  center: AirPanzoomPoint;
}

export const initialTransform: AirPanzoomState = { x: 0, y: 0, scale: 1, angle: 0, flipX: false, flipY: false };
export const tolerance = 0.001;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function panRange(center: number, containerSize: number, contentSize: number): AirPanzoomRange {
  return contentSize <= containerSize ? { min: 0, max: 0 } :
    { min: containerSize - center - contentSize / 2, max: contentSize / 2 - center };
}

export function matrix(state: AirPanzoomState, flipFactors?: AirPanzoomPoint): DOMMatrix {
  const x = flipFactors?.x ?? (state.flipX ? -1 : 1);
  const y = flipFactors?.y ?? (state.flipY ? -1 : 1);
  return new DOMMatrix().translateSelf(state.x, state.y).rotateSelf(state.angle)
    .scaleSelf(state.scale * x, state.scale * y);
}

export function projectedSize(size: AirPanzoomSize, state: AirPanzoomState): AirPanzoomSize {
  const radians = (state.angle * Math.PI) / 180;
  const cosine = Math.abs(Math.cos(radians)) * state.scale;
  const sine = Math.abs(Math.sin(radians)) * state.scale;
  return {
    width: size.width * cosine + size.height * sine,
    height: size.width * sine + size.height * cosine,
  };
}

export function preserveOrigin(
  before: AirPanzoomState,
  next: AirPanzoomState,
  origin: AirPanzoomPoint,
  destination = origin,
): AirPanzoomState {
  const source = matrix(before).inverse().transformPoint(origin);
  const point = matrix({ ...next, x: 0, y: 0 }).transformPoint(source);
  return { ...next, x: destination.x - point.x, y: destination.y - point.y };
}

export function equalTransforms(a: AirPanzoomState, b: AirPanzoomState): boolean {
  return Math.abs(a.x - b.x) < tolerance && Math.abs(a.y - b.y) < tolerance &&
    Math.abs(a.scale - b.scale) < tolerance && Math.abs(a.angle - b.angle) < tolerance &&
    a.flipX === b.flipX && a.flipY === b.flipY;
}

export function interpolateTransform(from: AirPanzoomState, to: AirPanzoomState, progress: number): AirPanzoomState {
  return {
    x: from.x + (to.x - from.x) * progress,
    y: from.y + (to.y - from.y) * progress,
    scale: from.scale + (to.scale - from.scale) * progress,
    angle: from.angle + (to.angle - from.angle) * progress,
    flipX: to.flipX,
    flipY: to.flipY,
  };
}

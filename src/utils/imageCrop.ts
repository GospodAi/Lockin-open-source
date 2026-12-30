export const CROP_MIN_ZOOM = 1;
export const CROP_MAX_ZOOM = 3;
export const AVATAR_OUTPUT_SIZE = 256;
export const AVATAR_MAX_DATA_URL_CHARS = 140000;

export interface CropGeometry {
  renderedWidth: number;
  renderedHeight: number;
  maxOffsetX: number;
  maxOffsetY: number;
  clampedX: number;
  clampedY: number;
  imgLeftInCircle: number;
  imgTopInCircle: number;
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return CROP_MIN_ZOOM;
  return Math.max(CROP_MIN_ZOOM, Math.min(CROP_MAX_ZOOM, zoom));
}

export function computeCropGeometry(
  naturalWidth: number,
  naturalHeight: number,
  cropDiameter: number,
  zoom: number,
  offsetX: number,
  offsetY: number
): CropGeometry {
  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);
  const safeDiameter = Math.max(1, cropDiameter);
  const safeZoom = clampZoom(zoom);

  // At zoom = 1.0, cover the circular crop aperture completely
  const baseScale = Math.max(safeDiameter / safeW, safeDiameter / safeH);
  const effectiveScale = baseScale * safeZoom;
  const renderedWidth = safeW * effectiveScale;
  const renderedHeight = safeH * effectiveScale;

  const maxOffsetX = Math.max(0, (renderedWidth - safeDiameter) / 2);
  const maxOffsetY = Math.max(0, (renderedHeight - safeDiameter) / 2);

  const clampedX = Math.max(-maxOffsetX, Math.min(maxOffsetX, offsetX)) || 0;
  const clampedY = Math.max(-maxOffsetY, Math.min(maxOffsetY, offsetY)) || 0;

  const imgLeftInCircle = (safeDiameter - renderedWidth) / 2 + clampedX;
  const imgTopInCircle = (safeDiameter - renderedHeight) / 2 + clampedY;

  return {
    renderedWidth,
    renderedHeight,
    maxOffsetX,
    maxOffsetY,
    clampedX,
    clampedY,
    imgLeftInCircle,
    imgTopInCircle,
  };
}

export interface CanvasDrawRect {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

export function computeCanvasDrawRect(
  geometry: CropGeometry,
  cropDiameter: number,
  outputSize: number = AVATAR_OUTPUT_SIZE
): CanvasDrawRect {
  const ratio = outputSize / Math.max(1, cropDiameter);
  return {
    dx: geometry.imgLeftInCircle * ratio,
    dy: geometry.imgTopInCircle * ratio,
    dw: geometry.renderedWidth * ratio,
    dh: geometry.renderedHeight * ratio,
  };
}

export function renderCircularCropToDataUrl(
  image: HTMLImageElement,
  cropDiameter: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
  outputSize: number = AVATAR_OUTPUT_SIZE,
  quality: number = 0.85
): string {
  const canvas = document.createElement('canvas');
  canvas.width = outputSize;
  canvas.height = outputSize;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }

  const naturalWidth = image.naturalWidth || image.width;
  const naturalHeight = image.naturalHeight || image.height;
  const geometry = computeCropGeometry(
    naturalWidth,
    naturalHeight,
    cropDiameter,
    zoom,
    offsetX,
    offsetY
  );
  const rect = computeCanvasDrawRect(geometry, cropDiameter, outputSize);

  ctx.fillStyle = '#0B0B0E';
  ctx.fillRect(0, 0, outputSize, outputSize);

  ctx.save();
  ctx.beginPath();
  ctx.arc(outputSize / 2, outputSize / 2, outputSize / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(image, rect.dx, rect.dy, rect.dw, rect.dh);
  ctx.restore();

  let currentQuality = quality;
  let dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
  while (dataUrl.length > AVATAR_MAX_DATA_URL_CHARS && currentQuality > 0.45) {
    currentQuality = Number((currentQuality - 0.1).toFixed(2));
    dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
  }
  return dataUrl;
}

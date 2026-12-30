import React, { useMemo, useRef, useState } from 'react';
import { Check, Move, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  AVATAR_OUTPUT_SIZE,
  CROP_MAX_ZOOM,
  CROP_MIN_ZOOM,
  clampZoom,
  computeCropGeometry,
  renderCircularCropToDataUrl,
} from '../utils/imageCrop';

const STAGE_SIZE = 280;
const CROP_DIAMETER = 240;
const STAGE_OFFSET = (STAGE_SIZE - CROP_DIAMETER) / 2;

interface PhotoCropperModalProps {
  isOpen: boolean;
  imageSrc: string | null;
  onCancel: () => void;
  onApply: (croppedDataUrl: string) => void;
}

export const PhotoCropperModal: React.FC<PhotoCropperModalProps> = ({
  isOpen,
  imageSrc,
  onCancel,
  onApply,
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number }>({
    width: 240,
    height: 240,
  });
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const [cropError, setCropError] = useState<string | null>(null);

  const geometry = useMemo(
    () =>
      computeCropGeometry(
        naturalSize.width,
        naturalSize.height,
        CROP_DIAMETER,
        zoom,
        offset.x,
        offset.y
      ),
    [naturalSize, zoom, offset]
  );

  if (!isOpen || !imageSrc) return null;

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const el = e.currentTarget;
    setNaturalSize({
      width: el.naturalWidth || el.width || 240,
      height: el.naturalHeight || el.height || 240,
    });
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setCropError(null);
  };

  const handleZoomChange = (nextRaw: number) => {
    const nextZoom = clampZoom(nextRaw);
    const nextGeo = computeCropGeometry(
      naturalSize.width,
      naturalSize.height,
      CROP_DIAMETER,
      nextZoom,
      offset.x,
      offset.y
    );
    setZoom(nextZoom);
    setOffset({ x: nextGeo.clampedX, y: nextGeo.clampedY });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer events without active pointerId
    }
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: geometry.clampedX,
      originY: geometry.clampedY,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const nextGeo = computeCropGeometry(
      naturalSize.width,
      naturalSize.height,
      CROP_DIAMETER,
      zoom,
      drag.originX + dx,
      drag.originY + dy
    );
    setOffset({ x: nextGeo.clampedX, y: nextGeo.clampedY });
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      try {
        e.currentTarget.releasePointerCapture(dragRef.current.pointerId);
      } catch {
        // Ignore if not captured
      }
    }
    dragRef.current = null;
    setIsDragging(false);
  };

  const handleApplyCrop = () => {
    if (!imgRef.current) return;
    try {
      const dataUrl = renderCircularCropToDataUrl(
        imgRef.current,
        CROP_DIAMETER,
        zoom,
        geometry.clampedX,
        geometry.clampedY,
        AVATAR_OUTPUT_SIZE,
        0.85
      );
      onApply(dataUrl);
    } catch (err) {
      setCropError(err instanceof Error ? err.message : 'Could not crop this image.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crop-modal-title"
      data-testid="photo-cropper-modal"
    >
      <div className="flex w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl">
        <div className="pt-2.5 pb-1 sm:hidden">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>

        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div>
            <h2 id="crop-modal-title" className="text-lg font-bold text-[var(--text-primary)]">
              Crop Profile Photo
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Drag to reposition and pinch or slide to zoom
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel photo crop"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col items-center px-5 py-5 space-y-5">
          {/* Interactive Circular Crop Stage */}
          <div
            data-testid="crop-stage"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            style={{ width: STAGE_SIZE, height: STAGE_SIZE }}
            className={`relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] touch-none select-none ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt="Circular crop preview"
              draggable={false}
              onLoad={handleImageLoad}
              style={{
                position: 'absolute',
                left: STAGE_OFFSET + geometry.imgLeftInCircle,
                top: STAGE_OFFSET + geometry.imgTopInCircle,
                width: geometry.renderedWidth,
                height: geometry.renderedHeight,
                maxWidth: 'none',
                maxHeight: 'none',
                pointerEvents: 'none',
              }}
            />

            {/* Dimmed outer mask with crisp circular aperture */}
            <div
              aria-hidden="true"
              style={{ width: CROP_DIAMETER, height: CROP_DIAMETER }}
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/85 shadow-[0_0_0_9999px_rgba(11,11,14,0.78)]"
            />
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            <Move className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            <span>Drag inside frame to center your face</span>
          </div>

          {/* Zoom Slider (1.0x - 3.0x) */}
          <div className="w-full space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="crop-zoom-slider" className="font-semibold text-[var(--text-muted)]">
                Zoom
              </label>
              <span
                data-testid="crop-zoom-value"
                className="font-mono font-bold text-[var(--text-primary)] tabular-nums"
              >
                {zoom.toFixed(2)}x
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleZoomChange(zoom - 0.15)}
                aria-label="Zoom out"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <ZoomOut className="h-4 w-4" aria-hidden="true" />
              </button>
              <input
                id="crop-zoom-slider"
                type="range"
                min={CROP_MIN_ZOOM}
                max={CROP_MAX_ZOOM}
                step={0.05}
                value={zoom}
                onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
                style={{ accentColor: 'var(--accent)' }}
                className="h-2 flex-1 cursor-pointer appearance-none rounded-lg bg-[var(--bg-surface)]"
              />
              <button
                type="button"
                onClick={() => handleZoomChange(zoom + 0.15)}
                aria-label="Zoom in"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {cropError && (
            <p role="alert" className="text-xs font-medium text-[var(--status-red-text)]">
              {cropError}
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 border-t border-[var(--border-subtle)] px-5 py-4 pb-safe">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[48px] flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApplyCrop}
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold hover:brightness-105 transition-transform active:scale-[0.98]"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>Apply Crop</span>
          </button>
        </div>
      </div>
    </div>
  );
};

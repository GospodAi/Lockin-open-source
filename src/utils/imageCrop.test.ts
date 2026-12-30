import test from 'node:test';
import assert from 'node:assert/strict';
import { clampZoom, computeCanvasDrawRect, computeCropGeometry } from './imageCrop';

test('clampZoom bounds zoom strictly between 1.0x and 3.0x', () => {
  assert.equal(clampZoom(0.5), 1);
  assert.equal(clampZoom(1.75), 1.75);
  assert.equal(clampZoom(4.2), 3);
  assert.equal(clampZoom(Number.NaN), 1);
});

test('computeCropGeometry covers circular aperture at 1x zoom and clamps drag offsets', () => {
  // Landscape 1600x800 inside 240px crop diameter at zoom=1 -> height=240, width=480
  const geo = computeCropGeometry(1600, 800, 240, 1, 500, -500);
  assert.equal(geo.renderedHeight, 240);
  assert.equal(geo.renderedWidth, 480);
  assert.equal(geo.maxOffsetX, 120);
  assert.equal(geo.maxOffsetY, 0);
  assert.equal(geo.clampedX, 120);
  assert.equal(geo.clampedY, 0);
  assert.equal(geo.imgLeftInCircle, 0);
  assert.equal(geo.imgTopInCircle, 0);
});

test('computeCanvasDrawRect scales 240px crop circle cleanly to 256x256 output canvas', () => {
  const geo = computeCropGeometry(1000, 1000, 240, 2, 0, 0);
  // At 2x zoom on square image, rendered = 480x480, left = -120, top = -120
  const rect = computeCanvasDrawRect(geo, 240, 256);
  assert.equal(Math.round(rect.dw), 512);
  assert.equal(Math.round(rect.dh), 512);
  assert.equal(Math.round(rect.dx), -128);
  assert.equal(Math.round(rect.dy), -128);
});

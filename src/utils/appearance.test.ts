import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_APPEARANCE,
  normalizeAppearance,
  resolveAppearanceVars,
} from './appearance';

test('normalizeAppearance falls back cleanly to default obsidian/emerald/standard', () => {
  assert.deepEqual(normalizeAppearance(null), DEFAULT_APPEARANCE);
  assert.deepEqual(
    normalizeAppearance({
      themeMode: 'unknown' as never,
      accentColor: 'purple' as never,
      cardDensity: 'dense' as never,
    }),
    DEFAULT_APPEARANCE
  );
  assert.deepEqual(
    normalizeAppearance({
      themeMode: 'daylight',
      accentColor: 'blue',
      cardDensity: 'compact',
    }),
    {
      themeMode: 'daylight',
      accentColor: 'blue',
      cardDensity: 'compact',
    }
  );
});

test('resolveAppearanceVars returns high-contrast daylight tokens and accessible Neon Volt text', () => {
  const daylightVolt = resolveAppearanceVars({
    themeMode: 'daylight',
    accentColor: 'volt',
    cardDensity: 'standard',
  });
  assert.equal(daylightVolt['--color-scheme'], 'light');
  assert.equal(daylightVolt['--bg-app'], '#F2F4F8');
  assert.equal(daylightVolt['--bg-card'], '#FFFFFF');
  assert.equal(daylightVolt['--status-red-text'], '#D62820');
  assert.equal(daylightVolt['--status-green-text'], '#008744');
  assert.equal(daylightVolt['--accent-text'], '#5C7800');

  const carbonCrimson = resolveAppearanceVars({
    themeMode: 'carbon',
    accentColor: 'crimson',
    cardDensity: 'compact',
  });
  assert.equal(carbonCrimson['--color-scheme'], 'dark');
  assert.equal(carbonCrimson['--bg-app'], '#171A21');
  assert.equal(carbonCrimson['--accent'], '#FF2D55');
});

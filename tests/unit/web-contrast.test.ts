import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';

// Reads the design tokens from the stylesheet so a palette change cannot
// silently drop text below the WCAG AA 4.5:1 contrast ratio.
const stylesheet = readFile(
  new URL('../../src/web/src/styles.css', import.meta.url),
  'utf8',
);

async function tokens() {
  const css = await stylesheet;
  return new Map(
    [...css.matchAll(/--(color-[a-z-]+):\s*(#[0-9a-f]{6});/gi)].map(
      ([, name, value]) => [name!, value!],
    ),
  );
}

it('defines every color token as a six-digit hex value the checks can read', async () => {
  const declared = (await stylesheet).match(/--color-[a-z-]+:/gi) ?? [];
  expect((await tokens()).size).toBe(declared.length);
});

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(foreground: string, background: string) {
  const [light, dark] = [luminance(foreground), luminance(background)].sort(
    (a, b) => b - a,
  );
  return (light! + 0.05) / (dark! + 0.05);
}

// Text token, background token: every pair the stylesheet draws.
const pairs = [
  ['text', 'page'],
  ['text', 'surface'],
  ['text', 'surface-subtle'],
  ['text-muted', 'page'],
  ['text-muted', 'surface'],
  ['text-muted', 'surface-subtle'],
  ['placeholder', 'surface'],
  ['accent', 'surface'],
  ['accent', 'page'],
  ['on-accent', 'accent'],
  ['on-danger', 'danger'],
  ['on-disabled', 'disabled'],
  ['success-text', 'success-surface'],
  ['success-text', 'surface'],
  ['warning-text', 'warning-surface'],
  ['warning-text', 'surface'],
  ['error-text', 'error-surface'],
  ['error-text', 'surface'],
  ['error-text', 'surface-subtle'],
  ['info-text', 'info-surface'],
  ['text-muted', 'info-surface'],
  // Dark chrome: the navigation rail and the batch bar.
  ['on-chrome', 'chrome'],
  ['on-chrome', 'chrome-hover'],
  ['on-chrome-muted', 'chrome'],
  ['on-chrome-muted', 'chrome-hover'],
  ['chrome', 'surface'],
  ['text', 'row-selected'],
  ['text-muted', 'row-selected'],
  ['success-text', 'row-selected'],
] as const;

// Field borders and the focus ring are non-text boundaries: WCAG 1.4.11 asks for 3:1.
it.each([
  ['field-border', 'surface'],
  ['focus', 'surface'],
  ['focus', 'page'],
  ['chrome-border', 'chrome'],
  ['on-chrome', 'chrome'],
] as const)('%s on %s meets 3:1', async (boundary, background) => {
  const palette = await tokens();
  const ratio = contrast(
    palette.get(`color-${boundary}`)!,
    palette.get(`color-${background}`)!,
  );
  expect(ratio).toBeGreaterThanOrEqual(3);
});

it.each(pairs)('%s on %s meets 4.5:1', async (text, background) => {
  const palette = await tokens();
  const ratio = contrast(
    palette.get(`color-${text}`)!,
    palette.get(`color-${background}`)!,
  );
  expect(ratio).toBeGreaterThanOrEqual(4.5);
});

it('keeps placeholders visibly lighter than field content', async () => {
  const palette = await tokens();
  const surface = palette.get('color-surface')!;
  expect(contrast(palette.get('color-placeholder')!, surface)).toBeLessThan(
    contrast(palette.get('color-text')!, surface) - 5,
  );
});

it('gives each status tone its own colors', async () => {
  const palette = await tokens();
  const tones = ['success', 'warning', 'error', 'info'].map(
    (tone) =>
      `${palette.get(`color-${tone}-text`)}/${palette.get(`color-${tone}-surface`)}`,
  );
  expect(new Set(tones).size).toBe(4);
});

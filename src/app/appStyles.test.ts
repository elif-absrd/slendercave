/// <reference types="node" />

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const stylesheet = readFileSync(resolve(process.cwd(), 'src/app/app.css'), 'utf8');

const readHexCustomProperty = (name: string): string => {
  const match = stylesheet.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i'));
  if (match?.[1] === undefined) {
    throw new Error(`Missing six-digit CSS color property --${name}.`);
  }
  return match[1];
};

const relativeLuminance = (hexColor: string): number => {
  const channels = [1, 3, 5].map((offset) =>
    Number.parseInt(hexColor.slice(offset, offset + 2), 16) / 255,
  );
  const linearChannels = channels.map((channel) =>
    channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4,
  );

  return (
    0.2126 * (linearChannels[0] ?? 0) +
    0.7152 * (linearChannels[1] ?? 0) +
    0.0722 * (linearChannels[2] ?? 0)
  );
};

const contrastRatio = (first: string, second: string): number => {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);
  return (lighter + 0.05) / (darker + 0.05);
};

describe('responsive and accessible application styling', () => {
  it('defines the exact shared palette and a desktop chrome height in the 40px to 56px range', () => {
    expect(readHexCustomProperty('color-canvas')).toBe('#050302');
    expect(readHexCustomProperty('color-surface-raised')).toBe('#120a06');
    // The theme is neutral: no orange accents.
    expect(readHexCustomProperty('color-accent')).toBe('#d9d3c7');
    expect(stylesheet).not.toMatch(/#ff5a1f|255 90 31|#ff8a4c/i);
    expect(readHexCustomProperty('color-text')).toBe('#f5f1e8');

    const chromeHeight = stylesheet.match(
      /\.portfolio-chrome\s*\{[^}]*height:\s*(\d+)px;/s,
    )?.[1];
    expect(chromeHeight).toBeDefined();
    expect(Number(chromeHeight)).toBeGreaterThanOrEqual(40);
    expect(Number(chromeHeight)).toBeLessThanOrEqual(56);
    expect(stylesheet).toMatch(
      /\.portfolio-chrome\s*\{[^}]*font-family:[^}]*ui-monospace/s,
    );
    expect(stylesheet).toMatch(
      /\.portfolio-chrome__control\[aria-pressed="true"\]\s*\{[^}]*color:\s*var\(--color-accent\);/s,
    );
  });

  it('defines desktop, mobile, short-viewport, and reduced-motion layouts', () => {
    expect(stylesheet).toContain('@media (min-width: 64.001rem)');
    expect(stylesheet).toContain(
      '@media (max-width: 40rem), (max-height: 32rem)',
    );
    expect(stylesheet).toContain('@media (prefers-reduced-motion: reduce)');
  });

  it('uses near-black diagonal desktop gutters around the scene frame', () => {
    const desktopFrameStart = stylesheet.indexOf('@media (min-width: 64rem)');
    const desktopFrameEnd = stylesheet.indexOf('@media (max-width: 39.999rem)');
    const desktopFrameStyles = stylesheet.slice(desktopFrameStart, desktopFrameEnd);

    expect(desktopFrameStart).toBeGreaterThanOrEqual(0);
    expect(desktopFrameEnd).toBeGreaterThan(desktopFrameStart);
    expect(desktopFrameStyles).toMatch(
      /\.app-shell__scene-frame\s*\{[^}]*background-color:\s*var\(--color-canvas\);/s,
    );
    expect(desktopFrameStyles).toMatch(
      /background-image:\s*repeating-linear-gradient\(\s*135deg,/s,
    );
  });

  it('contains mobile overflow and preserves 44px chrome hit areas', () => {
    expect(stylesheet).toMatch(/html\s*\{[^}]*max-width:\s*100%;[^}]*overflow-x:\s*hidden;/s);
    expect(stylesheet).toMatch(/body\s*\{[^}]*max-width:\s*100%;[^}]*overflow:\s*hidden;/s);
    expect(stylesheet).toMatch(/#root\s*\{[^}]*max-width:\s*100%;[^}]*overflow:\s*hidden;/s);

    const mobileChromeStart = stylesheet.indexOf('@media (max-width: 39.999rem)');
    const mobileChromeEnd = stylesheet.indexOf('.basement-canvas', mobileChromeStart);
    const mobileChromeStyles = stylesheet.slice(mobileChromeStart, mobileChromeEnd);

    expect(mobileChromeStart).toBeGreaterThanOrEqual(0);
    expect(mobileChromeEnd).toBeGreaterThan(mobileChromeStart);
    expect(mobileChromeStyles).toMatch(
      /\.portfolio-chrome\s*\{[^}]*overflow:\s*hidden;/s,
    );
    expect(mobileChromeStyles).toMatch(
      /\.portfolio-chrome__navigation\s*\{[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;/s,
    );
    expect(mobileChromeStyles).toMatch(
      /\.portfolio-chrome__control\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px;/s,
    );
  });

  it('keeps in-scene content scrollable and closable by clicking around it', () => {
    expect(stylesheet).toMatch(
      /\.in-scene-content-surface__scroll-region\s*\{[^}]*overflow:\s*auto;/s,
    );
    expect(stylesheet).toMatch(
      /\.in-scene-content-layer\s*\{[^}]*cursor:\s*pointer;[^}]*pointer-events:\s*auto;/s,
    );
    expect(stylesheet).not.toMatch(/\.in-scene-content-surface__back\s*\{|\.scene-transition-back\s*\{/);
  });

  it('renders basketball as a projected interaction layer over the storeroom', () => {
    expect(stylesheet).toMatch(
      /\.basketball-room-layer\s*\{[^}]*position:\s*absolute;[^}]*pointer-events:\s*none;/s,
    );
    expect(stylesheet).toMatch(
      /\.basketball-room-layer__backdrop\s*\{[^}]*position:\s*absolute;[^}]*pointer-events:\s*auto;/s,
    );
    expect(stylesheet).not.toMatch(/\.basketball-room-layer__back\s*\{/);
    expect(stylesheet).not.toContain('.experience-dialog');
  });

  it('uses a focus indicator with at least 3:1 contrast against its guard color', () => {
    const focusColor = readHexCustomProperty('color-focus');
    const guardColor = readHexCustomProperty('color-focus-guard');

    expect(contrastRatio(focusColor, guardColor)).toBeGreaterThanOrEqual(3);
    expect(stylesheet).toMatch(/:focus-visible\s*\{[^}]*outline:\s*3px\s+solid/s);
  });
});

import { expect, test, type Locator, type Page } from '@playwright/test';

type ViewportFixture = Readonly<{
  height: number;
  name: string;
  width: number;
}>;

type ElementBounds = Readonly<{
  height: number;
  width: number;
  x: number;
  y: number;
}>;

const VIEWPORTS: readonly ViewportFixture[] = [
  { name: 'desktop-1917x975', width: 1917, height: 975 },
  { name: 'mobile-390x844', width: 390, height: 844 },
];

const BOUNDS_TOLERANCE = 1;

const getBounds = async (locator: Locator, label: string): Promise<ElementBounds> => {
  const bounds = await locator.boundingBox();

  expect(bounds, `${label} must have measurable browser bounds`).not.toBeNull();
  return bounds as ElementBounds;
};

const expectContainedBy = (
  inner: ElementBounds,
  outer: ElementBounds,
  label: string,
): void => {
  expect(inner.x, `${label} left edge`).toBeGreaterThanOrEqual(
    outer.x - BOUNDS_TOLERANCE,
  );
  expect(inner.y, `${label} top edge`).toBeGreaterThanOrEqual(
    outer.y - BOUNDS_TOLERANCE,
  );
  expect(inner.x + inner.width, `${label} right edge`).toBeLessThanOrEqual(
    outer.x + outer.width + BOUNDS_TOLERANCE,
  );
  expect(inner.y + inner.height, `${label} bottom edge`).toBeLessThanOrEqual(
    outer.y + outer.height + BOUNDS_TOLERANCE,
  );
};

const expectNoPageHorizontalOverflow = async (page: Page): Promise<void> => {
  const widths = await page.evaluate(() => {
    const browser = globalThis as unknown as {
      document: {
        body: { scrollWidth: number };
        documentElement: { scrollWidth: number };
      };
      innerWidth: number;
    };

    return {
      body: browser.document.body.scrollWidth,
      document: browser.document.documentElement.scrollWidth,
      viewport: browser.innerWidth,
    };
  });

  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  expect(widths.body).toBeLessThanOrEqual(widths.viewport);
};

const expectShellGeometry = async (
  page: Page,
  viewport: ViewportFixture,
): Promise<void> => {
  const chrome = page.locator('.portfolio-chrome');
  const sceneFrame = page.locator('.app-shell__scene-frame');
  const sceneViewport = page.locator('.basement-canvas__viewport');
  const chromeBounds = await getBounds(chrome, 'portfolio chrome');
  const frameBounds = await getBounds(sceneFrame, 'scene frame');
  const viewportBounds = await getBounds(sceneViewport, 'scene viewport');

  expect(chromeBounds.x).toBeCloseTo(0, 0);
  expect(chromeBounds.y).toBeCloseTo(0, 0);
  expect(chromeBounds.width).toBeCloseTo(viewport.width, 0);

  if (viewport.width >= 1024) {
    expect(chromeBounds.height).toBeGreaterThanOrEqual(40);
    expect(chromeBounds.height).toBeLessThanOrEqual(56);
  } else {
    expect(chromeBounds.height).toBeGreaterThanOrEqual(96);
  }

  expect(frameBounds.x).toBeCloseTo(0, 0);
  expect(frameBounds.y).toBeCloseTo(chromeBounds.height, 0);
  expect(frameBounds.width).toBeCloseTo(viewport.width, 0);
  expect(frameBounds.y + frameBounds.height).toBeCloseTo(viewport.height, 0);
  expectContainedBy(viewportBounds, frameBounds, 'aspect-fitted scene viewport');

  const controls = page.locator('.portfolio-chrome__control');
  await expect(controls).toHaveCount(4);
  if (viewport.width < 640) {
    for (let index = 0; index < await controls.count(); index += 1) {
      const controlBounds = await getBounds(
        controls.nth(index),
        `chrome control ${index + 1}`,
      );
      expect(controlBounds.width).toBeGreaterThanOrEqual(44);
      expect(controlBounds.height).toBeGreaterThanOrEqual(44);
    }
  }

  await expectNoPageHorizontalOverflow(page);
};

const expectVisibleKeyboardFocus = async (locator: Locator): Promise<void> => {
  await expect(locator).toBeFocused();
  const focusStyle = await locator.evaluate((element) => {
    const browser = globalThis as unknown as {
      getComputedStyle: (target: unknown) => {
        outlineColor: string;
        outlineStyle: string;
        outlineWidth: string;
      };
    };
    const style = browser.getComputedStyle(element);
    return {
      outlineColor: style.outlineColor,
      outlineStyle: style.outlineStyle,
      outlineWidth: Number.parseFloat(style.outlineWidth),
    };
  });

  expect(focusStyle.outlineStyle).not.toBe('none');
  expect(focusStyle.outlineWidth).toBeGreaterThanOrEqual(3);
  // The outline color can still be transitioning right after focus moves.
  await expect
    .poll(() => locator.evaluate((element) => (
      globalThis as unknown as {
        getComputedStyle: (target: unknown) => { outlineColor: string };
      }
    ).getComputedStyle(element).outlineColor))
    .toBe('rgb(255, 255, 255)');
};

const expectTerminalGeometry = async (page: Page): Promise<void> => {
  const terminalLayer = page.locator('.arcade-terminal-layer');
  const terminal = page.getByRole('region', {
    name: 'User-created arcade games',
  });
  const viewportSize = page.viewportSize();
  expect(viewportSize).not.toBeNull();
  const viewportBounds = { x: 0, y: 0, width: viewportSize!.width, height: viewportSize!.height };

  const layerBounds = await getBounds(terminalLayer, 'arcade full-screen layer');
  const terminalBounds = await getBounds(terminal, 'arcade cabinet');

  expectContainedBy(layerBounds, viewportBounds, 'full-screen arcade layer');
  expect(layerBounds.width).toBeCloseTo(viewportBounds.width, 0);
  expect(layerBounds.height).toBeCloseTo(viewportBounds.height, 0);
  expectContainedBy(terminalBounds, layerBounds, 'arcade cabinet');
  expect(terminalBounds.width / terminalBounds.height).toBeCloseTo(1672 / 941, 1);
  await expect(page.getByRole('button', { name: 'Back to room' })).toHaveCount(0);

  await expectNoPageHorizontalOverflow(page);
};
test.describe('reference-aligned room and arcade visuals', () => {
  test.describe.configure({ mode: 'serial' });

  for (const viewport of VIEWPORTS) {
    test(`${viewport.name} base room and arcade-focused flow`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto('/');
      // Use the implementation's transform-synchronized static poster for
      // deterministic visual comparison; WebGL itself remains interaction-tested.
      await page.addStyleTag({
        content: '.basement-canvas__viewport canvas { visibility: hidden !important; }',
      });

      const scene = page.getByRole('main', {
        name: 'Interactive basement scene',
      });
      const sceneImage = page.getByRole('img', {
        name: 'Warm industrial basement room with an arcade cabinet, basketball hoop, computer desk, seated person, dog, and chess table.',
      });
      await expect(scene).toBeVisible();
      await expect(sceneImage).toBeVisible();
      await expect(page.locator('.hotspot-overlay')).toBeVisible();
      // Settle the demand-rendered canvas after its asynchronous texture mount.
      await page.setViewportSize({
        width: viewport.width - 1,
        height: viewport.height,
      });
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.waitForTimeout(750);
      await expectShellGeometry(page, viewport);

      // Every rendered region is deterministic; no screenshot mask is necessary.
      await expect(page).toHaveScreenshot(`${viewport.name}-base-room.png`, { timeout: 20_000 });

      await page.keyboard.press('Tab');
      const aboutControl = page.getByRole('button', {
        name: 'Meet the portfolio owner',
      }).first();
      await expectVisibleKeyboardFocus(aboutControl);

      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      const arcadeControl = page.locator(
        '.portfolio-chrome__control[data-hotspot-id="arcade"]',
      );
      await expectVisibleKeyboardFocus(arcadeControl);
      await page.keyboard.press('Enter');

      const terminal = page.getByRole('region', {
        name: 'User-created arcade games',
      });
      await expect(terminal).toBeVisible();
      await expect(arcadeControl).toHaveAttribute('aria-pressed', 'true');
      await expectTerminalGeometry(page);
      await expect(page).toHaveScreenshot(`${viewport.name}-arcade-focused.png`, { timeout: 20_000 });

      // Clicking outside the cabinet returns to the room.
      await page.mouse.click(4, 4);

      await expect(terminal).toBeHidden();
      await expect(arcadeControl).toHaveAttribute('aria-pressed', 'false');
      await expect(scene).toBeVisible();
      await expect(
        page.locator('.hotspot-overlay__button[data-hotspot-id="arcade"]'),
      ).toBeFocused();
      await expectShellGeometry(page, viewport);
    });
  }
});

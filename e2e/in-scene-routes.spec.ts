import { expect, test, type Locator, type Page } from '@playwright/test';

type InputMode = 'cursor' | 'finger';

type RouteFixture = Readonly<{
  path: '/me' | '/computer' | '/projects' | '/resume' | '/games' | '/basketball';
  regionName: string;
}>;

const routeFixtures: readonly RouteFixture[] = [
  { path: '/me', regionName: 'About and Skills' },
  { path: '/computer', regionName: 'Computer' },
  { path: '/projects', regionName: 'Projects' },
  { path: '/resume', regionName: 'Resume' },
  { path: '/games', regionName: 'User-created arcade games' },
  { path: '/basketball', regionName: 'Basketball' },
];

const sceneName = 'Interactive basement scene';
// Arcade and CRT computer screens are full-screen overlays above the scene.
const FULL_SCREEN_REGIONS = new Set(['User-created arcade games', 'Computer', 'Projects', 'Resume']);
const ballName = 'Basketball: lift and flick it up to shoot';

const readBallPosition = async (ball: Locator): Promise<{ x: number; y: number }> =>
  ball.evaluate((element) => ({
    x: Number(element.getAttribute('data-scene-x')),
    y: Number(element.getAttribute('data-scene-y')),
  }));

/** Viewport position just above the painted rim, read from the basketball layer. */
const readDropPoint = async (page: Page): Promise<{ x: number; y: number }> => {
  const layer = page.locator('.basketball-room-layer');
  const box = await layer.boundingBox();
  expect(box).not.toBeNull();
  const rim = await layer.evaluate((element) => ({
    x: Number(element.getAttribute('data-rim-x')),
    y: Number(element.getAttribute('data-rim-y')),
  }));
  return { x: box!.x + rim.x, y: box!.y + rim.y };
};
const expectPersistentNonModalScene = async (
  page: Page,
  regionName: string,
): Promise<void> => {
  const scene = page.getByRole('main', { name: sceneName });
  const region = page.getByRole('region', { name: regionName });

  await expect(scene).toBeVisible();
  await expect(region).toBeVisible();
  // The arcade cabinet is a full-screen overlay; every other experience stays inside the scene.
  if (!FULL_SCREEN_REGIONS.has(regionName)) {
    expect(await region.evaluate((element) => element.closest('main')?.getAttribute('aria-label')))
      .toBe(sceneName);
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.basement-canvas')).toHaveCount(1);
  await expect(page.locator('.basketball-dialog')).toHaveCount(0);
};

const dragBallWithCursor = async (
  page: Page,
  ball: Locator,
  target: { x: number; y: number },
): Promise<void> => {
  const bounds = await ball.boundingBox();
  expect(bounds).not.toBeNull();
  const start = {
    x: bounds!.x + bounds!.width / 2,
    y: bounds!.y + bounds!.height / 2,
  };

  const startX = await ball.getAttribute('data-scene-x');
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 12 });
  await expect(ball).toHaveAttribute('data-ball-mode', 'held');
  expect(await ball.getAttribute('data-scene-x')).toBe(startX);
  await page.waitForTimeout(250);
  await page.mouse.move(target.x, target.y);
  await page.mouse.up();
};

const dragBallWithFinger = async (
  ball: Locator,
  target: { x: number; y: number },
): Promise<void> => {
  const bounds = await ball.boundingBox();
  expect(bounds).not.toBeNull();
  const start = {
    x: bounds!.x + bounds!.width / 2,
    y: bounds!.y + bounds!.height / 2,
  };
  const pointer = {
    pointerId: 7,
    pointerType: 'touch',
    isPrimary: true,
    button: 0,
  };

  // Synthetic pointer events do not register an active browser pointer, so
  // supply the capture no-ops while exercising React's touch-pointer path.
  await ball.evaluate((element) => {
    element.setPointerCapture = () => undefined;
    element.hasPointerCapture = () => false;
    element.releasePointerCapture = () => undefined;
  });
  await ball.dispatchEvent('pointerdown', {
    ...pointer,
    buttons: 1,
    clientX: start.x,
    clientY: start.y,
  });
  for (const progress of [0.35, 0.7, 1]) {
    await ball.dispatchEvent('pointermove', {
      ...pointer,
      buttons: 1,
      clientX: start.x + (target.x - start.x) * progress,
      clientY: start.y + (target.y - start.y) * progress,
    });
  }
  await expect(ball).toHaveAttribute('data-ball-mode', 'held');
  await new Promise((resolve) => setTimeout(resolve, 250));
  await ball.dispatchEvent('pointermove', {
    ...pointer,
    buttons: 1,
    clientX: target.x,
    clientY: target.y,
  });
  await ball.dispatchEvent('pointerup', {
    ...pointer,
    buttons: 0,
    clientX: target.x,
    clientY: target.y,
  });
};
const verifyDirectRoutes = (): void => {
  for (const { path, regionName } of routeFixtures) {
    test(`direct ${path} remains in the storeroom without a popup`, async ({ page }) => {
      const popups: Page[] = [];
      page.on('popup', (popup) => popups.push(popup));

      await page.goto(path);
      await expectPersistentNonModalScene(page, regionName);
      await expect(page).toHaveURL(new RegExp(`${path.replace('/', '\\/')}$`));

      if (path === '/games') {
        await expect(page.locator('.arcade-terminal-layer')).toBeVisible();
        await expect(page.getByRole('region', { name: regionName })).toHaveClass(
          /arcade-terminal-surface/,
        );
      }
      if (path === '/basketball') {
        await expect(page.locator('.basketball-room-layer')).toBeVisible();
        await expect(page.getByRole('button', { name: ballName })).toBeVisible();
      }

      if (path === '/games' || FULL_SCREEN_REGIONS.has(regionName)) {
        // No Back button: clicking outside the cabinet or monitor returns to the room.
        await expect(page.getByRole('button', { name: 'Back to room' })).toHaveCount(0);
        await page.mouse.click(4, 4);
      } else if (path === '/basketball') {
        // Basketball has no Back button; clicking the room around the ball leaves it.
        await expect(page.getByRole('button', { name: 'Back to room' })).toHaveCount(0);
        await page.mouse.click(40, 200);
      } else {
        await page.getByRole('button', { name: 'Back to room' }).click();
      }

      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole('region', { name: regionName })).toHaveCount(0);
      await expect(page.getByRole('main', { name: sceneName })).toBeVisible();
      expect(popups).toHaveLength(0);
    });
  }
};

const verifyBasketballThrowAndCleanup = (mode: InputMode): void => {
  test(`${mode} throw launches the room ball and route cleanup creates a fresh session`, async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    const popups: Page[] = [];
    page.on('pageerror', (error) => pageErrors.push(error));
    page.on('popup', (popup) => popups.push(popup));

    await page.goto('/basketball');
    await expectPersistentNonModalScene(page, 'Basketball');

    const ball = page.getByRole('button', { name: ballName });
    await expect(ball).toBeVisible();
    await expect(ball).toBeFocused();
    await expect(page.getByRole('button', { name: 'Back to room' })).toHaveCount(0);
    const timer = page.getByRole('timer', { name: 'Time left' });
    await expect(timer).toHaveText('0:28');
    const launch = await readBallPosition(ball);
    const target = await readDropPoint(page);

    // Carrying the ball to the hoop is not possible: it only moves vertically,
    // and letting go without a flick puts it back without scoring.
    if (mode === 'cursor') {
      await dragBallWithCursor(page, ball, target);
    } else {
      await dragBallWithFinger(ball, target);
    }

    await expect(ball).toHaveAttribute('data-ball-mode', 'resting');
    await expect(page.locator('.basketball-ball-interaction__score')).toHaveText('Score: 0');
    const afterDrag = await readBallPosition(ball);
    expect(afterDrag.x).toBeCloseTo(launch.x, 3);
    expect(afterDrag.y).toBeCloseTo(launch.y, 3);

    // A clean keyboard shot follows the arc into the hoop.
    await ball.focus();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await expect(page.locator('.basketball-ball-interaction__score')).toHaveText('Score: 1');
    await expect(ball).toHaveAttribute('data-ball-mode', 'resting');
    // Touching the ball started the 28 second clock.
    await expect(timer).toHaveAttribute('data-round-phase', 'playing');
    await expect(timer).not.toHaveText('0:28', { timeout: 3_000 });
    await expect(page.getByRole('region', { name: 'Basketball' }).getByRole('button')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('region', { name: 'Basketball' })).toHaveCount(0);
    await expect(page.locator('.basketball-room-layer')).toHaveCount(0);
    await expect(page.getByRole('main', { name: sceneName })).toBeVisible();

    await page.locator(
      '.portfolio-chrome__control[data-hotspot-id="basketball"]',
    ).click();
    const reopenedBall = page.getByRole('button', { name: ballName });
    await expect(reopenedBall).toBeVisible();
    await expect(page.locator('.basketball-ball-interaction__score')).toHaveText('Score: 0');
    await expect(page.getByRole('timer', { name: 'Time left' })).toHaveText('0:28');
    const reopened = await readBallPosition(reopenedBall);
    expect(reopened.x).toBeCloseTo(launch.x, 3);
    expect(reopened.y).toBeCloseTo(launch.y, 3);
    expect(pageErrors).toHaveLength(0);
    expect(popups).toHaveLength(0);
  });
};

const verifyBrowserHistory = (): void => {
  test('browser Back restores the room after canonical games activation without duplicate entries', async ({ page }) => {
    await page.goto('/');
    await page.locator(
      '.portfolio-chrome__control[data-hotspot-id="arcade"]',
    ).click();
    await expect(page).toHaveURL(/\/games$/);
    await expectPersistentNonModalScene(page, 'User-created arcade games');
    await expect(page.locator('.arcade-terminal-layer')).toBeVisible();

    await page.goBack();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('region', {
      name: 'User-created arcade games',
    })).toHaveCount(0);
    await expect(page.getByRole('main', { name: sceneName })).toBeVisible();
  });
};

const verifyEscapeFromGames = (): void => {
  test('Escape closes the games route and restores the preceding room state', async ({ page }) => {
    await page.goto('/');
    await page.locator(
      '.portfolio-chrome__control[data-hotspot-id="arcade"]',
    ).click();
    await expect(page).toHaveURL(/\/games$/);
    await expectPersistentNonModalScene(page, 'User-created arcade games');

    await page.keyboard.press('Escape');

    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.arcade-terminal-layer')).toHaveCount(0);
    await expect(page.getByRole('main', { name: sceneName })).toBeVisible();
  });
};

const verifyComputerRoutes = (): void => {
  test('CRT desktop opens apps on their own routes and browser Back steps out', async ({ page }) => {
    await page.goto('/');
    await page.locator('.portfolio-chrome__control[data-hotspot-id="desk-computer"]').click();
    await expect(page).toHaveURL(/\/computer$/);
    await expect(page.locator('.computer-layer')).toBeVisible();

    await page.getByRole('button', { name: 'Projects', exact: true }).click();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.getByRole('region', { name: 'Projects' })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/computer$/);
    await expect(page.getByRole('region', { name: 'Computer' })).toBeVisible();

    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    await expect(page).toHaveURL(/\/resume$/);
    await page.mouse.click(4, 4);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.computer-layer')).toHaveCount(0);
  });
};

test.describe('desktop in-scene routes', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  verifyDirectRoutes();
  verifyBrowserHistory();
  verifyComputerRoutes();
  verifyEscapeFromGames();
  verifyBasketballThrowAndCleanup('cursor');
});

test.describe('touch in-scene routes', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  verifyDirectRoutes();
  verifyBrowserHistory();
  verifyComputerRoutes();
  verifyEscapeFromGames();
  verifyBasketballThrowAndCleanup('finger');
});

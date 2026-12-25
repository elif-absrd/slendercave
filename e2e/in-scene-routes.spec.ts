import { expect, test, type Locator, type Page } from '@playwright/test';

type InputMode = 'cursor' | 'finger';

type RouteFixture = Readonly<{
  path: '/me' | '/computer' | '/projects' | '/projects/cloudarmour' | '/resume' | '/games' | '/basketball';
  regionName: string;
}>;

const routeFixtures: readonly RouteFixture[] = [
  { path: '/me', regionName: 'About and Skills' },
  { path: '/computer', regionName: 'Computer' },
  { path: '/projects', regionName: 'Projects' },
  { path: '/projects/cloudarmour', regionName: 'Projects' },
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
        // Panels have no Back button; tapping the room just above the panel closes it.
        await expect(page.getByRole('button', { name: 'Back to room' })).toHaveCount(0);
        const backdrop = await page.getByTestId('in-scene-backdrop').boundingBox();
        if (backdrop === null) throw new Error('Expected the in-scene backdrop to be visible.');
        await page.mouse.click(backdrop.x + backdrop.width / 2, backdrop.y + 6);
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

    // Each project has its own page; browser Back returns to the list.
    await page.getByRole('button', { name: /CloudArmour/ }).click();
    await expect(page).toHaveURL(/\/projects\/cloudarmour$/);
    await expect(page.getByRole('article', { name: 'CloudArmour' })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.getByRole('list', { name: 'Project list' })).toBeVisible();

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

const verifySnake = (mode: InputMode): void => {
  test(`${mode} plays Snake inside the cabinet and keeps the best score`, async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (error) => pageErrors.push(error));

    await page.goto('/games');
    await page.evaluate(() => {
      (globalThis as unknown as { localStorage: Storage }).localStorage.setItem(
        'basement.highscore.snake',
        '5',
      );
    });
    await page.reload();
    await expect(page.getByText('Best: 5')).toBeVisible();

    if (mode === 'cursor') {
      // Keyboard only: Enter plays the highlighted first game.
      await expect(page.getByRole('heading', { name: 'User-created arcade games' })).toBeFocused();
      await page.keyboard.press('Enter');
    } else {
      await page.getByRole('button', { name: 'Snake', exact: true }).tap();
    }
    await expect(page).toHaveURL(/\/games\/snake$/);
    const board = page.getByRole('application', { name: 'Snake game board' });
    await expect(board).toBeFocused();
    await expect(page.getByTestId('arcade-game-best')).toHaveText('Best 5');
    await expect(page.locator('.arcade-game__canvas')).toBeVisible();

    // Start, then leave the snake to run into the wall.
    if (mode === 'cursor') {
      await page.keyboard.press('Space');
    } else {
      await board.tap();
    }
    await expect(page.locator('.arcade-game__stage')).toHaveAttribute('data-phase', 'playing');
    await expect(page.getByText(/^Game over · Score \d+$/)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Press Space or tap to play again')).toBeVisible();

    // Esc goes back to the list, and clicking outside the cabinet leaves the arcade.
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/games$/);
    await expect(page.getByRole('list', { name: 'User-created games' })).toBeVisible();
    await page.getByRole('button', { name: 'Snake', exact: true }).click();
    await expect(page).toHaveURL(/\/games\/snake$/);
    await page.mouse.click(4, 4);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.arcade-terminal-layer')).toHaveCount(0);
    expect(pageErrors).toHaveLength(0);
  });
};

const verifyBreakoutAndBat = (mode: InputMode): void => {
  test(`${mode} plays Breakout and Basement Bat inside the cabinet`, async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (error) => pageErrors.push(error));
    const stage = page.locator('.arcade-game__stage');
    const press = async (board: Locator) => {
      if (mode === 'cursor') {
        await page.keyboard.press('Space');
      } else {
        await board.tap();
      }
    };

    await page.goto('/games');
    if (mode === 'cursor') {
      // Keyboard only: Down moves the highlight, Enter plays.
      await expect(page.getByRole('heading', { name: 'User-created arcade games' })).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(page.getByRole('button', { name: 'Breakout', exact: true })).toHaveAttribute(
        'aria-current',
        'true',
      );
      await page.keyboard.press('Enter');
    } else {
      await page.getByRole('button', { name: 'Breakout', exact: true }).tap();
    }
    await expect(page).toHaveURL(/\/games\/breakout$/);
    const breakout = page.getByRole('application', { name: 'Breakout game board' });
    await expect(breakout).toBeFocused();
    await expect(breakout).toHaveAttribute('data-lives', '3');
    await press(breakout);
    await expect(stage).toHaveAttribute('data-phase', 'playing');
    await expect(breakout).toHaveAttribute('data-ball', 'moving');

    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/games$/);
    await page.getByRole('button', { name: 'Basement Bat', exact: true }).click();
    await expect(page).toHaveURL(/\/games\/basement-bat$/);
    const bat = page.getByRole('application', { name: 'Basement Bat game board' });
    await expect(bat).toBeFocused();
    await press(bat);
    await expect(stage).toHaveAttribute('data-phase', 'playing');
    // Without more flaps the bat drops to the floor.
    await expect(page.getByText('Game over · Score 0')).toBeVisible({ timeout: 10_000 });

    await page.mouse.click(4, 4);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.arcade-terminal-layer')).toHaveCount(0);
    expect(pageErrors).toHaveLength(0);
  });
};

const verifyBackToHomeHint = (): void => {
  for (const path of ['/games', '/games/snake', '/computer', '/me', '/basketball']) {
    test(`hovering outside ${path} shows [Back to Home] and clicking goes home`, async ({ page }) => {
      await page.goto(path);
      const hint = page.getByTestId('back-to-home-hint');
      await expect(hint).toHaveAttribute('data-visible', 'false');
      await expect(page).toHaveURL(new RegExp(`${path.replace(/\//g, '\\/')}$`));

      // The left edge of the screen is outside every experience.
      await page.mouse.move(12, 400);
      await page.mouse.move(14, 402);
      await expect(hint).toHaveAttribute('data-visible', 'true');
      await expect(hint).toHaveText('[Back to Home]');
      await expect(hint).toHaveCSS('font-family', /Montserrat/);
      await expect(hint).toHaveCSS('opacity', '1');

      await page.mouse.click(14, 402);
      await expect(page).toHaveURL(/\/$/);
      await expect(hint).toHaveCount(0);
    });
  }
};

test.describe('desktop in-scene routes', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  verifyDirectRoutes();
  verifyBrowserHistory();
  verifyComputerRoutes();
  verifyEscapeFromGames();
  verifyBasketballThrowAndCleanup('cursor');
  verifySnake('cursor');
  verifyBreakoutAndBat('cursor');
  verifyBackToHomeHint();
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
  verifySnake('finger');
  verifyBreakoutAndBat('finger');
});

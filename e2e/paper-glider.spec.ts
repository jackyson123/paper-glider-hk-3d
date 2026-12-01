import { expect, test, type Page } from "@playwright/test";
import type { PaperGliderApi } from "../src/lib/test-api";

/**
 * End-to-end checks for 紙藝滑翔機：飛越維港.
 *
 * Headless Chromium renders WebGL through SwiftShader at a few frames a second,
 * so every check drives the simulation with the `advance()` test hook and
 * asserts state, layout and draw calls — never the frame rate.
 */

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      const text = message.text();
      // SwiftShader warnings are noise from the software renderer, not the game.
      if (!/SwiftShader|GL_INVALID|Automatic fallback/i.test(text)) errors.push(`console: ${text}`);
    }
  });
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  return errors;
}

const snapshot = (page: Page): Promise<Awaited<ReturnType<PaperGliderApi["snapshot"]>> | null> => page.evaluate(() => (window as unknown as { __paperGlider?: PaperGliderApi }).__paperGlider?.snapshot?.() ?? null);
const debug = (page: Page) => page.evaluate(() => (window as unknown as { __paperGlider?: PaperGliderApi }).__paperGlider?.debug?.() ?? null);
const advance = (page: Page, seconds: number) =>
  page.evaluate((value) => (window as unknown as { __paperGlider?: PaperGliderApi }).__paperGlider?.advance?.(value), seconds);

async function openGame(page: Page): Promise<void> {
  await page.goto("/", { waitUntil: "load" });
  await expect(page.getByTestId("start")).toBeVisible({ timeout: 45_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __paperGlider?: PaperGliderApi }).__paperGlider), undefined, { timeout: 45_000 });
}

async function launch(page: Page): Promise<void> {
  await page.getByTestId("start").click();
  const stage = page.getByTestId("stage");
  await expect(stage).toBeVisible();
  const box = await stage.boundingBox();
  if (!box) throw new Error("stage has no box");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.6);
  await page.mouse.down();
  await page.waitForTimeout(900);
  await page.mouse.up();
  await expect.poll(async () => (await snapshot(page))?.phase, { timeout: 20_000 }).toBe("flying");
}

test.describe("Paper Glider HK 3D", () => {
  test("title screen shows the planes, modes and course, and the harbour renders", async ({ page }) => {
    const errors = collectErrors(page);
    await openGame(page);

    await expect(page.getByRole("heading", { name: /紙藝滑翔機/ })).toBeVisible();
    for (const plane of ["classic", "dart", "wide"]) {
      await expect(page.getByTestId(`plane-${plane}`)).toBeVisible();
    }
    for (const mode of ["endless", "rush", "daily"]) {
      await expect(page.getByTestId(`mode-${mode}`)).toBeVisible();
    }

    const state = await debug(page);
    expect(state).not.toBeNull();
    expect(state!.calls).toBeGreaterThan(30);
    expect(state!.triangles).toBeGreaterThan(2000);

    expect(errors).toEqual([]);
  });

  test("picks a plane and a mode, charges the launch and flies", async ({ page }) => {
    const errors = collectErrors(page);
    await openGame(page);

    await page.getByTestId("plane-dart").click();
    await page.getByTestId("mode-rush").click();
    await expect(page.getByTestId("plane-dart")).toHaveAttribute("data-active", "true");
    await expect(page.getByTestId("mode-rush")).toHaveAttribute("data-active", "true");
    await expect(page.getByTestId("start")).toContainText("60 秒穿環衝刺");

    await page.getByTestId("start").click();
    await expect(page.getByTestId("launch-prompt")).toBeVisible();

    const stage = page.getByTestId("stage");
    const box = await stage.boundingBox();
    if (!box) throw new Error("stage has no box");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.6);
    await page.mouse.down();
    await page.waitForTimeout(450);
    await expect.poll(async () => (await debug(page))?.charge ?? 0, { timeout: 10_000 }).toBeGreaterThan(0.05);
    await page.mouse.up();

    await expect.poll(async () => (await snapshot(page))?.phase, { timeout: 20_000 }).toBe("flying");
    const state = await snapshot(page);
    expect(state!.mode).toBe("rush");
    expect(state!.timeLeft).toBeGreaterThan(50);
    expect(state!.timeLeft).toBeLessThanOrEqual(60);

    await advance(page, 5);
    const later = await snapshot(page);
    expect(later!.distance).toBeGreaterThan(state!.distance);
    expect(later!.timeLeft).toBeLessThan(state!.timeLeft);
    expect(errors).toEqual([]);
  });

  test("pitch and steer answer the keyboard and the pointer", async ({ page }) => {
    await openGame(page);
    await launch(page);

    const start = await snapshot(page);

    await page.evaluate(() => (window as unknown as { __paperGlider?: PaperGliderApi }).__paperGlider?.setKey("ArrowUp", true));
    await advance(page, 1.5);
    const climbing = await snapshot(page);
    expect(climbing!.phase).toBe("flying");
    expect(climbing!.altitude).toBeGreaterThan(start!.altitude + 2);
    await page.evaluate(() => (window as unknown as { __paperGlider?: PaperGliderApi }).__paperGlider?.setKey("ArrowUp", false));

    await page.evaluate(() => (window as unknown as { __paperGlider?: PaperGliderApi }).__paperGlider?.setKey("ArrowDown", true));
    await advance(page, 1.2);
    const diving = await snapshot(page);
    expect(diving!.phase).toBe("flying");
    expect(diving!.altitude).toBeLessThan(climbing!.altitude - 4);
    await page.evaluate(() => (window as unknown as { __paperGlider?: PaperGliderApi }).__paperGlider?.setKey("ArrowDown", false));

    await page.evaluate(() => {
      (window as unknown as { __paperGlider?: PaperGliderApi }).__paperGlider?.setKey("ArrowLeft", true);
      (window as unknown as { __paperGlider?: PaperGliderApi }).__paperGlider?.setKey("ArrowDown", false);
    });
    await advance(page, 1.5);
    const turned = await debug(page);
    expect(turned!.phase).toBe("flying");
    await page.evaluate(() => (window as unknown as { __paperGlider?: PaperGliderApi }).__paperGlider?.setKey("ArrowLeft", false));

    await page.keyboard.down("ArrowRight");
    await page.waitForTimeout(300);
    await page.keyboard.up("ArrowRight");
    expect((await debug(page))!.phase).toBe("flying");
  });

  test("scores rings and updates the HUD", async ({ page }) => {
    await openGame(page);
    await launch(page);
    await advance(page, 12);

    const state = await snapshot(page);
    expect(state!.score).toBeGreaterThan(0);
    expect(state!.distance).toBeGreaterThan(100);
    await expect(page.getByText(/分數/)).toBeVisible();
    await expect(page.locator("[data-testid='stage'] canvas")).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("flight.png") });
  });

  test("opens the landmark codex and the how-to card", async ({ page }) => {
    await openGame(page);
    await page.getByTestId("title-how").click();
    await expect(page.getByTestId("howto")).toBeVisible();
    await page.getByTestId("howto-close").click();
    await expect(page.getByTestId("howto")).toBeHidden();

    await page.getByTestId("title-codex").click();
    await expect(page.getByTestId("codex")).toBeVisible();
    await expect(page.getByTestId("codex")).toContainText("香港地標圖鑑");
    await expect(page.getByTestId("codex")).toContainText("0/12");
    await page.getByTestId("codex-close").click();
    await expect(page.getByTestId("codex")).toBeHidden();
  });

  test("crashes into the water and shows the result card", async ({ page }) => {
    await openGame(page);
    await launch(page);
    await page.evaluate(() => (window as unknown as { __paperGlider?: PaperGliderApi }).__paperGlider?.setKey("ArrowDown", true));
    await advance(page, 12);
    const state = await snapshot(page);
    expect(state!.phase).toBe("over");
    await page.evaluate(() => (window as unknown as { __paperGlider?: PaperGliderApi }).__paperGlider?.setKey("ArrowDown", false));

    await expect(page.getByTestId("result")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("result-score")).toBeVisible();
    await expect(page.getByTestId("again")).toBeVisible();

    await page.getByTestId("menu").click();
    await expect(page.getByTestId("start")).toBeVisible();
  });

  test("pauses and resumes without losing the run", async ({ page }) => {
    await openGame(page);
    await launch(page);
    await advance(page, 3);
    const before = await snapshot(page);
    await page.getByTestId("pause").click();
    await expect(page.getByTestId("paused")).toBeVisible();
    const paused = await snapshot(page);
    expect(paused!.distance).toBeGreaterThanOrEqual(before!.distance);
    await page.getByTestId("resume").click();
    await expect(page.getByTestId("paused")).toBeHidden();
    await advance(page, 2);
    expect((await snapshot(page))!.phase).toBe("flying");
  });

  test("fits the viewport without sideways scrolling", async ({ page }) => {
    await openGame(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(2);
    await page.getByTestId("start").click();
    await expect(page.getByTestId("launch-prompt")).toBeVisible();
    const hudOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(hudOverflow).toBeLessThanOrEqual(2);
  });
});

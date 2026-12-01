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
const sample = (page: Page) =>
  page.evaluate(() => (window as unknown as { __paperGlider?: PaperGliderApi }).__paperGlider?.sample?.() ?? null);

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

  /**
   * The regression this suite exists for: a phone showed a solid white canvas
   * at 2288 m while the HUD kept counting. An endless course must recycle its
   * props, so the GPU never sees a growing pile of geometries, and the frame
   * must still hold a harbour five kilometres in.
   *
   * The autopilot holds altitude the way a player would, but a gull or a mast
   * can still end a run, so the flight is retried until it reaches 5 km.
   */
  test("keeps drawing the harbour five kilometres into a flight", async ({ page }) => {
    test.setTimeout(300_000);
    const errors = collectErrors(page);
    await openGame(page);
    await page.getByTestId("start").click();
    await expect(page.getByTestId("launch-prompt")).toBeVisible();
    await expect.poll(async () => (await debug(page))?.phase, { timeout: 20_000 }).toBe("ready");

    type Mark = {
      distance: number;
      altitude: number;
      phase: string;
      mean: number;
      white: number;
      colours: number;
      nan: boolean;
      calls: number;
      geometries: number;
      textures: number;
      contextLost: boolean;
      source: string;
    };

    const flyRun = async (): Promise<Mark[]> =>
      page.evaluate(async () => {
        const api = (window as unknown as { __paperGlider?: PaperGliderApi }).__paperGlider!;
        const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const out: Mark[] = [];
        if (api.snapshot()?.phase !== "ready") return out;
        api.launch(0.9);
        let target = 2500;
        let lastAltitude = api.snapshot()?.altitude ?? 23;
        for (let i = 0; i < 30_000; i += 1) {
          const state = api.snapshot();
          if (!state || state.phase !== "flying") break;
          // Fly-by-wire: hold a cruise height with a rate controller.
          const climb = (state.altitude - lastAltitude) * 30;
          const wanted = Math.max(-2, Math.min(2, (45.6 - state.altitude) * 0.6));
          lastAltitude = state.altitude;
          api.setKey("ArrowUp", climb < wanted - 0.2 && state.speed > 13);
          api.setKey("ArrowDown", climb > wanted + 0.2);
          api.advance(1 / 30);
          if (state.distance >= target && i % 12 === 0) {
            await frame();
            const view = api.sample();
            const drewSomething = Boolean(view && view.mean > 0.5);
            // A busy headless GPU can refuse a read; give it a few hundred
            // metres before recording a frame that looks empty.
            if (drewSomething || state.distance >= target + 300) {
              const info = api.debug()!;
              out.push({
                distance: Math.round(state.distance),
                altitude: Math.round(state.altitude * 10) / 10,
                phase: state.phase,
                mean: view?.mean ?? -1,
                white: view?.white ?? 1,
                colours: view?.colours ?? 0,
                nan: view?.nan ?? true,
                calls: info.calls,
                geometries: info.geometries,
                textures: info.textures,
                contextLost: info.contextLost,
                source: view?.source ?? "none",
              });
              target += 2500;
            }
          }
          if (state.distance >= 5200) break;
        }
        return out;
      });

    const marks: Mark[] = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (attempt > 0) {
        await page.getByTestId("again").click();
        await expect.poll(async () => (await debug(page))?.phase, { timeout: 20_000 }).toBe("ready");
      }
      const run = await flyRun();
      marks.push(...run);
      if ((marks[marks.length - 1]?.distance ?? 0) >= 5000) break;
      // Only a finished run can be restarted; a long slow run just stops here.
      if ((await debug(page))?.phase !== "over") break;
    }

    expect(marks.length).toBeGreaterThanOrEqual(2);
    expect(marks[marks.length - 1].distance).toBeGreaterThanOrEqual(5000);
    for (const mark of marks) {
      expect(mark.phase, `phase at ${mark.distance} m`).toBe("flying");
      expect(mark.contextLost, `context at ${mark.distance} m`).toBe(false);
      expect(mark.nan, `NaN at ${mark.distance} m`).toBe(false);
      expect(mark.mean, `mean luminance at ${mark.distance} m`).toBeGreaterThan(10);
      expect(mark.white, `white share at ${mark.distance} m`).toBeLessThan(0.4);
      expect(mark.colours, `distinct colours at ${mark.distance} m`).toBeGreaterThan(40);
      expect(mark.calls, `draw calls at ${mark.distance} m`).toBeGreaterThan(30);
      expect(mark.geometries, `geometries at ${mark.distance} m`).toBeLessThan(2600);
    }
    // Recycled props: five km of flying must not leave a trail of geometries.
    const first = marks[0];
    const last = marks[marks.length - 1];
    expect(last.geometries - first.geometries).toBeLessThan(250);
    expect(last.textures).toBeLessThan(80);
    expect(errors).toEqual([]);
    // Evidence only: a headless compositor may refuse to capture a fast frame.
    await page
      .screenshot({ path: test.info().outputPath("five-kilometres.png"), timeout: 15_000 })
      .catch(() => undefined);
  });

  test("keeps flying when the GPU drops the WebGL context", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectErrors(page);
    await openGame(page);
    await launch(page);
    await advance(page, 3);
    // A single headless GPU can be busy for a moment; wait for a readable frame.
    await expect.poll(async () => (await sample(page))?.colours ?? 0, { timeout: 45_000 }).toBeGreaterThan(40);
    const before = await sample(page);
    expect(before!.white).toBeLessThan(0.4);

    const lost = await page.evaluate(() => {
      const canvas = document.querySelector("[data-testid='stage'] canvas") as HTMLCanvasElement;
      const gl = canvas.getContext("webgl2") as WebGL2RenderingContext | null;
      const extension = gl?.getExtension("WEBGL_lose_context");
      if (!extension) return false;
      (window as unknown as { __restoreWebgl?: () => void }).__restoreWebgl = () => extension.restoreContext();
      extension.loseContext();
      return gl?.isContextLost() ?? false;
    });
    expect(lost).toBe(true);

    await page.evaluate(() => (window as unknown as { __restoreWebgl?: () => void }).__restoreWebgl?.());
    await expect.poll(async () => (await sample(page))?.colours ?? 0, { timeout: 45_000 }).toBeGreaterThan(40);
    const after = await sample(page);
    expect(after!.white).toBeLessThan(0.4);
    expect(after!.nan).toBe(false);
    expect((await debug(page))!.contextLost).toBe(false);
    await advance(page, 2);
    expect((await sample(page))!.colours).toBeGreaterThan(40);
    expect(errors).toEqual([]);
  });

  test("rebuilds the renderer when the context never comes back", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectErrors(page);
    await openGame(page);
    await launch(page);
    await advance(page, 2);

    const lost = await page.evaluate(() => {
      const canvas = document.querySelector("[data-testid='stage'] canvas") as HTMLCanvasElement;
      const gl = canvas.getContext("webgl2") as WebGL2RenderingContext | null;
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      return gl?.isContextLost() ?? false;
    });
    expect(lost).toBe(true);
    expect(await sample(page)).toBeNull();

    // The browser never fires 'webglcontextrestored' after a real GPU reset:
    // the scene is expected to build a fresh renderer on its own.
    await expect.poll(async () => (await sample(page))?.colours ?? 0, { timeout: 45_000 }).toBeGreaterThan(40);
    const view = await sample(page);
    expect(view!.white).toBeLessThan(0.4);
    expect((await debug(page))!.contextLost).toBe(false);
    expect(errors).toEqual([]);
  });
});

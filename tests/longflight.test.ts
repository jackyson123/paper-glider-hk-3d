import { describe, expect, it } from "vitest";
import { RunEngine } from "../src/lib/game/engine";
import { TUNING } from "../src/lib/game/constants";

/**
 * An endless course must stay finite and bounded however far it is flown.
 * This walks the flight model past 6 km and checks the numbers the renderer
 * depends on: a NaN here becomes a broken camera on a long run, and unbounded
 * gate/obstacle lists are what eventually exhaust the phone's GPU.
 */

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Hold a cruise altitude with a rate controller, the way a player would. */
function autopilot(engine: RunEngine, target: number, step: number, lastY: number): number {
  const climb = (engine.flight.y - lastY) / step;
  const want = clamp((target - engine.flight.y) * 0.6, -3, 3);
  const pitch = clamp((want - climb) * 0.6, -1, 1);
  engine.input = {
    pitch: engine.flight.speed < 11 ? -0.4 : pitch,
    steer: 0,
    boost: false,
  };
  return engine.flight.y;
}

describe("long flight", () => {
  it("keeps every flight value finite past 6 km", () => {
    const engine = new RunEngine({ mode: "endless", planeId: "classic", seed: 20261201 });
    engine.launch(0.9);

    let peakGates = 0;
    let peakObstacles = 0;
    let peakThermals = 0;
    let peakMarks = 0;
    let lastY = engine.flight.y;

    const step = 1 / 60;
    for (let i = 0; i < 60 * 900 && engine.phase === "flying"; i += 1) {
      lastY = autopilot(engine, 45, step, lastY);
      engine.update(step);
      const world = engine.world();
      peakGates = Math.max(peakGates, world.gates.length);
      peakObstacles = Math.max(peakObstacles, world.obstacles.length);
      peakThermals = Math.max(peakThermals, world.thermals.length);
      peakMarks = Math.max(peakMarks, world.landmarks.length);
    }

    expect(engine.phase).toBe("flying");
    expect(engine.travel).toBeGreaterThan(6000);
    const snapshot = engine.snapshot();
    for (const value of [
      snapshot.distance,
      snapshot.score,
      snapshot.speed,
      snapshot.altitude,
      snapshot.boost,
      snapshot.thermal,
      engine.travel,
      engine.flight.x,
      engine.flight.y,
      engine.flight.pitch,
      engine.flight.bank,
    ]) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(snapshot.altitude).toBeLessThanOrEqual(TUNING.maxY);
    expect(Math.abs(engine.flight.x)).toBeLessThanOrEqual(TUNING.laneHalf);
    expect(snapshot.speed).toBeGreaterThanOrEqual(TUNING.speedMin);
    expect(snapshot.speed).toBeLessThanOrEqual(TUNING.speedMax);

    // The course is pruned, not accumulated.
    expect(peakGates).toBeLessThanOrEqual(30);
    expect(peakObstacles).toBeLessThanOrEqual(30);
    expect(peakThermals).toBeLessThanOrEqual(16);
    expect(peakMarks).toBeLessThanOrEqual(8);
  });

  it("unlocks the whole codex without the course losing shape", () => {
    const engine = new RunEngine({ mode: "endless", planeId: "classic", seed: 20261201 });
    engine.launch(0.9);
    const step = 1 / 60;
    let lastY = engine.flight.y;
    let peakUnlocked = 0;
    for (let i = 0; i < 60 * 900 && engine.phase === "flying"; i += 1) {
      lastY = autopilot(engine, 45, step, lastY);
      engine.update(step);
      peakUnlocked = Math.max(peakUnlocked, engine.unlocked.length);
    }

    expect(engine.travel).toBeGreaterThan(2000);
    expect(peakUnlocked).toBe(12);
    expect(new Set(engine.unlocked).size).toBe(engine.unlocked.length);
    expect(Number.isFinite(engine.travel)).toBe(true);
  });
});

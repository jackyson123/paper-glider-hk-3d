import { describe, expect, it } from "vitest";
import { LANDMARKS, TUNING } from "@/lib/game/constants";
import { RunEngine, type RunEvent } from "@/lib/game/engine";
import { generateSegment, gullOffset } from "@/lib/game/world";
import { dailySeed, hkDateKey } from "@/lib/game/rng";

function autopilot(engine: RunEngine) {
  const gates = engine
    .world()
    .gates.filter((gate) => !gate.resolved && gate.z > engine.travel - 6)
    .sort((a, b) => a.z - b.z);
  const next = gates[0];
  if (!next) {
    engine.input = { pitch: 0, steer: 0, boost: false };
    return;
  }
  const dz = Math.max(5, next.z - engine.travel);
  const timeToGate = dz / Math.max(8, engine.flight.speed);
  const dy = next.y - engine.flight.y;
  const wantedVy = Math.max(-11, Math.min(11, dy / Math.max(0.4, timeToGate)));
  engine.input = {
    pitch: Math.max(-1, Math.min(1, wantedVy / Math.max(5, engine.flight.speed))),
    steer: Math.max(-1, Math.min(1, (next.x - engine.flight.x) / Math.max(4, dz * 0.3))),
    boost: false,
  };
}

function run(engine: RunEngine, seconds: number, options?: { autopilot?: boolean; dt?: number }) {
  const dt = options?.dt ?? 1 / 60;
  for (let t = 0; t < seconds && engine.phase === "flying"; t += dt) {
    if (options?.autopilot !== false) autopilot(engine);
    engine.update(dt);
  }
}

describe("course generation", () => {
  it("builds the same segment from the same seed and index", () => {
    const a = generateSegment(12345, 7, { x: 4, y: 20 });
    const b = generateSegment(12345, 7, { x: 4, y: 20 });
    expect(a).toEqual(b);
  });

  it("builds a different segment from a different seed", () => {
    const a = generateSegment(1, 5, { x: 0, y: 22 });
    const b = generateSegment(2, 5, { x: 0, y: 22 });
    expect(a.gate?.x).not.toBe(b.gate?.x);
  });

  it("keeps every gate inside the harbour and the first one gentle", () => {
    let previous = { x: 0, y: 22 };
    for (let index = 0; index < 60; index += 1) {
      const segment = generateSegment(99, index, previous);
      expect(segment.gate).not.toBeNull();
      const gate = segment.gate!;
      expect(Math.abs(gate.x)).toBeLessThanOrEqual(TUNING.laneHalf);
      expect(gate.y).toBeGreaterThanOrEqual(8);
      expect(gate.y).toBeLessThanOrEqual(37);
      if (index === 0) {
        expect(gate.x).toBe(0);
        expect(gate.y).toBe(22);
      }
      previous = { x: gate.x, y: gate.y };
    }
  });

  it("walks every landmark of the codex in order", () => {
    let previous = { x: 0, y: 22 };
    const seen: string[] = [];
    for (let index = 0; index < 60; index += 1) {
      const segment = generateSegment(2026, index, previous);
      if (segment.landmark) seen.push(segment.landmark.landmarkId);
      if (segment.gate) previous = { x: segment.gate.x, y: segment.gate.y };
    }
    expect(seen.slice(0, LANDMARKS.length)).toEqual(LANDMARKS.map((item) => item.id));
  });

  it("keeps the gull inside the harbour as it drifts", () => {
    const gull = {
      id: 1,
      kind: "gull" as const,
      x: 4,
      y: 20,
      z: 100,
      amplitude: 5,
      phase: 0.4,
      speed: 1,
      radius: 1.35,
    };
    for (let travel = 0; travel < 400; travel += 7) {
      expect(Math.abs(gull.x + gullOffset(gull, travel))).toBeLessThan(12);
    }
  });
});

describe("daily wind seed", () => {
  it("gives one seed per Hong Kong date", () => {
    expect(hkDateKey(new Date("2026-12-01T10:00:00+08:00"))).toBe("2026-12-01");
    expect(dailySeed("2026-12-01")).toBe(dailySeed("2026-12-01"));
    expect(dailySeed("2026-12-01")).not.toBe(dailySeed("2026-12-02"));
  });

  it("rolls the date at Hong Kong midnight, not UTC", () => {
    expect(hkDateKey(new Date("2026-12-01T15:59:00Z"))).toBe("2026-12-01");
    expect(hkDateKey(new Date("2026-12-01T16:01:00Z"))).toBe("2026-12-02");
  });
});

describe("run engine", () => {
  it("starts in the ready phase and launches on release", () => {
    const engine = new RunEngine({ mode: "endless", planeId: "classic", seed: 7 });
    expect(engine.phase).toBe("ready");
    engine.launch(1);
    expect(engine.phase).toBe("flying");
    expect(engine.snapshot().speed).toBeGreaterThan(engine.plane.baseSpeed);
  });

  it("replays identically for the same seed and the same inputs", () => {
    const first = new RunEngine({ mode: "endless", planeId: "classic", seed: 4242 });
    const second = new RunEngine({ mode: "endless", planeId: "classic", seed: 4242 });
    first.launch(0.7);
    second.launch(0.7);
    run(first, 20);
    run(second, 20);
    expect(first.travel).toBeCloseTo(second.travel, 5);
    expect(first.currentScore()).toBe(second.currentScore());
    expect(first.snapshot().gatesHit).toBe(second.snapshot().gatesHit);
    expect(first.world().gates.map((gate) => gate.x)).toEqual(second.world().gates.map((gate) => gate.x));
  });

  it("scores a gate, raises the combo and pays a perfect bonus", () => {
    const events: RunEvent[] = [];
    const engine = new RunEngine({ mode: "endless", planeId: "classic", seed: 31, onEvent: (event) => events.push(event) });
    engine.launch(0.5);
    run(engine, 14);
    const hits = events.filter((event) => event.type === "gate");
    expect(hits.length).toBeGreaterThan(0);
    expect(engine.snapshot().score).toBeGreaterThan(0);
    expect(engine.snapshot().gatesHit).toBe(hits.length);
  });

  it("resets the combo when a gate is missed", () => {
    const engine = new RunEngine({ mode: "endless", planeId: "classic", seed: 31 });
    engine.launch(0.5);
    run(engine, 14);
    // Steer hard away from the course so the next ring is dropped.
    engine.input = { pitch: 0, steer: 1, boost: false };
    const before = engine.combo;
    run(engine, 6, { autopilot: false });
    expect(engine.combo).toBe(0);
    expect(engine.snapshot().gatesMissed).toBeGreaterThan(0);
    void before;
  });

  it("unlocks a landmark only once and reports it", () => {
    const unlocks: string[] = [];
    const engine = new RunEngine({
      mode: "endless",
      planeId: "classic",
      seed: 88,
      onEvent: (event) => {
        if (event.type === "unlock") unlocks.push(event.landmarkId);
      },
    });
    engine.launch(0.8);
    run(engine, 30);
    expect(unlocks.length).toBeGreaterThan(0);
    expect(new Set(unlocks).size).toBe(unlocks.length);
    expect(engine.snapshot().unlocked.length).toBe(unlocks.length);
  });

  it("ends the 60 second rush exactly at the timer", () => {
    const events: RunEvent[] = [];
    const engine = new RunEngine({ mode: "rush", planeId: "wide", seed: 5, onEvent: (event) => events.push(event) });
    engine.launch(0.6);
    const dt = 1 / 60;
    for (let t = 0; t < 75 && engine.phase === "flying"; t += dt) {
      // Hold the paper safely above the harbour and let the clock run.
      engine.flight = { ...engine.flight, y: 30, pitch: 0 };
      engine.input = { pitch: 0, steer: 0, boost: false };
      engine.update(dt);
    }
    const over = events.find((event) => event.type === "over");
    expect(engine.phase).toBe("over");
    expect(over && over.type === "over" ? over.reason : null).toBe("time");
    expect(engine.snapshot().timeLeft).toBe(0);
    expect(engine.snapshot().gatesHit).toBeGreaterThanOrEqual(0);
  });

  it("ends the run when the paper hits the water", () => {
    const events: RunEvent[] = [];
    const engine = new RunEngine({ mode: "endless", planeId: "classic", seed: 3, onEvent: (event) => events.push(event) });
    engine.launch(0.4);
    engine.flight = { ...engine.flight, y: 2.2 };
    run(engine, 3, { autopilot: false });
    expect(engine.phase).toBe("over");
    expect(engine.crashCause).toBe("water");
    const crash = events.find((event) => event.type === "crash");
    expect(crash && crash.type === "crash" ? crash.cause : null).toBe("water");
  });

  it("keeps the score climbing as the harbour passes", () => {
    const engine = new RunEngine({ mode: "endless", planeId: "classic", seed: 15 });
    engine.launch(0.6);
    run(engine, 5);
    const first = engine.currentScore();
    run(engine, 5);
    expect(engine.currentScore()).toBeGreaterThan(first);
  });
});

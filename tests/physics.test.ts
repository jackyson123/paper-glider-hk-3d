import { describe, expect, it } from "vitest";
import { TUNING, planeById } from "@/lib/game/constants";
import { createFlight, stepFlight, type FlightInput } from "@/lib/game/physics";

const classic = planeById("classic");
const wide = planeById("wide");
const dart = planeById("dart");
const level: FlightInput = { pitch: 0, steer: 0, boost: false };

function fly(
  plane: ReturnType<typeof planeById>,
  input: FlightInput,
  seconds: number,
  start = createFlight(plane, { y: 24 }),
  thermal = 0,
) {
  let state = start;
  const dt = 1 / 120;
  for (let t = 0; t < seconds; t += dt) {
    state = stepFlight(state, input, dt, plane, { thermal, gust: 0 });
  }
  return state;
}

describe("flight model", () => {
  it("sinks gently when flown level", () => {
    const end = fly(classic, level, 3);
    expect(end.y).toBeLessThan(24);
    expect(end.y).toBeGreaterThan(24 - 3 * 3);
  });

  it("climbs on pitch up and trades speed for height", () => {
    const start = createFlight(classic, { y: 24, speed: classic.baseSpeed + 6 });
    const end = fly(classic, { pitch: 1, steer: 0, boost: false }, 2, start);
    expect(end.y).toBeGreaterThan(start.y + 4);
    expect(end.speed).toBeLessThan(start.speed);
  });

  it("gains speed in a dive", () => {
    const start = createFlight(classic, { y: 40, speed: classic.baseSpeed });
    const end = fly(classic, { pitch: -1, steer: 0, boost: false }, 2, start);
    expect(end.speed).toBeGreaterThan(start.speed + 3);
    expect(end.y).toBeLessThan(start.y - 8);
  });

  it("gives the wide glider more lift and the dart more speed", () => {
    const wideLevel = fly(wide, level, 4);
    const classicLevel = fly(classic, level, 4);
    expect(wideLevel.y).toBeGreaterThan(classicLevel.y);
    expect(dart.baseSpeed).toBeGreaterThan(classic.baseSpeed);
    expect(wide.baseSpeed).toBeLessThan(classic.baseSpeed);
  });

  it("rides a thermal upward even when gliding level", () => {
    const withThermal = fly(classic, level, 3, createFlight(classic, { y: 20 }), 1);
    const without = fly(classic, level, 3, createFlight(classic, { y: 20 }), 0);
    expect(withThermal.y).toBeGreaterThan(without.y + 6);
    expect(withThermal.speed).toBeGreaterThan(without.speed);
  });

  it("banks into a turn and stays inside the harbour", () => {
    const right = fly(classic, { pitch: 0, steer: 1, boost: false }, 1);
    expect(right.x).toBeGreaterThan(4);
    expect(right.bank).toBeLessThan(0);
    const wall = fly(classic, { pitch: 0, steer: 1, boost: false }, 12);
    expect(wall.x).toBeLessThanOrEqual(TUNING.laneHalf + 0.001);
  });

  it("pushes a gust sideways", () => {
    let state = createFlight(classic);
    for (let i = 0; i < 60; i += 1) {
      state = stepFlight(state, level, 1 / 60, classic, { thermal: 0, gust: 6 });
    }
    expect(state.x).toBeGreaterThan(3);
  });

  it("drains the boost meter while boosting and refills it after", () => {
    const boosted = fly(classic, { pitch: 0, steer: 0, boost: true }, 1.5);
    expect(boosted.boostMeter).toBeLessThan(60);
    expect(boosted.speed).toBeGreaterThan(classic.baseSpeed + 3);
    const recovered = fly(classic, level, 4, boosted);
    expect(recovered.boostMeter).toBeGreaterThan(boosted.boostMeter + 10);
  });

  it("stalls below the stall speed and drops its nose", () => {
    const slow = { ...createFlight(classic, { y: 30 }), speed: 5 };
    const end = fly(classic, { pitch: 1, steer: 0, boost: false }, 0.05, slow);
    expect(end.stalled).toBe(true);
    expect(end.pitch).toBeLessThan(0);
    expect(end.y).toBeLessThan(30);
  });

  it("never exceeds the ceiling", () => {
    const high = createFlight(classic, { y: TUNING.maxY - 1, speed: 30 });
    const end = fly(classic, { pitch: 1, steer: 0, boost: true }, 3, high);
    expect(end.y).toBeLessThanOrEqual(TUNING.maxY + 0.001);
  });
});

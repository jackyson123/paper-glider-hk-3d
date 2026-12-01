import { TUNING, type PlaneSpec } from "./constants";

/** What the player asks for this frame: -1..1 on both axes. */
export type FlightInput = {
  pitch: number;
  steer: number;
  boost: boolean;
};

export type FlightState = {
  /** Lateral offset from the middle of the harbour. */
  x: number;
  /** Height above the paper water. */
  y: number;
  /** Forward speed, world units per second. */
  speed: number;
  /** Nose angle in radians; positive is climbing. */
  pitch: number;
  /** Visual roll, radians. */
  bank: number;
  boostMeter: number;
  stalled: boolean;
  boosting: boolean;
};

export type FlightEnvironment = {
  /** 0..1 strength of the thermal the plane sits in, if any. */
  thermal: number;
  /** Lateral push from a gust, in units per second. */
  gust: number;
};

export const NEUTRAL_INPUT: FlightInput = { pitch: 0, steer: 0, boost: false };

export function createFlight(plane: PlaneSpec, options?: { x?: number; y?: number; speed?: number }): FlightState {
  return {
    x: options?.x ?? 0,
    y: options?.y ?? 22,
    speed: options?.speed ?? plane.baseSpeed,
    pitch: 0,
    bank: 0,
    boostMeter: 100,
    stalled: false,
    boosting: false,
  };
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/**
 * One integration step of the paper glider.
 *
 * The model is deliberately plain: a dive trades height for speed, a climb
 * spends speed, paper sinks slowly, thermals push up and forward, and the
 * wings only answer as fast as the design allows. Pure and deterministic so
 * the flight can be unit tested and replayed.
 */
export function stepFlight(
  state: FlightState,
  input: FlightInput,
  dt: number,
  plane: PlaneSpec,
  environment: FlightEnvironment = { thermal: 0, gust: 0 },
): FlightState {
  const step = clamp(dt, 0, 0.05);
  if (step === 0) return state;

  const thermal = clamp(environment.thermal, 0, 1);
  const next: FlightState = { ...state };

  const boosting = input.boost && state.boostMeter > 0.5;
  next.boosting = boosting;
  const meter = boosting
    ? Math.max(0, state.boostMeter - TUNING.boostDrain * step)
    : Math.min(100, state.boostMeter + (TUNING.boostRegen + thermal * 12) * step);
  next.boostMeter = meter;

  // Pitch: the wings answer at their own rate, and a stall forces the nose down.
  const wantedPitch = clamp(input.pitch, -1, 1) * TUNING.maxPitch;
  const pitchGoal = next.stalled ? -0.32 : wantedPitch;
  const rate = TUNING.pitchRate * plane.agility * (next.stalled ? 1.6 : 1);
  const pitchDelta = clamp(pitchGoal - state.pitch, -rate * step, rate * step);
  next.pitch = clamp(state.pitch + pitchDelta, -TUNING.maxPitch, TUNING.maxPitch);

  // Speed: diving gains, climbing pays, paper drag pulls back to trim.
  const diveGain = -Math.sin(next.pitch) * TUNING.gravity;
  const trim = (plane.baseSpeed - state.speed) * 0.42 * plane.lift;
  const thermalPush = thermal * TUNING.thermalSpeed * plane.lift;
  const boostPush = boosting ? TUNING.boostAccel : 0;
  next.speed = clamp(state.speed + (diveGain + trim + thermalPush + boostPush) * step, TUNING.speedMin, TUNING.speedMax);

  // Lift: below the stall speed the paper stops flying and falls.
  const stalled = next.speed < plane.stallSpeed;
  next.stalled = stalled;
  const sink = TUNING.sink / plane.lift + (stalled ? 3.4 : 0);

  // Vertical: climb from the nose, the thermal column, minus the paper's sink.
  const climb = next.speed * Math.sin(next.pitch);
  const lift = thermal * TUNING.thermalLift * plane.lift;
  next.y = state.y + (climb + lift - sink) * step;
  if (next.y > TUNING.maxY) {
    next.y = TUNING.maxY;
    next.pitch = Math.min(next.pitch, 0);
  }

  // Lateral: bank into the turn, plus whatever the gust pushes.
  const steer = clamp(input.steer, -1, 1);
  const drift = environment.gust * (1.1 - plane.agility * 0.12);
  next.x = state.x + (steer * TUNING.steerRate * plane.agility + drift) * step;
  if (next.x > TUNING.laneHalf) next.x = TUNING.laneHalf;
  if (next.x < -TUNING.laneHalf) next.x = -TUNING.laneHalf;

  const bankGoal = -steer * 0.62 + drift * 0.05;
  next.bank = state.bank + (bankGoal - state.bank) * Math.min(1, step * 6);

  return next;
}

/** The nose points at the water and the paper is finished. */
export function isDitched(state: FlightState): boolean {
  return state.y <= TUNING.minY - 1.4;
}

/** How hard a gust pushes; positive to the right. */
export function gustAt(x: number, y: number, gust: { x: number; y: number; radius: number; strength: number }): number {
  const dx = x - gust.x;
  const dy = y - gust.y;
  const distance = Math.hypot(dx, dy);
  if (distance > gust.radius) return 0;
  const falloff = 1 - distance / gust.radius;
  return gust.strength * falloff;
}

import {
  TUNING,
  planeById,
  type LandmarkId,
  type Mode,
  type PlaneId,
  type PlaneSpec,
} from "./constants";
import {
  createFlight,
  isDitched,
  stepFlight,
  type FlightInput,
  type FlightState,
} from "./physics";
import {
  generateSegment,
  gullOffset,
  type Gate,
  type LandmarkMark,
  type Obstacle,
  type Segment,
  type Thermal,
} from "./world";

export type RunPhase = "ready" | "flying" | "over";
export type OverReason = "crash" | "time";
export type CrashCause = "gull" | "mast" | "water";

export type RunEvent =
  | { type: "gate"; points: number; perfect: boolean; combo: number; multiplier: number }
  | { type: "miss" }
  | { type: "unlock"; landmarkId: LandmarkId }
  | { type: "thermal"; on: boolean }
  | { type: "crash"; cause: CrashCause }
  | {
      type: "over";
      reason: OverReason;
      score: number;
      gatesHit: number;
      bestCombo: number;
      distance: number;
      unlocked: LandmarkId[];
    };

export type RunSnapshot = {
  phase: RunPhase;
  mode: Mode;
  score: number;
  gatesHit: number;
  gatesMissed: number;
  combo: number;
  multiplier: number;
  distance: number;
  speed: number;
  altitude: number;
  timeLeft: number;
  boost: number;
  thermal: number;
  stalled: boolean;
  boosting: boolean;
  unlocked: LandmarkId[];
};

export type RunOptions = {
  mode: Mode;
  planeId: PlaneId;
  seed: number;
  onEvent?: (event: RunEvent) => void;
};

const GATE_CROSSING = 1.15;
const STEP = 1 / 120;

export class RunEngine {
  readonly mode: Mode;
  readonly plane: PlaneSpec;
  readonly seed: number;

  phase: RunPhase = "ready";
  flight: FlightState;
  travel = 0;
  score = 0;
  gatesHit = 0;
  gatesMissed = 0;
  combo = 0;
  bestCombo = 0;
  timeLeft: number;
  unlocked: LandmarkId[] = [];
  crashCause: CrashCause | null = null;
  input: FlightInput = { pitch: 0, steer: 0, boost: false };

  private readonly onEvent: (event: RunEvent) => void;
  private distanceScore = 0;
  private ringScore = 0;
  private accumulator = 0;
  private nextIndex = 0;
  private previousGate = { x: 0, y: 22 };
  private gates: Gate[] = [];
  private obstacles: Obstacle[] = [];
  private thermals: Thermal[] = [];
  private marks: LandmarkMark[] = [];
  private thermalLevel = 0;
  private thermalOn = false;

  constructor(options: RunOptions) {
    this.mode = options.mode;
    this.plane = planeById(options.planeId);
    this.seed = options.seed;
    this.onEvent = options.onEvent ?? (() => {});
    this.flight = createFlight(this.plane, { x: 0, y: 23, speed: this.plane.baseSpeed });
    this.timeLeft = 60;
    this.ensureWorld();
  }

  /** Hold-to-charge launch: 0 is a soft push, 1 is a full-armed throw. */
  launch(charge: number): void {
    if (this.phase !== "ready") return;
    const power = Math.min(1, Math.max(0, charge));
    this.flight = {
      ...createFlight(this.plane, {
        x: 0,
        y: 23,
        speed: this.plane.baseSpeed * (0.86 + power * 0.5),
      }),
      pitch: 0.16 + power * 0.12,
    };
    this.phase = "flying";
  }

  update(dt: number): void {
    if (this.phase !== "flying") return;
    this.accumulator += Math.min(Math.max(dt, 0), 0.05);
    while (this.accumulator >= STEP && this.phase === "flying") {
      this.step(STEP);
      this.accumulator -= STEP;
    }
  }

  private step(h: number): void {
    this.ensureWorld();
    const environment = this.sampleEnvironment();
    this.flight = stepFlight(this.flight, this.input, h, this.plane, environment);
    this.travel += this.flight.speed * h;
    this.distanceScore += this.flight.speed * h;
    this.checkGates();
    this.checkObstacles();
    this.checkLandmarks();
    if (this.mode === "rush") {
      this.timeLeft = Math.max(0, this.timeLeft - h);
      if (this.timeLeft <= 0) {
        this.finish("time");
        return;
      }
    }
    if (isDitched(this.flight)) {
      this.crash("water");
      return;
    }
    this.prune();
  }

  private ensureWorld(): void {
    const horizon = this.travel + TUNING.worldAhead;
    let guard = 0;
    while (this.nextIndex * TUNING.segmentLength <= horizon && guard < 200) {
      const segment = generateSegment(this.seed, this.nextIndex, this.previousGate);
      if (segment.gate) {
        this.gates.push(segment.gate);
        this.previousGate = { x: segment.gate.x, y: segment.gate.y };
      }
      if (segment.thermal) this.thermals.push(segment.thermal);
      this.obstacles.push(...segment.obstacles);
      if (segment.landmark) this.marks.push(segment.landmark);
      this.nextIndex += 1;
      guard += 1;
    }
  }

  private sampleEnvironment(): { thermal: number; gust: number } {
    const { x, y } = this.flight;
    let thermal = 0;
    for (const zone of this.thermals) {
      const dz = zone.z - this.travel;
      if (Math.abs(dz) > 13) continue;
      const distance = Math.hypot(x - zone.x, y - zone.y);
      if (distance > zone.radius) continue;
      const falloff = 1 - (distance / zone.radius) * 0.45;
      thermal = Math.max(thermal, zone.strength * falloff);
    }

    let gust = 0;
    for (const obstacle of this.obstacles) {
      if (obstacle.kind !== "gust") continue;
      if (Math.abs(obstacle.z - this.travel) > 9) continue;
      const distance = Math.hypot(x - obstacle.x, y - obstacle.y);
      if (distance > obstacle.radius) continue;
      const falloff = 1 - distance / obstacle.radius;
      gust += obstacle.strength * falloff * (obstacle.x > x ? 1 : -1);
    }

    this.thermalLevel = thermal;
    const on = thermal > 0.12;
    if (on !== this.thermalOn) {
      this.thermalOn = on;
      this.onEvent({ type: "thermal", on });
    }
    return { thermal, gust };
  }

  private checkGates(): void {
    for (const gate of this.gates) {
      if (gate.resolved) continue;
      if (gate.z - this.travel > GATE_CROSSING) continue;
      const distance = Math.hypot(this.flight.x - gate.x, this.flight.y - gate.y);
      if (distance <= gate.radius * 0.88) {
        gate.resolved = "hit";
        gate.perfect = distance <= gate.radius * TUNING.perfectFactor;
        this.combo += 1;
        this.bestCombo = Math.max(this.bestCombo, this.combo);
        const multiplier = Math.min(TUNING.maxMultiplier, this.combo);
        const points =
          TUNING.gatePoints * multiplier + (gate.perfect ? TUNING.perfectBonus : 0);
        this.ringScore += points;
        this.gatesHit += 1;
        this.flight = {
          ...this.flight,
          boostMeter: Math.min(100, this.flight.boostMeter + TUNING.boostPerGate),
        };
        this.onEvent({
          type: "gate",
          points,
          perfect: gate.perfect,
          combo: this.combo,
          multiplier,
        });
      } else {
        gate.resolved = "miss";
        this.gatesMissed += 1;
        this.combo = 0;
        this.onEvent({ type: "miss" });
      }
    }
  }

  private checkObstacles(): void {
    const { x, y } = this.flight;
    for (const obstacle of this.obstacles) {
      const dz = obstacle.z - this.travel;
      if (obstacle.kind === "gull") {
        if (Math.abs(dz) > 1.7) continue;
        const gx = obstacle.x + gullOffset(obstacle, this.travel);
        if (Math.hypot(x - gx, y - obstacle.y) < obstacle.radius + 0.85) {
          this.crash("gull");
          return;
        }
      } else if (obstacle.kind === "mast") {
        if (Math.abs(dz) > 1.5) continue;
        if (y < obstacle.height + 0.6 && Math.abs(x - obstacle.x) < obstacle.radius + 0.75) {
          this.crash("mast");
          return;
        }
      }
    }
  }

  private checkLandmarks(): void {
    for (const mark of this.marks) {
      if (mark.revealed) continue;
      if (mark.z - this.travel > -3) continue;
      mark.revealed = true;
      if (!this.unlocked.includes(mark.landmarkId)) {
        this.unlocked.push(mark.landmarkId);
        this.onEvent({ type: "unlock", landmarkId: mark.landmarkId });
      }
    }
  }

  private prune(): void {
    const behind = this.travel - 40;
    if (this.gates.length > 24) this.gates = this.gates.filter((gate) => gate.z > behind);
    if (this.thermals.length > 12) this.thermals = this.thermals.filter((zone) => zone.z > behind);
    if (this.obstacles.length > 24) this.obstacles = this.obstacles.filter((item) => item.z > behind);
    if (this.marks.length > 6) this.marks = this.marks.filter((mark) => mark.z > this.travel - 90);
  }

  private crash(cause: CrashCause): void {
    if (this.phase !== "flying") return;
    this.crashCause = cause;
    this.onEvent({ type: "crash", cause });
    this.finish("crash");
  }

  private finish(reason: OverReason): void {
    this.phase = "over";
    this.onEvent({
      type: "over",
      reason,
      score: this.currentScore(),
      gatesHit: this.gatesHit,
      bestCombo: this.bestCombo,
      distance: Math.floor(this.travel),
      unlocked: [...this.unlocked],
    });
  }

  currentScore(): number {
    const distance = Math.floor(this.distanceScore * (this.mode === "rush" ? 0.5 : 1));
    return distance + this.ringScore;
  }

  get multiplier(): number {
    return Math.min(TUNING.maxMultiplier, Math.max(1, this.combo));
  }

  get thermal(): number {
    return this.thermalLevel;
  }

  snapshot(): RunSnapshot {
    return {
      phase: this.phase,
      mode: this.mode,
      score: this.currentScore(),
      gatesHit: this.gatesHit,
      gatesMissed: this.gatesMissed,
      combo: this.combo,
      multiplier: this.multiplier,
      distance: Math.floor(this.travel),
      speed: this.flight.speed,
      altitude: this.flight.y,
      timeLeft: this.timeLeft,
      boost: this.flight.boostMeter,
      thermal: this.thermalLevel,
      stalled: this.flight.stalled,
      boosting: this.flight.boosting,
      unlocked: [...this.unlocked],
    };
  }

  world(): {
    travel: number;
    gates: readonly Gate[];
    obstacles: readonly Obstacle[];
    thermals: readonly Thermal[];
    landmarks: readonly LandmarkMark[];
  } {
    return {
      travel: this.travel,
      gates: this.gates,
      obstacles: this.obstacles,
      thermals: this.thermals,
      landmarks: this.marks,
    };
  }
}

export type { Segment };

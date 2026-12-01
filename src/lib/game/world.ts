import { LANDMARKS, TUNING, type LandmarkId } from "./constants";
import { segmentRandom } from "./rng";

export type Gate = {
  id: number;
  kind: "gate";
  x: number;
  y: number;
  z: number;
  radius: number;
  resolved: "hit" | "miss" | null;
  perfect: boolean;
};

export type Thermal = {
  id: number;
  kind: "thermal";
  x: number;
  y: number;
  z: number;
  radius: number;
  strength: number;
};

export type Gull = {
  id: number;
  kind: "gull";
  x: number;
  y: number;
  z: number;
  amplitude: number;
  phase: number;
  speed: number;
  radius: number;
};

export type Mast = {
  id: number;
  kind: "mast";
  x: number;
  z: number;
  height: number;
  radius: number;
};

export type Gust = {
  id: number;
  kind: "gust";
  x: number;
  y: number;
  z: number;
  radius: number;
  strength: number;
};

export type LandmarkMark = {
  id: number;
  kind: "landmark";
  landmarkId: LandmarkId;
  x: number;
  z: number;
  side: -1 | 1;
  revealed: boolean;
};

export type Obstacle = Gull | Mast | Gust;

export type Segment = {
  index: number;
  gate: Gate | null;
  thermal: Thermal | null;
  obstacles: Obstacle[];
  landmark: LandmarkMark | null;
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** How far the gull has drifted from its perch at a given travel distance. */
export function gullOffset(gull: Gull, travel: number): number {
  return Math.sin(gull.phase + travel * 0.045 * gull.speed) * gull.amplitude;
}

/**
 * Build one 32-unit slice of the harbour.
 *
 * Segments are generated in order because each gate is placed relative to the
 * one before it, keeping the course flyable; the numbers inside a segment come
 * only from (seed, index), so the same seed always builds the same harbour.
 */
export function generateSegment(seed: number, index: number, previous: { x: number; y: number }): Segment {
  const random = segmentRandom(seed, index);
  const z = index * TUNING.segmentLength + 46;
  const ease = index === 0 ? 0 : index === 1 ? 0.35 : 1;

  const x = clamp(previous.x + (random() * 2 - 1) * 24 * ease, -TUNING.laneHalf + 8, TUNING.laneHalf - 8);
  const y = clamp(previous.y + (random() * 2 - 1) * 13 * ease, 9, 36);

  const gate: Gate = {
    id: index * 10,
    kind: "gate",
    x,
    y,
    z,
    radius: TUNING.gateRadius,
    resolved: null,
    perfect: false,
  };

  const thermalRoll = random();
  let thermal: Thermal | null = null;
  if (index >= 2 && thermalRoll < 0.42) {
    thermal = {
      id: index * 10 + 1,
      kind: "thermal",
      x: clamp(x + (random() * 2 - 1) * 7, -TUNING.laneHalf, TUNING.laneHalf),
      y: clamp(y - 4 - random() * 6, 6, TUNING.maxY - 6),
      z: z - 16,
      radius: TUNING.thermalRadius,
      strength: 0.75 + random() * 0.25,
    };
  }

  const obstacles: Obstacle[] = [];
  const fine = Math.min(0.2, index * 0.004);
  if (index >= 3) {
    const gullRoll = random();
    if (gullRoll < 0.32 + fine) {
      obstacles.push({
        id: index * 10 + 2,
        kind: "gull",
        x: clamp(x + (random() * 2 - 1) * 15, -TUNING.laneHalf + 2, TUNING.laneHalf - 2),
        y: clamp(y + (random() * 2 - 1) * 11, 6, TUNING.maxY - 4),
        z: z - 9 + random() * 9,
        amplitude: 3 + random() * 5,
        phase: random() * Math.PI * 2,
        speed: 0.7 + random() * 0.6,
        radius: 1.35,
      });
    }
    const mastRoll = random();
    if (mastRoll < 0.2) {
      obstacles.push({
        id: index * 10 + 3,
        kind: "mast",
        x: clamp(x + (random() * 2 - 1) * 12, -TUNING.laneHalf + 3, TUNING.laneHalf - 3),
        z: z + 11,
        height: 12 + random() * 7,
        radius: 1.5,
      });
    }
    const gustRoll = random();
    if (gustRoll < 0.24) {
      obstacles.push({
        id: index * 10 + 4,
        kind: "gust",
        x: clamp(x + (random() * 2 - 1) * 9, -TUNING.laneHalf + 3, TUNING.laneHalf - 3),
        y,
        z: z - 2,
        radius: 6.4,
        strength: 9 + random() * 5,
      });
    }
  }

  let landmark: LandmarkMark | null = null;
  if (index >= 2 && index % 4 === 2) {
    const order = Math.floor(index / 4);
    const spec = LANDMARKS[order % LANDMARKS.length];
    const side: -1 | 1 = order % 2 === 0 ? -1 : 1;
    landmark = {
      id: index * 10 + 5,
      kind: "landmark",
      landmarkId: spec.id,
      x: side * (50 + random() * 6),
      z: z + 4,
      side,
      revealed: false,
    };
  }

  return { index, gate, thermal, obstacles, landmark };
}

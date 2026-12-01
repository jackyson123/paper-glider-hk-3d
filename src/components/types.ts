import type { LandmarkId, Mode, PlaneId } from "@/lib/game/constants";
import type { OverReason } from "@/lib/game/engine";

export type RunResult = {
  mode: Mode;
  planeId: PlaneId;
  reason: OverReason;
  score: number;
  gates: number;
  bestCombo: number;
  distance: number;
  unlocked: LandmarkId[];
  newBest: boolean;
  newUnlocks: LandmarkId[];
  dateKey: string;
};

export type Toast = {
  id: number;
  text: string;
  tone: "gold" | "plain" | "jade" | "red";
};

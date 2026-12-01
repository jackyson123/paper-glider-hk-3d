import type { RunSnapshot } from "./game/engine";
import type { FrameSample, ScenePhase } from "./scene/GameScene";

/** The small surface the end-to-end tests drive the game through. */
export type PaperGliderDebug = {
  phase: ScenePhase;
  gates: number;
  landmarks: number;
  travel: number;
  charge: number;
  calls: number;
  triangles: number;
  /** GPU resources currently held: these must not grow with distance flown. */
  geometries: number;
  textures: number;
  programs: number;
  contextLost: boolean;
};

export type PaperGliderApi = {
  snapshot: () => RunSnapshot | null;
  debug: () => PaperGliderDebug | null;
  launch: (power: number) => void;
  setKey: (code: string, down: boolean) => void;
  advance: (seconds: number) => void;
  sample: () => FrameSample | null;
};

declare global {
  interface Window {
    __paperGlider?: PaperGliderApi;
  }
}

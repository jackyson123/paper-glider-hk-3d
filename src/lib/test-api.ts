import type { RunSnapshot } from "./game/engine";
import type { ScenePhase } from "./scene/GameScene";

/** The small surface the end-to-end tests drive the game through. */
export type PaperGliderDebug = {
  phase: ScenePhase;
  gates: number;
  landmarks: number;
  travel: number;
  charge: number;
  calls: number;
  triangles: number;
};

export type PaperGliderApi = {
  snapshot: () => RunSnapshot | null;
  debug: () => PaperGliderDebug | null;
  launch: (power: number) => void;
  setKey: (code: string, down: boolean) => void;
  advance: (seconds: number) => void;
};

declare global {
  interface Window {
    __paperGlider?: PaperGliderApi;
  }
}

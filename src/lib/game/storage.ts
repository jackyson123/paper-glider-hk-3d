import type { LandmarkId, Mode } from "./constants";

const KEY = "paper-glider-hk-3d.save.v1";

export type SaveData = {
  version: 1;
  muted: boolean;
  flights: number;
  unlocked: LandmarkId[];
  best: Record<Mode, number>;
  bestCombo: Record<Mode, number>;
  daily: Record<string, number>;
};

export function emptySave(): SaveData {
  return {
    version: 1,
    muted: false,
    flights: 0,
    unlocked: [],
    best: { endless: 0, rush: 0, daily: 0 },
    bestCombo: { endless: 0, rush: 0, daily: 0 },
    daily: {},
  };
}

export type StorageLike = Pick<Storage, "getItem" | "setItem">;

function safeStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadSave(storage: StorageLike | null = safeStorage()): SaveData {
  const base = emptySave();
  if (!storage) return base;
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...base,
      ...parsed,
      version: 1,
      unlocked: Array.isArray(parsed.unlocked) ? parsed.unlocked : [],
      best: { ...base.best, ...(parsed.best ?? {}) },
      bestCombo: { ...base.bestCombo, ...(parsed.bestCombo ?? {}) },
      daily: { ...(parsed.daily ?? {}) },
    };
  } catch {
    return base;
  }
}

export function persistSave(save: SaveData, storage: StorageLike | null = safeStorage()): void {
  if (!storage) return;
  try {
    const keys = Object.keys(save.daily).sort();
    const daily: Record<string, number> = {};
    for (const key of keys.slice(-40)) daily[key] = save.daily[key];
    storage.setItem(KEY, JSON.stringify({ ...save, daily }));
  } catch {
    // A full or blocked store never stops a flight.
  }
}

export function setMuted(save: SaveData, muted: boolean, storage: StorageLike | null = safeStorage()): SaveData {
  const next: SaveData = { ...save, muted };
  persistSave(next, storage);
  return next;
}

export type RunRecord = {
  mode: Mode;
  score: number;
  combo: number;
  unlocked: readonly LandmarkId[];
  dateKey: string;
};

export function recordRun(
  save: SaveData,
  run: RunRecord,
  storage: StorageLike | null = safeStorage(),
): { save: SaveData; newBest: boolean; newUnlocks: LandmarkId[] } {
  const newUnlocks = run.unlocked.filter((id) => !save.unlocked.includes(id));
  const previousBest = run.mode === "daily" ? (save.daily[run.dateKey] ?? 0) : save.best[run.mode];
  const newBest = run.score > previousBest;
  const next: SaveData = {
    ...save,
    flights: save.flights + 1,
    unlocked: [...save.unlocked, ...newUnlocks],
    best: { ...save.best, [run.mode]: Math.max(save.best[run.mode], run.score) },
    bestCombo: {
      ...save.bestCombo,
      [run.mode]: Math.max(save.bestCombo[run.mode] ?? 0, run.combo),
    },
    daily:
      run.mode === "daily"
        ? { ...save.daily, [run.dateKey]: Math.max(previousBest, run.score) }
        : save.daily,
  };
  if (storage) persistSave(next, storage);
  return { save: next, newBest, newUnlocks };
}

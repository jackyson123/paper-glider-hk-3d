import { describe, expect, it } from "vitest";
import { emptySave, loadSave, persistSave, recordRun, setMuted } from "@/lib/game/storage";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    size: () => map.size,
  };
}

describe("save file", () => {
  it("starts empty and survives a round trip", () => {
    const store = memoryStorage();
    const save = loadSave(store);
    expect(save.unlocked).toEqual([]);
    const next = setMuted(save, true, store);
    expect(next.muted).toBe(true);
    expect(loadSave(store).muted).toBe(true);
  });

  it("records a best score and the best combo per mode", () => {
    const store = memoryStorage();
    const first = recordRun(
      emptySave(),
      { mode: "endless", score: 1200, combo: 4, unlocked: ["ifc"], dateKey: "2026-12-01" },
      store,
    );
    expect(first.newBest).toBe(true);
    expect(first.save.best.endless).toBe(1200);
    expect(first.newUnlocks).toEqual(["ifc"]);

    const second = recordRun(
      first.save,
      { mode: "endless", score: 900, combo: 6, unlocked: ["ifc"], dateKey: "2026-12-01" },
      store,
    );
    expect(second.newBest).toBe(false);
    expect(second.save.best.endless).toBe(1200);
    expect(second.save.bestCombo.endless).toBe(6);
    expect(second.newUnlocks).toEqual([]);
  });

  it("keeps one daily score per date", () => {
    const store = memoryStorage();
    let save = emptySave();
    save = recordRun(save, { mode: "daily", score: 500, combo: 2, unlocked: [], dateKey: "2026-12-01" }, store).save;
    save = recordRun(save, { mode: "daily", score: 800, combo: 3, unlocked: [], dateKey: "2026-12-01" }, store).save;
    save = recordRun(save, { mode: "daily", score: 100, combo: 1, unlocked: [], dateKey: "2026-12-02" }, store).save;
    expect(save.daily["2026-12-01"]).toBe(800);
    expect(save.daily["2026-12-02"]).toBe(100);
  });

  it("ignores a corrupt save instead of crashing", () => {
    const store = memoryStorage();
    store.setItem("paper-glider-hk-3d.save.v1", "{not json");
    expect(loadSave(store).unlocked).toEqual([]);
    persistSave(emptySave(), store);
    expect(loadSave(store).version).toBe(1);
  });
});

"use client";

import { MODES, PLANES, type Mode, type PlaneId } from "@/lib/game/constants";
import type { SaveData } from "@/lib/game/storage";
import { BookIcon, HelpIcon, PlaneIcon, SoundIcon } from "./icons";

type TitleScreenProps = {
  save: SaveData;
  dateKey: string;
  mode: Mode;
  planeId: PlaneId;
  muted: boolean;
  onMode: (mode: Mode) => void;
  onPlane: (plane: PlaneId) => void;
  onStart: () => void;
  onCodex: () => void;
  onHow: () => void;
  onToggleMute: () => void;
};

function StatBar({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="flex items-center gap-1">
      <span className="w-3 text-[9px] font-bold text-[var(--ink-faint)]">{label}</span>
      <span className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((step) => (
          <span
            key={step}
            className="h-1.5 w-1.5 rounded-[2px] sm:h-2 sm:w-2"
            style={{ background: step <= value ? tone : "rgba(63,50,34,0.12)" }}
          />
        ))}
      </span>
    </div>
  );
}

export default function TitleScreen({
  save,
  dateKey,
  mode,
  planeId,
  muted,
  onMode,
  onPlane,
  onStart,
  onCodex,
  onHow,
  onToggleMute,
}: TitleScreenProps) {
  const bestForMode = mode === "daily" ? (save.daily[dateKey] ?? 0) : save.best[mode];
  const totalLandmarks = 12;
  const discovered = save.unlocked.length;
  const activeMode = MODES.find((item) => item.id === mode);

  return (
    <div className="absolute inset-0 z-30 overflow-y-auto scroll-thin bg-[radial-gradient(120%_90%_at_50%_18%,rgba(251,247,238,0.62),rgba(228,240,246,0.3)_55%,rgba(63,50,34,0.2))] px-2 py-3 sm:px-6 sm:py-8">
      <div className="mx-auto flex min-h-full w-full max-w-5xl items-center">
        <div className="paper rise relative w-full rounded-[24px] p-3.5 sm:rounded-[26px] sm:p-7">
          <span className="tape -top-3 left-8 -rotate-3" />
          <span className="tape -bottom-3 right-10 rotate-2" />

          <div className="absolute right-2.5 top-2.5 z-10 flex gap-1.5 sm:right-5 sm:top-5 sm:gap-2">
            <button className="icon-btn" onClick={onToggleMute} aria-label={muted ? "開啟聲音" : "靜音"} data-testid="title-mute">
              <SoundIcon muted={muted} />
            </button>
            <button className="icon-btn" onClick={onHow} aria-label="玩法" data-testid="title-how">
              <HelpIcon />
            </button>
          </div>

          <div className="pr-20 sm:pr-0">
            <div className="eyebrow">香港 · 維多利亞港 · 立體紙雕</div>
            <h1 className="mt-1 text-[30px] leading-[1.02] font-bold tracking-tight text-[var(--ink)] sm:mt-2 sm:text-[46px]">
              紙藝滑翔機
              <span className="ml-2 inline-block text-[14px] font-bold tracking-[0.2em] text-[var(--red)] sm:ml-3 sm:block sm:text-[20px]">
                飛越維港
              </span>
            </h1>
            <p className="mt-2 max-w-[46ch] text-[11.5px] leading-relaxed text-[var(--ink-soft)] sm:mt-3 sm:text-[13px]">
              由山頂一拋，揸住摺紙飛機滑過維港。食上升氣流、穿金色風環儲 combo，
              貼住海面閃避海鷗同渡輪桅杆，順手彈起兩岸嘅紙雕地標。
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10.5px] font-bold text-[var(--ink-soft)] sm:mt-4 sm:gap-2 sm:text-[11px]">
              <span className="rounded-md border border-[var(--line)] bg-[var(--paper-2)] px-2 py-1">3 款摺機</span>
              <span className="rounded-md border border-[var(--line)] bg-[var(--paper-2)] px-2 py-1">3 個模式</span>
              <span className="rounded-md border border-[var(--line)] bg-[var(--paper-2)] px-2 py-1">
                {discovered}/{totalLandmarks} 個地標
              </span>
            </div>
          </div>

          <div className="mt-3.5 grid gap-3.5 sm:mt-5 lg:grid-cols-[1fr_1fr] lg:gap-8">
            <section>
              <div className="mb-1.5 flex items-baseline justify-between">
                <h2 className="text-[11.5px] font-bold tracking-[0.18em] text-[var(--ink)] sm:text-[12px]">揀摺機</h2>
                <span className="text-[9.5px] font-semibold text-[var(--ink-faint)]">升力 / 速度 / 靈活</span>
              </div>
              <div className="grid gap-1.5 sm:gap-2">
                {PLANES.map((plane) => (
                  <button
                    key={plane.id}
                    className="chip px-2.5 py-2 sm:px-4 sm:py-2.5"
                    data-active={plane.id === planeId}
                    onClick={() => onPlane(plane.id)}
                    data-testid={`plane-${plane.id}`}
                    aria-pressed={plane.id === planeId}
                  >
                    <div className="flex items-start gap-2 sm:gap-2.5">
                      <span
                        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] sm:h-8 sm:w-8"
                        style={{ background: plane.accent, color: plane.ink }}
                      >
                        <PlaneIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-[12.5px] font-bold sm:text-[13px]">{plane.name}</span>
                          <span className="hidden truncate text-[9px] font-semibold tracking-wider text-[var(--ink-faint)] sm:inline">
                            {plane.en}
                          </span>
                        </div>
                        <div className="text-[10px] text-[var(--ink-soft)] sm:text-[10.5px]">{plane.tagline}</div>
                        <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-1 sm:mt-1.5 sm:gap-x-3">
                          <StatBar label="升" value={plane.stats.lift} tone="#4f7d68" />
                          <StatBar label="速" value={plane.stats.speed} tone="#c9583b" />
                          <StatBar label="靈" value={plane.stats.agility} tone="#c58c33" />
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            <section>
              <div className="mb-1.5 flex items-baseline justify-between">
                <h2 className="text-[11.5px] font-bold tracking-[0.18em] text-[var(--ink)] sm:text-[12px]">揀航程</h2>
                <span className="text-[9.5px] font-semibold text-[var(--ink-faint)]">
                  {mode === "daily" ? "全港同一條風路" : "隨時轉"}
                </span>
              </div>
              <div className="grid gap-1.5 sm:gap-2">
                {MODES.map((item) => (
                  <button
                    key={item.id}
                    className="chip px-2.5 py-2 sm:px-3.5 sm:py-2.5"
                    data-active={item.id === mode}
                    onClick={() => onMode(item.id)}
                    data-testid={`mode-${item.id}`}
                    aria-pressed={item.id === mode}
                  >
                    <div className="flex items-center gap-2 sm:gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--paper)] text-[11px] font-bold text-[var(--red)] sm:h-8 sm:w-8 sm:text-[12px]">
                        {item.glyph}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-[12px] font-bold sm:text-[12.5px]">{item.name}</div>
                        <div className="truncate text-[9.5px] leading-tight text-[var(--ink-soft)] sm:text-[10px]">{item.blurb}</div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              <div className="paper-flat mt-2.5 rounded-xl px-3 py-2.5">
                <div className="text-[9px] font-bold tracking-[0.2em] text-[var(--ink-faint)]">一分鐘上手</div>
                <ul className="mt-1.5 space-y-1 text-[10.5px] leading-snug text-[var(--ink-soft)]">
                  <li>① 按住畫面或 Space 蓄力，放手起飛</li>
                  <li>② 拖住控制高低左右，穿金環儲連環倍數</li>
                  <li>③ 飛過兩岸地標會彈起，自動記入圖鑑</li>
                </ul>
              </div>
            </section>
          </div>

          <div className="mt-3.5 flex flex-col gap-2 border-t border-dashed border-[var(--line)] pt-3 sm:mt-5 sm:flex-row sm:items-center sm:gap-3 sm:pt-4">
            <div className="flex items-center gap-2.5 sm:w-[190px]">
              <PlaneIcon className="h-6 w-6 text-[var(--ink)] sm:h-7 sm:w-7" />
              <div className="whitespace-nowrap">
                <div className="text-[9px] font-bold tracking-widest text-[var(--ink-faint)]">今次航程最佳</div>
                <div className="num text-[15px] font-bold leading-tight sm:text-[16px]">
                  {bestForMode > 0 ? bestForMode.toLocaleString("en-HK") : "—"}
                  <span className="ml-1 text-[9px] font-bold text-[var(--ink-faint)]">分</span>
                </div>
              </div>
              <button
                className="btn btn-ghost ml-auto px-2 py-1.5 text-[10px] sm:px-3 sm:py-2 sm:text-[11px]"
                onClick={onCodex}
                data-testid="title-codex"
                style={{ whiteSpace: "nowrap" }}
              >
                <BookIcon className="h-3.5 w-3.5" /> 地標圖鑑
              </button>
              <span className="num hidden text-[10px] font-semibold text-[var(--ink-faint)] sm:ml-auto sm:inline">
                {mode === "daily" ? dateKey : ""}
              </span>
            </div>
            <button className="btn btn-primary order-first w-full py-3 sm:order-none sm:ml-auto sm:w-auto sm:px-10 sm:py-3.5" onClick={onStart} data-testid="start">
              起飛 · {activeMode?.name}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

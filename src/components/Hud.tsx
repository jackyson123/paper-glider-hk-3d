"use client";

import { BookIcon, BoltIcon, PauseIcon, PlayIcon, RingIcon, SoundIcon, ThermalIcon } from "./icons";
import type { RunSnapshot } from "@/lib/game/engine";
import type { ModeSpec } from "@/lib/game/constants";
import type { Toast } from "./types";
import type { ScenePhase } from "@/lib/scene/GameScene";

type HudProps = {
  snapshot: RunSnapshot;
  best: number;
  mode: ModeSpec;
  muted: boolean;
  paused: boolean;
  phase: ScenePhase;
  charge: number;
  toasts: Toast[];
  discovered: number;
  totalLandmarks: number;
  onPause: () => void;
  onResume: () => void;
  onToggleMute: () => void;
  onCodex: () => void;
};

const toneClass: Record<Toast["tone"], string> = {
  gold: "border-[#c58c33] bg-[#fbe8bd] text-[#6b4508]",
  plain: "border-[var(--line-strong)] bg-[var(--paper)] text-[var(--ink)]",
  jade: "border-[#4f7d68] bg-[#e3efe7] text-[#26503c]",
  red: "border-[#c9583b] bg-[#fbe2d8] text-[#7c2f1d]",
};

export default function Hud({
  snapshot,
  best,
  mode,
  muted,
  paused,
  phase,
  charge,
  toasts,
  discovered,
  totalLandmarks,
  onPause,
  onResume,
  onToggleMute,
  onCodex,
}: HudProps) {
  const kmh = Math.round(snapshot.speed * 4.2);
  const altitude = Math.round(snapshot.altitude * 3.4);
  const boostPct = Math.round(snapshot.boost);
  const timeLow = snapshot.timeLeft <= 10;
  const multiplier = Math.max(1, Math.min(8, snapshot.combo));

  return (
    <div className="pointer-events-none absolute inset-0 z-20 select-none">
      {/* score card */}
      <div className="pointer-events-auto absolute left-3 top-3 sm:left-5 sm:top-5">
        <div className="paper relative rounded-2xl px-4 py-3 pr-5">
          <span className="pin -left-1.5 -top-1.5" />
          <div className="eyebrow">分數 · {mode.name}</div>
          <div className="num mt-0.5 text-[30px] leading-none font-bold text-[var(--ink)] sm:text-[36px]">
            {snapshot.score.toLocaleString("en-HK")}
          </div>
          <div className="mt-1.5 flex items-center gap-3 text-[11px] font-semibold text-[var(--ink-soft)]">
            <span className="inline-flex items-center gap-1">
              <RingIcon className="h-3.5 w-3.5" filled /> {snapshot.gatesHit}
            </span>
            <span>{snapshot.distance} m</span>
            <span className="hidden sm:inline">最佳 {best.toLocaleString("en-HK")}</span>
          </div>
        </div>
      </div>

      {/* right controls */}
      <div className="pointer-events-auto absolute right-3 top-3 flex gap-2 sm:right-5 sm:top-5">
        <button className="icon-btn" onClick={onToggleMute} aria-label={muted ? "開啟聲音" : "靜音"} data-testid="mute">
          <SoundIcon muted={muted} />
        </button>
        <button className="icon-btn" onClick={onCodex} aria-label="香港地標圖鑑" data-testid="hud-codex">
          <BookIcon />
        </button>
        <button
          className="icon-btn"
          onClick={paused ? onResume : onPause}
          aria-label={paused ? "繼續" : "暫停"}
          data-testid="pause"
        >
          {paused ? <PlayIcon /> : <PauseIcon />}
        </button>
      </div>

      {/* rush timer */}
      {mode.id === "rush" ? (
        <div className="absolute left-1/2 top-3 -translate-x-1/2 sm:top-5">
          <div className="paper flex items-center gap-2 rounded-xl px-3 py-1.5">
            <span className={`num text-[18px] font-bold ${timeLow ? "text-[var(--red)]" : "text-[var(--ink)]"}`}>
              {snapshot.timeLeft.toFixed(1)}
            </span>
            <span className="text-[10px] font-bold tracking-widest text-[var(--ink-faint)]">秒</span>
            <div className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-[rgba(63,50,34,0.12)] sm:block">
              <div
                className="h-full rounded-full bg-[var(--red)] transition-[width] duration-150"
                style={{ width: `${Math.max(0, Math.min(100, (snapshot.timeLeft / 60) * 100))}%` }}
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* combo */}
      {snapshot.combo >= 2 ? (
        <div className="absolute right-3 top-24 sm:right-5 sm:top-28">
          <div className="paper-toast paper flex items-center gap-2 rounded-xl px-3 py-2" data-testid="combo">
            <span className="num text-[22px] leading-none font-bold text-[var(--red)]">×{multiplier}</span>
            <span className="text-[10px] leading-tight font-bold text-[var(--ink-soft)]">
              連環
              <br />
              {snapshot.combo} 環
            </span>
          </div>
        </div>
      ) : null}

      {/* thermal */}
      {snapshot.thermal > 0.05 ? (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 sm:bottom-20">
          <div className="flex items-center gap-1.5 rounded-full border border-[#c58c33] bg-[rgba(251,232,189,0.92)] px-3 py-1 text-[11px] font-bold text-[#6b4508] shadow-sm">
            <ThermalIcon className="h-3.5 w-3.5" /> 上升氣流
          </div>
        </div>
      ) : null}

      {/* gauges */}
      <div className="absolute bottom-3 left-3 sm:bottom-5 sm:left-5">
        <div className="paper rounded-xl px-3 py-2">
          <div className="flex items-end gap-3">
            <div>
              <div className="eyebrow text-[8px]">時速</div>
              <div className="num text-[15px] leading-none font-bold">{kmh}</div>
            </div>
            <div className="h-6 w-px bg-[var(--line)]" />
            <div>
              <div className="eyebrow text-[8px]">高度</div>
              <div className="num text-[15px] leading-none font-bold">{altitude}</div>
            </div>
            <div className="h-6 w-px bg-[var(--line)]" />
            <div>
              <div className="eyebrow text-[8px]">圖鑑</div>
              <div className="num text-[15px] leading-none font-bold">
                {discovered}
                <span className="text-[10px] text-[var(--ink-faint)]">/{totalLandmarks}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* boost */}
      <div className="absolute bottom-3 right-3 sm:bottom-5 sm:right-5">
        <div className="paper rounded-xl px-3 py-2">
          <div className="flex items-center gap-2">
            <BoltIcon className="h-3.5 w-3.5 text-[var(--gold)]" />
            <div className="stat-track w-20 sm:w-28">
              <div className="stat-fill" style={{ width: `${boostPct}%` }} />
            </div>
            <span className="text-[9px] font-bold text-[var(--ink-faint)]">Space</span>
          </div>
        </div>
      </div>

      {/* toasts */}
      <div className="absolute left-1/2 top-16 flex w-[min(86vw,320px)] -translate-x-1/2 flex-col items-center gap-1.5 sm:top-20">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`paper-toast rounded-lg border px-3 py-1.5 text-[12px] font-bold shadow-sm ${toneClass[toast.tone]}`}
          >
            {toast.text}
          </div>
        ))}
      </div>

      {/* launch prompt */}
      {phase === "ready" ? (
        <div className="absolute bottom-0 left-0 right-0 flex flex-col items-center pb-16 sm:pb-20" data-testid="launch-prompt">
          <div className="paper w-[min(88vw,340px)] rounded-2xl px-4 py-3 text-center">
            <div className="text-[13px] font-bold text-[var(--ink)]">按住蓄力，放手起飛</div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[rgba(63,50,34,0.12)]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#e0a94f] to-[#c9583b]"
                style={{ width: `${Math.round(charge * 100)}%` }}
                data-testid="charge-bar"
              />
            </div>
            <div className="mt-1.5 text-[10px] font-semibold text-[var(--ink-faint)]">
              手機按住畫面 · 電腦按住 Space
            </div>
          </div>
        </div>
      ) : null}

      {snapshot.stalled ? (
        <div className="absolute left-1/2 top-[42%] -translate-x-1/2 rounded-lg border border-[var(--red)] bg-[rgba(251,226,216,0.92)] px-3 py-1 text-[12px] font-bold text-[var(--red-deep)]">
          失速！向下俯衝回速
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { LANDMARKS, MODES, modeById, type Mode } from "@/lib/game/constants";
import { BookIcon, HomeIcon, RestartIcon } from "./icons";
import type { RunResult } from "./types";

type ResultScreenProps = {
  result: RunResult;
  best: number;
  onAgain: () => void;
  onMenu: () => void;
  onCodex: () => void;
  onSwitchMode: (mode: Mode) => void;
};

export default function ResultScreen({ result, best, onAgain, onMenu, onCodex, onSwitchMode }: ResultScreenProps) {
  const mode = modeById(result.mode);
  const headline = result.reason === "crash" ? "摺機撞散咗" : "時間到！";
  const subline =
    result.reason === "crash"
      ? "冇事，下一隻紙飛機仲快。"
      : "60 秒完，睇下今次穿咗幾多環。";

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto scroll-thin bg-[radial-gradient(120%_90%_at_50%_30%,rgba(251,247,238,0.62),rgba(63,50,34,0.28))] px-3 py-6">
      <div className="paper rise relative w-full max-w-[430px] rounded-[24px] p-5 sm:p-6" data-testid="result">
        <span className="tape -top-3 left-10 -rotate-3" />
        {result.newBest ? (
          <div className="absolute -right-2 -top-3 rotate-6 rounded-md border-2 border-[var(--red)] bg-[rgba(251,226,216,0.95)] px-2.5 py-1 text-[10px] font-bold tracking-[0.2em] text-[var(--red-deep)] shadow-sm">
            新紀錄
          </div>
        ) : null}

        <div className="eyebrow">{mode.name} · {result.planeId === "classic" ? "經典平飛摺機" : result.planeId === "dart" ? "尖頭極速機" : "寬翼滑翔機"}</div>
        <h2 className="mt-1 text-[26px] leading-tight font-bold text-[var(--ink)]">{headline}</h2>
        <p className="mt-0.5 text-[11.5px] text-[var(--ink-soft)]">{subline}</p>

        <div className="mt-4 flex items-end justify-between rounded-xl border border-[var(--line)] bg-[linear-gradient(180deg,#fffdf7,#f6edda)] px-4 py-3">
          <div>
            <div className="eyebrow text-[8px]">今次分數</div>
            <div className="num text-[38px] leading-none font-bold text-[var(--ink)]" data-testid="result-score">
              {result.score.toLocaleString("en-HK")}
            </div>
          </div>
          <div className="text-right">
            <div className="eyebrow text-[8px]">最佳</div>
            <div className="num text-[16px] font-bold text-[var(--ink-soft)]">{best.toLocaleString("en-HK")}</div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {[
            { label: "穿環", value: `${result.gates}` },
            { label: "最長連環", value: `${result.bestCombo}` },
            { label: "距離", value: `${result.distance}m` },
          ].map((item) => (
            <div key={item.label} className="rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-2 py-2 text-center">
              <div className="num text-[16px] font-bold leading-none">{item.value}</div>
              <div className="mt-1 text-[9px] font-bold tracking-wider text-[var(--ink-faint)]">{item.label}</div>
            </div>
          ))}
        </div>

        {result.newUnlocks.length > 0 ? (
          <div className="mt-3 rounded-lg border border-[#c58c33] bg-[#fbe8bd] px-3 py-2" data-testid="result-unlocks">
            <div className="text-[10px] font-bold tracking-widest text-[#8a5a10]">今次發現 {result.newUnlocks.length} 個地標</div>
            <div className="mt-0.5 text-[11px] font-bold text-[#6b4508]">
              {result.newUnlocks
                .map((id) => LANDMARKS.find((item) => item.id === id)?.name ?? id)
                .join(" · ")}
            </div>
          </div>
        ) : null}

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button className="btn btn-primary col-span-2 py-3" onClick={onAgain} data-testid="again">
            <RestartIcon className="h-4 w-4" /> 再飛一次
          </button>
          <button className="btn" onClick={onMenu} data-testid="menu">
            <HomeIcon className="h-4 w-4" /> 回主頁
          </button>
          <button className="btn" onClick={onCodex}>
            <BookIcon className="h-4 w-4" /> 地標圖鑑
          </button>
        </div>

        <div className="mt-3">
          <div className="mb-1.5 text-[9px] font-bold tracking-[0.2em] text-[var(--ink-faint)]">轉個航程再嚟</div>
          <div className="grid grid-cols-3 gap-1.5">
            {MODES.filter((item) => item.id !== result.mode).map((item) => (
              <button
                key={item.id}
                className="rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-1.5 py-2 text-[10px] font-bold text-[var(--ink-soft)] hover:bg-[#fffdf7]"
                onClick={() => onSwitchMode(item.id)}
              >
                {item.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

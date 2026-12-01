"use client";

import { HomeIcon, PlayIcon, RestartIcon } from "./icons";

type PauseOverlayProps = {
  onResume: () => void;
  onRestart: () => void;
  onMenu: () => void;
};

export default function PauseOverlay({ onResume, onRestart, onMenu }: PauseOverlayProps) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[rgba(63,50,34,0.35)] px-4">
      <div className="paper rise w-full max-w-[320px] rounded-2xl p-5 text-center" data-testid="paused">
        <div className="eyebrow">抖一抖</div>
        <h2 className="mt-1 text-[22px] font-bold">暫停中</h2>
        <div className="mt-4 grid gap-2">
          <button className="btn btn-primary py-3" onClick={onResume} data-testid="resume">
            <PlayIcon className="h-4 w-4" /> 繼續飛
          </button>
          <button className="btn" onClick={onRestart}>
            <RestartIcon className="h-4 w-4" /> 重頭嚟過
          </button>
          <button className="btn btn-ghost" onClick={onMenu}>
            <HomeIcon className="h-4 w-4" /> 回主頁
          </button>
        </div>
      </div>
    </div>
  );
}

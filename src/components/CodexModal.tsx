"use client";

import { LANDMARKS } from "@/lib/game/constants";
import { CloseIcon } from "./icons";

type CodexModalProps = {
  unlocked: string[];
  onClose: () => void;
};

export default function CodexModal({ unlocked, onClose }: CodexModalProps) {
  return (
    <div className="absolute inset-0 z-40 flex items-end justify-center overflow-y-auto scroll-thin bg-[rgba(63,50,34,0.42)] p-2 sm:items-center sm:p-6">
      <div className="paper rise relative w-full max-w-3xl rounded-[24px] p-4 sm:p-6" data-testid="codex">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="eyebrow">維港立體紙雕</div>
            <h2 className="text-[22px] font-bold leading-tight">香港地標圖鑑</h2>
            <p className="mt-0.5 text-[11px] text-[var(--ink-soft)]">
              飛過就會彈起，解鎖咗 {unlocked.length}/{LANDMARKS.length} 個。
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="關閉" data-testid="codex-close">
            <CloseIcon />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {LANDMARKS.map((item) => {
            const found = unlocked.includes(item.id);
            return (
              <div
                key={item.id}
                className={`relative overflow-hidden rounded-xl border px-2.5 py-2.5 ${
                  found ? "border-[var(--line-strong)] bg-[var(--paper)]" : "border-dashed border-[var(--line)] bg-[var(--paper-2)]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-[13px] font-bold"
                    style={{
                      background: found ? item.accent : "#e8dcc6",
                      color: found ? item.ink : "#b3a087",
                      borderColor: found ? item.ink : "#d6c8ae",
                    }}
                  >
                    {found ? item.name.slice(0, 1) : "?"}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[12px] font-bold text-[var(--ink)]">
                      {found ? item.name : "未發現"}
                    </div>
                    <div className="truncate text-[9px] font-semibold tracking-wider text-[var(--ink-faint)]">
                      {found ? item.en : "飛過去就會彈起"}
                    </div>
                  </div>
                </div>
                {found ? (
                  <p className="mt-1.5 line-clamp-3 text-[10px] leading-snug text-[var(--ink-soft)]">{item.blurb}</p>
                ) : (
                  <div className="mt-2 h-1.5 w-2/3 rounded-full bg-[rgba(63,50,34,0.12)]" />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

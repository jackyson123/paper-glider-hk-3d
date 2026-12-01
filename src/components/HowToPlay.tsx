"use client";

import { CloseIcon } from "./icons";

type HowToPlayProps = {
  onClose: () => void;
};

const rows = [
  { key: "↑ / W", touch: "手指向上拖", text: "拉高機頭爬升，記住爬升會消耗速度" },
  { key: "↓ / S", touch: "手指向下拖", text: "俯衝換速度，低飛可以閃桅杆" },
  { key: "← → / A D", touch: "左右拖", text: "側傾轉向，追金色風環" },
  { key: "Space", touch: "按住蓄力", text: "加速衝刺；起飛前長按就係蓄力" },
];

export default function HowToPlay({ onClose }: HowToPlayProps) {
  return (
    <div className="absolute inset-0 z-40 flex items-end justify-center overflow-y-auto scroll-thin bg-[rgba(63,50,34,0.42)] p-2 sm:items-center sm:p-6">
      <div className="paper rise relative w-full max-w-xl rounded-[24px] p-4 sm:p-6" data-testid="howto">
        <div className="flex items-start justify-between">
          <div>
            <div className="eyebrow">一摺一拋</div>
            <h2 className="text-[22px] font-bold leading-tight">點樣飛</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="關閉" data-testid="howto-close">
            <CloseIcon />
          </button>
        </div>

        <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--ink-soft)]">
          由山頂拋出紙飛機，一路滑過維港。穿金色風環儲連環倍數，食上升氣流補高度同速度；
          撞海鷗、撞渡輪桅杆或者跌落海就完。
        </p>

        <div className="mt-3 divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)]">
          {rows.map((row) => (
            <div key={row.key} className="grid grid-cols-[86px_1fr] items-center gap-2 bg-[var(--paper)] px-3 py-2">
              <div className="rounded-md border border-[var(--line-strong)] bg-[var(--paper-2)] px-1.5 py-1 text-center text-[10px] font-bold">
                {row.key}
              </div>
              <div>
                <div className="text-[11.5px] font-bold text-[var(--ink)]">{row.text}</div>
                <div className="text-[9.5px] font-semibold text-[var(--ink-faint)]">手機：{row.touch}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-[10.5px] text-[var(--ink-soft)]">
          <div className="rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-2.5 py-2">
            <b className="text-[var(--ink)]">得分</b>：距離 + 穿環。連續穿環倍數最高 ×8，正中環心額外 +60。
          </div>
          <div className="rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-2.5 py-2">
            <b className="text-[var(--ink)]">圖鑑</b>：飛過兩岸地標就會彈起，自動記錄落部機。
          </div>
        </div>

        <button className="btn btn-primary mt-4 w-full py-3" onClick={onClose}>
          明白，飛喇
        </button>
      </div>
    </div>
  );
}

// SPDX-License-Identifier: GPL-3.0-or-later
/** The History Menu's button at the entry line's right end (history.ts). */
export function HistoryButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="History Menu"
      title="History Menu"
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onClick}
      className="absolute bottom-[1cqw] right-[1.6cqw] cursor-pointer border border-casRule bg-casScreen px-[1cqw] font-casui text-[3.6cqw] leading-tight text-casInk hover:bg-casRowAlt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/60"
    >
      ☰
    </button>
  );
}

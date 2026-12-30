import { useRef, useState, type ReactNode } from "react";

const min = 160,
  max = 420;
const key = "cher.sidebarWidth";
function clamp(width: number) {
  return Math.round(Math.min(max, Math.max(min, width)));
}
function defaultWidth() {
  return Math.max(190, Math.min(260, Math.round(innerWidth * 0.17)));
}

export function Sidebar({ children }: { children: ReactNode }) {
  const [width, setWidth] = useState(() => {
    try {
      const value = Number(localStorage.getItem(key));
      if (value >= min && value <= max) return value;
    } catch {
      /* The sidebar still works without preference storage. */
    }
    return defaultWidth();
  });
  const [draft, setDraft] = useState<number>();
  const start = useRef<number | null>(null);
  function commit(value: number) {
    const next = clamp(value);
    setWidth(next);
    try {
      localStorage.setItem(key, String(next));
    } catch {
      /* Session only. */
    }
  }
  return (
    <div className="sidebar" style={{ width: draft ?? width }}>
      <aside id="question-list">{children}</aside>
      <div
        className="sidebar-handle"
        role="separator"
        aria-label="Questions sidebar width"
        aria-orientation="vertical"
        aria-controls="question-list"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={draft ?? width}
        tabIndex={0}
        title="Drag to resize · Double-click to reset"
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          start.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (
            start.current !== null &&
            e.currentTarget.hasPointerCapture(e.pointerId)
          )
            setDraft(clamp(width + e.clientX - start.current));
        }}
        onPointerUp={(e) => {
          if (
            start.current !== null &&
            e.currentTarget.hasPointerCapture(e.pointerId)
          )
            commit(width + e.clientX - start.current);
        }}
        onLostPointerCapture={() => {
          start.current = null;
          setDraft(undefined);
        }}
        onDoubleClick={() => commit(defaultWidth())}
        onKeyDown={(e) => {
          switch (e.key) {
            case "ArrowLeft":
              commit(width - 16);
              break;
            case "ArrowRight":
              commit(width + 16);
              break;
            case "Home":
              commit(min);
              break;
            case "End":
              commit(max);
              break;
            case "Enter":
              commit(defaultWidth());
              break;
            default:
              return;
          }
          e.preventDefault();
        }}
      />
    </div>
  );
}

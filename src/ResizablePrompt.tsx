import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export function ResizablePrompt({
  children,
  height,
  onResize,
}: {
  children: ReactNode;
  height?: number | null;
  onResize: (height: number | null) => void;
}) {
  const content = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; height: number } | null>(null);
  const [natural, setNatural] = useState(0);
  const [draft, setDraft] = useState<number>();
  // Measure the untrimmed content so math, fonts and line wrapping affect the range.
  useLayoutEffect(() => {
    const node = content.current!;
    const measure = () => setNatural(node.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const limit = draft ?? height;
  const current = Math.min(natural, limit ?? natural);
  function clamp(value: number) {
    return Math.max(0, Math.min(natural, Math.round(value)));
  }
  function finish(value: number) {
    const size = clamp(value);
    onResize(size === natural ? null : size);
  }
  return (
    <>
      <section
        id="question-content"
        className="prompt"
        aria-label="Question text"
        aria-hidden={current === 0}
        tabIndex={current > 0 && current < natural ? 0 : -1}
        style={{ maxHeight: limit ?? undefined }}
      >
        <div ref={content} className="prompt-body">
          {children}
        </div>
      </section>
      <div
        role="separator"
        aria-label="Question height"
        aria-controls="question-content"
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={natural}
        aria-valuenow={current}
        tabIndex={0}
        className="divider"
        title="Drag to resize question · Double-click to collapse or expand"
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, height: current };
        }}
        onPointerMove={(e) => {
          if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId))
            return;
          setDraft(clamp(drag.current.height + e.clientY - drag.current.y));
        }}
        onPointerUp={(e) => {
          if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId))
            return;
          const delta = e.clientY - drag.current.y;
          if (delta) finish(drag.current.height + delta);
        }}
        onLostPointerCapture={() => {
          drag.current = null;
          setDraft(undefined);
        }}
        onDoubleClick={() => onResize(current === 0 ? null : 0)}
        onKeyDown={(e) => {
          switch (e.key) {
            case "ArrowUp":
              finish(current - 32);
              break;
            case "ArrowDown":
              finish(current + 32);
              break;
            case "Home":
              onResize(0);
              break;
            case "End":
              onResize(null);
              break;
            case "Enter":
              onResize(current === 0 ? null : 0);
              break;
            default:
              return;
          }
          e.preventDefault();
        }}
      />
    </>
  );
}

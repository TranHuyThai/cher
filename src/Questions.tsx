import { useRef, useState, type PointerEvent } from "react";
import { GripVertical, Plus, Trash2 } from "lucide-react";
import type { Question } from "./storage";

type Props = {
  questions: Question[];
  index: number;
  open: (index: number) => void;
  add: () => void;
  replace: (questions: Question[]) => void;
};

export function Questions({ questions, index, open, add, replace }: Props) {
  const confirm = useRef<HTMLDialogElement>(null);
  const [deleting, setDeleting] = useState<Question>();
  const [target, setTarget] = useState<number>();
  const startY = useRef<number | undefined>(undefined);
  const dragged = useRef(false);

  // Include gaps between rows and a little space beyond the first and last.
  function destination(e: PointerEvent<HTMLButtonElement>) {
    const nav = e.currentTarget.closest("nav")!;
    const bounds = nav.getBoundingClientRect();
    if (e.clientX < bounds.left - 24 || e.clientX > bounds.right + 24) return;
    const rows = Array.from(nav.querySelectorAll(".question-row"), (row) =>
      row.getBoundingClientRect(),
    );
    if (
      e.clientY < rows[0].top - 24 ||
      e.clientY > rows[rows.length - 1].bottom + 24
    )
      return;
    return rows.findIndex(
      (row, i) =>
        i === rows.length - 1 || e.clientY < (row.bottom + rows[i + 1].top) / 2,
    );
  }

  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= questions.length) return;
    const next = questions.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    replace(next);
  }

  return (
    <nav aria-label="Questions">
      <h2>Questions</h2>
      {questions.map((item, i) => (
        <div
          key={item.id}
          className="question-row"
          data-target={target === i || undefined}
        >
          <button
            className="select-question"
            aria-current={i === index ? "page" : undefined}
            aria-label={item.label}
            title={
              item.promptMarkdown + "\nDrag to reorder or use Alt + Up/Down"
            }
            onClick={(e) => {
              if (!dragged.current || e.detail === 0) open(i);
            }}
            onKeyDown={(e) => {
              if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
                e.preventDefault();
                move(i, i + (e.key === "ArrowUp" ? -1 : 1));
              }
            }}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              dragged.current = false;
              startY.current = e.clientY;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (
                startY.current === undefined ||
                !e.currentTarget.hasPointerCapture(e.pointerId)
              )
                return;
              if (!dragged.current && Math.abs(e.clientY - startY.current) < 5)
                return;
              dragged.current = true;
              const scroller = e.currentTarget.closest("aside,dialog")!;
              const rect = scroller.getBoundingClientRect();
              if (e.clientY < rect.top + 32) scroller.scrollTop -= 12;
              if (e.clientY > rect.bottom - 32) scroller.scrollTop += 12;
              setTarget(destination(e));
            }}
            onPointerUp={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const to = destination(e);
              if (dragged.current && to !== undefined) move(i, to);
              setTarget(undefined);
            }}
            onLostPointerCapture={() => {
              startY.current = undefined;
              setTarget(undefined);
            }}
          >
            <GripVertical aria-hidden />
            <span>
              {item.label}
              <small>
                {item.promptMarkdown.replace(/^#+\s*/, "") || "Untitled"}
              </small>
            </span>
          </button>
          <button
            className="delete-question"
            aria-label={"Delete " + item.label}
            title="Delete question"
            onClick={() => {
              setDeleting(item);
              confirm.current?.showModal();
            }}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <div className="add">
        <button aria-label="Add question" title="Add question" onClick={add}>
          <Plus />
        </button>
      </div>
      <dialog className="confirm" ref={confirm} aria-label="Confirm deletion">
        <h2>Delete {deleting?.label}?</h2>
        <p>This will remove the question and its answer.</p>
        <form method="dialog">
          <button autoFocus>Cancel</button>
          <button
            type="button"
            onClick={() => {
              confirm.current?.close();
              replace(questions.filter((q) => q !== deleting));
            }}
          >
            Delete
          </button>
        </form>
      </dialog>
    </nav>
  );
}

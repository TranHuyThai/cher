import { useRef, useState } from "react";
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
          data-position={i}
          data-target={target === i || undefined}
        >
          <button
            className="select-question"
            aria-current={i === index ? "page" : undefined}
            title="Drag to reorder or use Alt + Up/Down"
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
              const row = document
                .elementFromPoint(e.clientX, e.clientY)
                ?.closest<HTMLElement>("[data-position]");
              setTarget(row ? Number(row.dataset.position) : undefined);
            }}
            onPointerUp={() => {
              if (target !== undefined) move(i, target);
              setTarget(undefined);
            }}
            onLostPointerCapture={() => {
              startY.current = undefined;
              setTarget(undefined);
            }}
          >
            <GripVertical aria-hidden />
            {item.label}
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

import { useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  Trash2,
  Type,
  Eye,
  Pencil,
} from "lucide-react";
import { Rendered } from "./Rendered";
import type { Question, WorkingPage } from "./storage";

export function WorkingPages({
  q,
  change,
}: {
  q: Question;
  change: (patch: Partial<Question>) => void;
}) {
  const [index, select] = useState(0);
  const [preview, setPreview] = useState(true);
  const confirm = useRef<HTMLDialogElement>(null);
  // Keep the original answer field as page one for existing booklets.
  const pages = [
    { id: q.firstPageId ?? q.id + "-answer", markdown: q.answerMarkdown },
    ...(q.extraPages ?? []),
  ];
  const page = pages[index];
  function store([first, ...extraPages]: WorkingPage[]) {
    change({
      answerMarkdown: first.markdown,
      firstPageId: first.id,
      extraPages,
    });
  }
  function go(next: number) {
    setPreview(true);
    select(next);
  }
  function add() {
    store([...pages, { id: crypto.randomUUID(), markdown: "" }]);
    go(pages.length);
  }
  function remove() {
    confirm.current?.close();
    if (pages.length === 1) return;
    store(pages.filter((item) => item.id !== page.id));
    go(Math.min(index, pages.length - 2));
  }
  function updatePage(markdown: string) {
    store(pages.map((item) => (item === page ? { ...page, markdown } : item)));
  }
  return (
    <section className="working" data-block={page.id}>
      <div className="row">
        <h2>Your working</h2>
        <div className="page-controls" role="group" aria-label="Working pages">
          <button
            title="Previous page"
            aria-label="Previous page"
            disabled={index === 0}
            onClick={() => go(index - 1)}
          >
            <ChevronLeft />
          </button>
          <span aria-live="polite">
            {index + 1} / {pages.length}
          </span>
          <button
            title="Next page"
            aria-label="Next page"
            disabled={index === pages.length - 1}
            onClick={() => go(index + 1)}
          >
            <ChevronRight />
          </button>
          <button title="Add page" aria-label="Add page" onClick={add}>
            <FilePlus2 />
          </button>
          <button
            title="Delete page"
            aria-label="Delete page"
            disabled={pages.length === 1}
            onClick={() => confirm.current?.showModal()}
          >
            <Trash2 />
          </button>
        </div>
        <button onClick={() => setPreview(!preview)}>
          {preview ? (
            <>
              <Type /> Edit
            </>
          ) : (
            <>
              <Eye /> Preview
            </>
          )}
        </button>
        <button
          disabled
          title="Handwriting coming later"
          aria-label="Handwriting coming later"
        >
          <Pencil />
        </button>
      </div>
      {preview ? (
        <div
          className="answer"
          role="region"
          aria-label="Answer preview"
          title="Double-click to edit"
          onDoubleClick={() => setPreview(false)}
          tabIndex={0}
        >
          <Rendered
            answer
            source={
              page.markdown ||
              "Double-click here or choose Edit to start writing."
            }
          />
        </div>
      ) : (
        <div className="answer-editor" data-value={page.markdown}>
          <textarea
            autoFocus
            aria-label="Your working"
            placeholder="Start typing your solution here..."
            value={page.markdown}
            onChange={(e) => updatePage(e.target.value)}
          />
        </div>
      )}
      <dialog
        className="confirm"
        ref={confirm}
        aria-label="Delete working page"
      >
        <h2>Delete working page {index + 1}?</h2>
        <p>This will remove the working on this page.</p>
        <form method="dialog">
          <button autoFocus>Cancel</button>
          <button type="button" onClick={remove}>
            Delete
          </button>
        </form>
      </dialog>
    </section>
  );
}

import { Rendered } from "./Rendered";
import { Sidebar } from "./Sidebar";
import { WorkingPages } from "./WorkingPages";
import { ResizablePrompt } from "./ResizablePrompt";
import { Questions } from "./Questions";
import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, Save, PanelLeft, SquarePen, Menu, X } from "lucide-react";
import "@fontsource-variable/inter";
import "katex/dist/katex.min.css";
import "./style.css";
import { Library } from "./Library";
import { useBook, type Booklet, type Question } from "./storage";

function Workspace({
  q,
  index,
  change,
}: {
  q: Question;
  index: number;
  change: (patch: Partial<Question>) => void;
}) {
  const [editPrompt, setEditPrompt] = useState(!q.promptMarkdown);
  return (
    <article>
      <div className="metadata">
        <span>QUESTION {index + 1}</span>
        {q.sourcePage !== null && <span>Page {q.sourcePage}</span>}
        <button
          title={editPrompt ? "View question" : "Edit question"}
          aria-label={editPrompt ? "Done" : "Edit question"}
          onClick={() => setEditPrompt(!editPrompt)}
        >
          {editPrompt ? "Done" : <SquarePen />}
        </button>
      </div>
      <div data-block={q.id + "-prompt"}>
        {editPrompt ? (
          <textarea
            autoFocus
            aria-label="Question prompt"
            placeholder="Write your question in Markdown…"
            value={q.promptMarkdown}
            onChange={(e) => change({ promptMarkdown: e.target.value })}
          />
        ) : (
          <ResizablePrompt
            height={q.promptHeight}
            onResize={(promptHeight) => change({ promptHeight })}
          >
            <Rendered source={q.promptMarkdown || "Untitled question"} />
          </ResizablePrompt>
        )}
      </div>
      <WorkingPages q={q} change={change} />
    </article>
  );
}

function Editor({
  initial,
  path,
  back,
}: {
  initial: Booklet;
  path: string;
  back: () => void;
}) {
  const { book, update, save, flushChanges, status, savedAt, error } = useBook(
    initial,
    path,
  );
  const lastSave = savedAt == null ? null : new Date(savedAt);
  const [index, select] = useState(0);
  const drawer = useRef<HTMLDialogElement>(null);
  const q = book.questions[index];
  function open(i: number) {
    drawer.current?.close();
    select(i);
  }
  function add() {
    const next = book.questions.length;
    update({
      ...book,
      questions: [
        ...book.questions,
        {
          id: crypto.randomUUID(),
          label: "Q" + (next + 1),
          sourcePage: null,
          promptMarkdown: "",
          answerMarkdown: "",
        },
      ],
    });
    open(next);
  }
  const [collapsed, setCollapsed] = useState(false);
  function replace(items: Question[]) {
    const questions = items.map((item, i) => ({
      ...item,
      label: "Q" + (i + 1),
    }));
    const active = questions.findIndex((item) => item.id === q?.id);
    select(
      active >= 0 ? active : Math.max(0, Math.min(index, questions.length - 1)),
    );
    update({ ...book, questions });
  }
  const toggle = (
    <button
      className="sidebar-toggle"
      aria-label={collapsed ? "Show sidebar" : "Hide sidebar"}
      aria-expanded={!collapsed}
      title={collapsed ? "Show sidebar" : "Hide sidebar"}
      onClick={() => setCollapsed(!collapsed)}
    >
      <PanelLeft />
    </button>
  );
  const navigation = (
    <Questions
      questions={book.questions}
      index={index}
      open={open}
      add={add}
      replace={replace}
    />
  );
  return (
    <>
      <header>
        <button
          title="Back to Library"
          aria-label="Back to Library"
          onClick={async () => {
            if (await flushChanges()) back();
          }}
        >
          <ArrowLeft />
        </button>
        <button
          className="mobile"
          aria-label="Open questions"
          onClick={() => drawer.current?.showModal()}
        >
          <Menu />
        </button>
        <h1 className="editor-title" title={book.title}>
          {book.title}
        </h1>
        <span role="status">
          {status}
          {status === "Saved" &&
            lastSave &&
            Number.isFinite(lastSave.getTime()) && (
              <time
                dateTime={lastSave.toISOString()}
                title={lastSave.toLocaleString()}
              >
                {" "}
                {lastSave.toLocaleTimeString()}
              </time>
            )}
        </span>
        <button title="Save" aria-label="Save" onClick={() => void save()}>
          <Save />
        </button>
      </header>
      {error && <div role="alert">{error}</div>}
      <main className={collapsed ? "collapsed" : ""}>
        {collapsed && toggle}
        <Sidebar>
          {!collapsed && toggle}
          {navigation}
        </Sidebar>
        <dialog ref={drawer}>
          <button
            aria-label="Close questions"
            onClick={() => drawer.current?.close()}
          >
            <X />
          </button>
          {navigation}
        </dialog>
        {q ? (
          <Workspace
            key={q.id}
            q={q}
            index={index}
            change={(patch) =>
              update({
                ...book,
                questions: book.questions.map((item) =>
                  item === q ? { ...q, ...patch } : item,
                ),
              })
            }
          />
        ) : (
          <button onClick={add}>Add your first question</button>
        )}
      </main>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <Library
    editor={(initial, path, back) => (
      <Editor initial={initial} path={path} back={back} />
    )}
  />,
);

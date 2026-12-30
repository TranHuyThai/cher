import breaks from "remark-breaks";
import { answerSpacing } from "./answerSpacing";
import { ResizablePrompt } from "./ResizablePrompt";
import { Questions } from "./Questions";
import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import Markdown from "react-markdown";
import math from "remark-math";
import katex from "rehype-katex";
import {
  BookOpen,
  Save,
  PanelLeft,
  SquarePen,
  Type,
  Pencil,
  Eye,
  Menu,
  X,
} from "lucide-react";
import "@fontsource-variable/inter";
import "katex/dist/katex.min.css";
import "./style.css";
import { load, useBook, type Booklet, type Question } from "./storage";

function Rendered({
  source,
  answer = false,
}: {
  source: string;
  answer?: boolean;
}) {
  return (
    <Markdown
      skipHtml
      remarkPlugins={answer ? [math, breaks, answerSpacing] : [math]}
      rehypePlugins={[katex]}
      components={{
        img: ({ alt }) => <span>{alt}</span>,
        a: ({ children }) => <span>{children}</span>,
      }}
    >
      {source}
    </Markdown>
  );
}

function Workspace({
  q,
  index,
  change,
}: {
  q: Question;
  index: number;
  change: (patch: Partial<Question>) => void;
}) {
  const [preview, setPreview] = useState(true);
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
      <section className="working" data-block={q.id + "-answer"}>
        <div className="row">
          <h2>Your working</h2>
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
                q.answerMarkdown ||
                "Double-click here or choose Edit to start writing."
              }
            />
          </div>
        ) : (
          <div className="answer-editor" data-value={q.answerMarkdown}>
            <textarea
              autoFocus
              aria-label="Your working"
              placeholder="Start typing your solution here..."
              value={q.answerMarkdown}
              onChange={(e) => change({ answerMarkdown: e.target.value })}
            />
          </div>
        )}
      </section>
    </article>
  );
}

function App({ initial }: { initial: Booklet }) {
  const { book, update, save, status, savedAt, error } = useBook(initial);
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
          className="mobile"
          aria-label="Open questions"
          onClick={() => drawer.current?.showModal()}
        >
          <Menu />
        </button>
        <button
          className="sidebar-toggle"
          aria-label={collapsed ? "Show sidebar" : "Hide sidebar"}
          aria-expanded={!collapsed}
          title={collapsed ? "Show sidebar" : "Hide sidebar"}
          onClick={() => setCollapsed(!collapsed)}
        >
          <PanelLeft />
        </button>
        <BookOpen className="logo" />
        <h1>cher</h1>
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
        <aside>{navigation}</aside>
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

const root = createRoot(document.getElementById("root")!);
function start() {
  root.render(<p>Loading booklet…</p>);
  load()
    .then((initial) => root.render(<App initial={initial} />))
    .catch((e) =>
      root.render(
        <div role="alert">
          Could not load booklet. {String(e)}{" "}
          <button onClick={start}>Retry</button>
        </div>,
      ),
    );
}
start();

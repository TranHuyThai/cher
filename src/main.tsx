import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import Markdown from "react-markdown";
import math from "remark-math";
import katex from "rehype-katex";
import { BookOpen, Save, Plus, Type, Pencil, Eye, Menu, X } from "lucide-react";
import "@fontsource-variable/inter";
import "katex/dist/katex.min.css";
import "./style.css";
import { load, useBook, type Booklet, type Question } from "./storage";

function Rendered({ source }: { source: string }) {
  return (
    <Markdown
      skipHtml
      remarkPlugins={[math]}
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
  const [preview, setPreview] = useState(false);
  const [editPrompt, setEditPrompt] = useState(!q.promptMarkdown);
  return (
    <article>
      <div className="metadata">
        <span>QUESTION {index + 1}</span>
        {q.sourcePage !== null ? (
          <span>Page {q.sourcePage}</span>
        ) : (
          <button onClick={() => setEditPrompt(!editPrompt)}>
            {editPrompt ? "Done" : "Edit question"}
          </button>
        )}
      </div>
      <section className="prompt" data-block={q.id + "-prompt"}>
        {editPrompt ? (
          <textarea
            autoFocus
            aria-label="Question prompt"
            placeholder="Write your question in Markdown…"
            value={q.promptMarkdown}
            onChange={(e) => change({ promptMarkdown: e.target.value })}
          />
        ) : (
          <Rendered source={q.promptMarkdown || "Untitled question"} />
        )}
      </section>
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
          <div className="answer">
            <Rendered source={q.answerMarkdown || "Nothing to preview yet."} />
          </div>
        ) : (
          <textarea
            aria-label="Your working"
            placeholder="Start typing your solution here..."
            value={q.answerMarkdown}
            onChange={(e) => change({ answerMarkdown: e.target.value })}
          />
        )}
      </section>
    </article>
  );
}

function App({ initial }: { initial: Booklet }) {
  const { book, update, save, status, error } = useBook(initial);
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
  const navigation = (
    <nav aria-label="Questions">
      <h2>Questions</h2>
      {book.questions.map((item, i) => (
        <button
          key={item.id}
          aria-current={i === index ? "page" : undefined}
          onClick={() => open(i)}
        >
          {item.label}
        </button>
      ))}
      <div className="add">
        <button aria-label="Add question" title="Add question" onClick={add}>
          <Plus />
        </button>
      </div>
    </nav>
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
        <BookOpen className="logo" />
        <h1>cher</h1>
        <span role="status">{status}</span>
        <button title="Save" aria-label="Save" onClick={() => void save()}>
          <Save />
        </button>
      </header>
      {error && <div role="alert">{error}</div>}
      <main>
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

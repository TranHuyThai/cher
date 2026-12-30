import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef, useState } from "react";
import sample from "./sample.json";

export type WorkingPage = { id: string; markdown: string };
export type Question = Omit<(typeof sample.questions)[number], "sourcePage"> & {
  sourcePage: number | null;
  firstPageId?: string;
  extraPages?: WorkingPage[];
  promptHeight?: number | null;
};
export type Booklet = Omit<typeof sample, "questions"> & {
  savedAt?: number | null;
  questions: Question[];
};

const native = isTauri();
const key = "cher.booklet.v1";
function validPages(q: Question) {
  const ids = new Set<string>();
  const pages = q.extraPages ?? [];
  if (!Array.isArray(pages)) return false;
  for (const page of [
    { id: q.firstPageId ?? q.id + "-answer", markdown: q.answerMarkdown },
    ...pages,
  ]) {
    if (
      typeof page?.id !== "string" ||
      !page.id.trim() ||
      ids.has(page.id) ||
      typeof page.markdown !== "string"
    )
      return false;
    ids.add(page.id);
  }
  return true;
}
function browserBook(): Booklet {
  const raw = localStorage.getItem(key);
  if (raw === null) return sample;
  const book = JSON.parse(raw);
  if (
    book.schemaVersion !== 1 ||
    !Number.isInteger(book.revision) ||
    !Array.isArray(book.questions) ||
    !book.questions.every(
      (q: Question) =>
        typeof q.id === "string" &&
        typeof q.promptMarkdown === "string" &&
        validPages(q),
    )
  )
    throw Error("Invalid browser booklet");
  return book;
}
export async function load(): Promise<Booklet> {
  return native ? invoke<Booklet>("load_booklet") : browserBook();
}

async function write(book: Booklet) {
  if (native) return invoke<number>("save_booklet", { book });
  if (browserBook().revision !== book.revision)
    throw Error("Changed in another tab. Copy your edits before reloading.");
  const revision = book.revision + 1;
  localStorage.setItem(key, JSON.stringify({ ...book, revision }));
  return revision;
}

export function useBook(initial: Booklet) {
  const [book, render] = useState(initial);
  const [status, setStatus] = useState("Saved");
  const [savedAt, setSavedAt] = useState(initial.savedAt);
  const [error, setError] = useState("");
  const latest = useRef(initial);
  const saved = useRef(initial);
  const revision = useRef(initial.revision);
  const timer = useRef<number>(undefined);
  const deadline = useRef<number>(undefined);
  const pending = useRef<Promise<boolean> | null>(null);

  // Only one writer. If typing continues during a write, drain the newest snapshot next.
  function save(): Promise<boolean> {
    window.clearTimeout(timer.current);
    window.clearTimeout(deadline.current);
    deadline.current = undefined;
    if (pending.current) return pending.current;
    setStatus("Saving…");
    setError("");
    async function drain() {
      try {
        do {
          const snapshot = latest.current;
          const timestamp = Date.now();
          revision.current = await write({
            ...snapshot,
            savedAt: timestamp,
            revision: revision.current,
          });
          saved.current = snapshot;
          setSavedAt(timestamp);
        } while (latest.current !== saved.current);
        window.clearTimeout(timer.current);
        window.clearTimeout(deadline.current);
        deadline.current = undefined;
        setStatus("Saved");
        return true;
      } catch (e) {
        setStatus("Save failed");
        setError(String(e));
        return false;
      } finally {
        pending.current = null;
      }
    }
    pending.current = drain();
    return pending.current;
  }
  function update(next: Booklet) {
    latest.current = next;
    render(next);
    setStatus("Unsaved");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(save, 500);
    // Continuous typing must not postpone autosave indefinitely.
    deadline.current ??= window.setTimeout(save, 5000);
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save();
      }
    }
    function flush() {
      if (latest.current !== saved.current) void save();
    }
    function onVisibilityChange() {
      if (document.hidden) flush();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("keydown", shortcut);
    window.addEventListener("pagehide", flush);
    const listener =
      native &&
      getCurrentWindow().onCloseRequested(async (event) => {
        event.preventDefault();
        if (
          (latest.current === saved.current && !pending.current) ||
          (await save())
        )
          await getCurrentWindow().destroy();
      });
    listener &&
      listener.catch((e) =>
        setError("Close protection unavailable: " + String(e)),
      );
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("keydown", shortcut);
      window.removeEventListener("pagehide", flush);
      if (listener) void listener.then((remove) => remove());
    };
  }, []);
  return { book, update, save, status, savedAt, error };
}

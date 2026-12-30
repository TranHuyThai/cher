import { invoke, isTauri } from "@tauri-apps/api/core";
import sample from "./sample.json";
import type { Booklet, Question } from "./storage";

export type Entry = {
  path: string;
  name: string;
  folder: boolean;
  modified: number;
};
export type Change =
  | { op: "create"; parent: string; name: string; folder: boolean }
  | { op: "move"; path: string; parent: string }
  | { op: "rename"; path: string; name: string }
  | { op: "delete"; path: string };

export function parentOf(path: string) {
  return path.substring(0, path.lastIndexOf("/"));
}
export function inside(path: string, folder: string) {
  return path === folder || path.startsWith(folder + "/");
}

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
function validate(book: Booklet) {
  if (
    !book.id ||
    !book.title ||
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

// Codespaces browser preview has no native filesystem. Commit each change in one storage write.
type LocalEntry = Entry & { book?: Booklet };
const key = "cher.library.v1";
function browserLibrary(): LocalEntry[] {
  const raw = localStorage.getItem(key);
  if (raw !== null) {
    const entries: LocalEntry[] = JSON.parse(raw);
    if (!Array.isArray(entries)) throw Error("Invalid library");
    for (const entry of entries) {
      if (typeof entry.path !== "string" || typeof entry.name !== "string")
        throw Error("Invalid library item");
      if (!entry.folder) validate(entry.book!);
    }
    return entries;
  }
  const old = localStorage.getItem("cher.booklet.v1");
  const book = validate(old === null ? sample : JSON.parse(old));
  const initial = [
    {
      path: "initial.cher",
      name: book.title,
      folder: false,
      modified: book.savedAt ?? Date.now(),
      book,
    },
  ];
  localStorage.setItem(key, JSON.stringify(initial));
  return initial;
}
function lookup(entries: LocalEntry[], path: string) {
  const item = entries.find((e) => e.path === path);
  if (!item) throw Error("Item no longer exists");
  return item;
}

export async function listLibrary(): Promise<Entry[]> {
  return isTauri() ? invoke<Entry[]>("list_library") : browserLibrary();
}
export async function load(path: string): Promise<Booklet> {
  if (isTauri()) return invoke<Booklet>("load_booklet", { path });
  return validate(lookup(browserLibrary(), path).book!);
}
export async function write(path: string, book: Booklet) {
  if (isTauri()) return invoke<number>("save_booklet", { path, book });
  const entries = browserLibrary();
  const item = lookup(entries, path);
  if (item.book?.id !== book.id || item.book.revision !== book.revision)
    throw Error("Changed in another tab. Copy your edits before reloading.");
  item.book = { ...validate(book), revision: book.revision + 1 };
  item.modified = Date.now();
  localStorage.setItem(key, JSON.stringify(entries));
  return item.book.revision;
}

export async function changeLibrary(change: Change) {
  if (isTauri()) return invoke<void>("change_library", { change });
  let entries = browserLibrary();
  const item =
    change.op === "create" ? undefined : lookup(entries, change.path);
  if (change.op === "delete") {
    entries = entries.filter((e) => !inside(e.path, change.path));
  } else {
    const parent =
      change.op === "rename" ? parentOf(change.path) : change.parent;
    const name = change.op === "move" ? item!.name : change.name;
    if (
      !name ||
      name.trim() !== name ||
      /[<>:"/\\|?*\x00-\x1f]|^\.|\.$|\.cher$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(
        name,
      ) ||
      new TextEncoder().encode(name).length > 160
    )
      throw Error("Choose a portable name without reserved characters.");
    if (parent && !lookup(entries, parent).folder)
      throw Error("Invalid destination");
    if (item && inside(parent, item.path))
      throw Error("Cannot move a folder into itself");
    if (
      entries.some(
        (e) =>
          e !== item &&
          parentOf(e.path) === parent &&
          e.name.toLowerCase() === name.toLowerCase(),
      )
    )
      throw Error("That name is already in use here");
    const prefix = parent ? parent + "/" : "";
    if (change.op === "create") {
      const id = crypto.randomUUID();
      const book = change.folder
        ? undefined
        : { schemaVersion: 1, id, title: name, questions: [], revision: 0 };
      entries.push({
        name,
        folder: change.folder,
        path: prefix + (book ? id + ".cher" : name),
        modified: Date.now(),
        book,
      });
    } else if (item) {
      const from = item.path;
      const to = prefix + (item.folder ? name : from.split("/").pop());
      for (const e of entries)
        if (inside(e.path, from)) e.path = to + e.path.slice(from.length);
      item.name = name;
      if (item.book && change.op === "rename") {
        item.book.title = name;
        item.book.revision++;
        item.modified = Date.now();
      }
    }
  }
  localStorage.setItem(key, JSON.stringify(entries));
}

import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";
import {
  BookOpen,
  ChevronRight,
  Clock3,
  Ellipsis,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  House,
  PanelLeft,
  Pencil,
  Trash2,
  FolderInput,
  X,
} from "lucide-react";
import {
  listLibrary,
  load,
  changeLibrary,
  inside,
  parentOf,
  type Entry,
  type Change,
} from "./libraryStore";
import type { Booklet } from "./storage";
import "./library.css";

function date(timestamp: number) {
  const d = new Date(timestamp);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  now.setDate(now.getDate() - 1);
  return d.toDateString() === now.toDateString()
    ? "Yesterday"
    : d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
}
type Action =
  | { op: "create"; folder: boolean; parent: string }
  | { op: "options" | "move" | "rename" | "delete"; item: Entry };

function Actions({
  action,
  setAction,
  folders,
  refresh,
}: {
  action: Action;
  setAction: (a: Action | null) => void;
  folders: Entry[];
  refresh: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
    dialog.current?.querySelector("input")?.select();
  }, []);
  const item = action.op === "create" ? null : action.item;
  const destinations = item
    ? ["", ...folders.map((f) => f.path)].filter(
        (path) => !inside(path, item.path) && path !== parentOf(item.path),
      )
    : [];
  const kind = (action.op === "create" ? action.folder : action.item.folder)
    ? "folder"
    : "booklet";
  const title =
    action.op === "create"
      ? "New " + kind
      : action.op === "options"
        ? action.item.name
        : action.op === "rename"
          ? "Rename " + kind
          : action.op === "move"
            ? "Move " + kind
            : "Delete " + kind + "?";
  async function submit(form: HTMLFormElement) {
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    let change: Change;
    switch (action.op) {
      case "create":
        change = { ...action, name };
        break;
      case "move":
        change = {
          op: "move",
          path: action.item.path,
          parent: String(data.get("parent")),
        };
        break;
      case "rename":
        change = { op: "rename", path: action.item.path, name };
        break;
      case "delete":
        change = { op: "delete", path: action.item.path };
        break;
      default:
        return;
    }
    setBusy(true);
    try {
      await changeLibrary(change);
      setAction(null);
      await refresh();
    } catch (e) {
      setError(String(e));
      setBusy(false);
    }
  }
  return (
    <dialog
      className="confirm library-dialog"
      aria-label={title}
      ref={dialog}
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else setAction(null);
      }}
    >
      <div className="lib-row">
        <h2>{title}</h2>
        <button
          disabled={busy}
          aria-label="Close"
          onClick={() => setAction(null)}
        >
          <X />
        </button>
      </div>
      {action.op === "options" && item ? (
        <div className="options">
          <button onClick={() => setAction({ op: "rename", item })}>
            <Pencil />
            Rename
          </button>
          <button onClick={() => setAction({ op: "move", item })}>
            <FolderInput />
            Move
          </button>
          <button onClick={() => setAction({ op: "delete", item })}>
            <Trash2 />
            Delete
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(e.currentTarget);
          }}
        >
          {action.op === "delete" ? (
            <p>
              Remove <strong>{item?.name}</strong>
              {item?.folder ? " and all its contents" : ""} from your Library?
            </p>
          ) : action.op === "move" ? (
            <label>
              Destination
              {destinations.length ? (
                <select name="parent">
                  {destinations.map((path) => (
                    <option key={path} value={path}>
                      {path || "Library"}
                    </option>
                  ))}
                </select>
              ) : (
                <p>Create another folder first.</p>
              )}
            </label>
          ) : (
            <label>
              Name
              <input
                autoFocus
                required
                name="name"
                defaultValue={item?.name ?? ""}
              />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="lib-row">
            <button
              type="button"
              disabled={busy}
              onClick={() => setAction(null)}
            >
              Cancel
            </button>
            <button
              className={action.op === "delete" ? "danger" : "primary"}
              disabled={busy || (action.op === "move" && !destinations.length)}
              type="submit"
            >
              {action.op === "create"
                ? "Create"
                : action.op === "rename"
                  ? "Rename"
                  : action.op === "move"
                    ? "Move"
                    : "Delete"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

export function Library({
  editor,
}: {
  editor: (book: Booklet, path: string, back: () => void) => ReactNode;
}) {
  const [entries, setEntries] = useState<Entry[]>();
  const [current, setCurrent] = useState("");
  const [recent, setRecent] = useState(false);
  const opening = useRef(false);
  const dragging = useRef<Entry | null>(null);
  const [over, setOver] = useState<HTMLElement | null>(null);
  const [moving, setMoving] = useState(false);
  const [opened, setOpened] = useState<{ book: Booklet; path: string }>();
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<string[]>([]);
  const [sidebar, setSidebar] = useState(() => window.innerWidth > 800);
  const toggle = (
    <button
      aria-label="Toggle folders"
      title={sidebar ? "Hide folders" : "Show folders"}
      aria-expanded={sidebar}
      onClick={() => setSidebar(!sidebar)}
    >
      <PanelLeft />
    </button>
  );

  async function refresh() {
    setError("");
    try {
      const items = await listLibrary();
      items.sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true }),
      );
      setEntries(items);
      setCurrent((path) => (items.some((e) => e.path === path) ? path : ""));
    } catch (e) {
      setError("Could not load Library. " + String(e));
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  useEffect(() => {
    if (!over) return;
    over.classList.add("drop-target");
    return () => over.classList.remove("drop-target");
  }, [over]);
  if (opened)
    return editor(opened.book, opened.path, () => {
      setOpened(undefined);
      void refresh();
    });
  function visit(path: string, showRecent = false) {
    setCurrent(path);
    setRecent(showRecent);
    setExpanded((prev) => [
      ...new Set([
        ...prev,
        ...folders.filter((f) => inside(path, f.path)).map((f) => f.path),
      ]),
    ]);
    if (window.innerWidth <= 800) setSidebar(false);
  }
  async function open(item: Entry) {
    if (opening.current) return;
    if (item.folder) return visit(item.path);
    opening.current = true;
    try {
      setOpened({ book: await load(item.path), path: item.path });
    } catch (e) {
      setError(String(e));
    } finally {
      opening.current = false;
    }
  }
  const folders = (entries ?? []).filter((e) => e.folder);
  const visible = (entries ?? []).filter((e) => parentOf(e.path) === current);
  const books = recent
    ? (entries ?? [])
        .filter((e) => !e.folder)
        .sort((a, b) => b.modified - a.modified)
    : visible.filter((e) => !e.folder);
  const parts = current ? current.split("/") : [];
  function tree(parent: string): ReactNode {
    return folders
      .filter((f) => parentOf(f.path) === parent)
      .map((f) => {
        const isOpen = expanded.includes(f.path);
        const hasChildren = folders.some(
          (child) => parentOf(child.path) === f.path,
        );
        return (
          <div className="branch" key={f.path}>
            <div
              className="lib-row"
              data-folder={f.path}
              data-selected={current === f.path && !recent}
            >
              {hasChildren ? (
                <button
                  className="disclosure"
                  aria-label={(isOpen ? "Collapse " : "Expand ") + f.name}
                  aria-expanded={isOpen}
                  onClick={() =>
                    setExpanded(
                      isOpen
                        ? expanded.filter((v) => v !== f.path)
                        : [...expanded, f.path],
                    )
                  }
                >
                  <ChevronRight />
                </button>
              ) : (
                <span className="disclosure" />
              )}
              <button onClick={() => visit(f.path)}>
                {current === f.path ? <FolderOpen /> : <Folder />}
                <span>{f.name}</span>
              </button>
            </div>
            {isOpen && tree(f.path)}
          </div>
        );
      });
  }
  function create(folder: boolean, parent = current) {
    return (
      <button
        title={folder ? "New folder" : "New booklet"}
        aria-label={folder ? "New folder" : "New booklet"}
        onClick={() => setAction({ op: "create", parent, folder })}
      >
        {folder ? <FolderPlus /> : <FilePlus2 />}
      </button>
    );
  }
  function endDrag() {
    dragging.current = null;
    setOver(null);
  }
  // Only accept a source from this Library. Never interpret external drop data as a path.
  function destination(event: DragEvent) {
    const target = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-folder]",
    );
    const parent = target?.dataset.folder;
    const item = dragging.current;
    if (
      !item ||
      parent === undefined ||
      parentOf(item.path) === parent ||
      inside(parent, item.path)
    )
      return null;
    return target;
  }
  function dragOver(event: DragEvent) {
    const target = destination(event);
    setOver(target);
    if (target) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
    }
  }
  async function drop(event: DragEvent) {
    event.preventDefault();
    const item = dragging.current;
    const parent = destination(event)?.dataset.folder;
    endDrag();
    if (!item || parent === undefined || moving) return;
    setMoving(true);
    try {
      await changeLibrary({ op: "move", path: item.path, parent });
      await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setMoving(false);
    }
  }
  function row(item: Entry) {
    return (
      <div
        key={item.path}
        className="lib-row entry"
        data-folder={item.folder ? item.path : undefined}
      >
        <button
          draggable={!moving}
          onDragStart={(event) => {
            dragging.current = item;
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("application/x-cher-item", item.path);
          }}
          onDragEnd={endDrag}
          onClick={() => void open(item)}
        >
          {item.folder ? <Folder /> : <FileText />}
          <span>
            {item.name}
            {recent && <small>{parentOf(item.path) || "Library"}</small>}
          </span>
        </button>
        {!item.folder && (
          <time title={new Date(item.modified).toLocaleString()}>
            {date(item.modified)}
          </time>
        )}
        <button
          aria-label={"Manage " + item.name}
          title="Manage"
          onClick={() => setAction({ op: "options", item })}
        >
          <Ellipsis />
        </button>
      </div>
    );
  }
  return (
    <>
      <header>
        <BookOpen />
        <h1>cher</h1>
      </header>
      <div
        className="library"
        aria-busy={moving}
        onDragOver={dragOver}
        onDrop={drop}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            setOver(null);
        }}
      >
        {sidebar && (
          <>
            <button
              className="lib-shade"
              aria-label="Close folders"
              onClick={() => setSidebar(false)}
            />
            <aside aria-label="Library folders">
              <div className="lib-row lib-home">
                <button
                  data-folder=""
                  data-selected={!current && !recent}
                  onClick={() => visit("")}
                >
                  <House />
                  Library
                </button>
                {toggle}
              </div>
              <button data-selected={recent} onClick={() => visit("", true)}>
                <Clock3 />
                Recently modified
              </button>
              <div className="lib-row lib-label">
                Folders
                <button
                  aria-label="New root folder"
                  onClick={() =>
                    setAction({ op: "create", folder: true, parent: "" })
                  }
                >
                  <FolderPlus />
                </button>
              </div>
              {tree("")}
            </aside>
          </>
        )}
        <section className="lib-content" key={current + recent}>
          {error && (
            <div role="alert">
              {error}
              <button onClick={() => void refresh()}>Retry</button>
            </div>
          )}
          {!entries ? (
            !error && <p>Loading library…</p>
          ) : (
            <>
              <div className="crumbs" aria-label="Breadcrumbs">
                {!sidebar && toggle}
                <button data-folder="" onClick={() => visit("")}>
                  Library
                </button>
                {parts.map((part, i) => (
                  <span key={i}>
                    /
                    <button
                      data-folder={parts.slice(0, i + 1).join("/")}
                      onClick={() => visit(parts.slice(0, i + 1).join("/"))}
                    >
                      {part}
                    </button>
                  </span>
                ))}
              </div>
              <div className="lib-row lib-title">
                <h2>
                  {recent ? "Recently modified" : parts.at(-1) || "Library"}
                </h2>
                {!recent && (
                  <>
                    {create(true)}
                    {create(false)}
                  </>
                )}
              </div>
              {!recent && visible.some((e) => e.folder) && (
                <div className="folder-grid">
                  {visible.filter((e) => e.folder).map(row)}
                </div>
              )}
              <div className="lib-row lib-label">
                <span>Name</span>
                <span>Modified</span>
              </div>
              {books.map(row)}
              {!books.length && (
                <div className="empty">
                  <BookOpen />
                  <p>No booklets here yet</p>
                  {!recent && (
                    <button
                      onClick={() =>
                        setAction({
                          op: "create",
                          parent: current,
                          folder: false,
                        })
                      }
                    >
                      Create a booklet
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </section>
        {action && (
          <Actions
            key={action.op}
            action={action}
            setAction={setAction}
            folders={folders}
            refresh={refresh}
          />
        )}
      </div>
    </>
  );
}

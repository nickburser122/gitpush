"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { SiGithub, SiGitlab } from "react-icons/si";
import {
  Command,
  CloudUpload,
  GitBranch,
  GitCommitHorizontal,
  ChevronDown,
  Settings,
  History,
  Files,
  Plus,
  CloudDownload,
  Search,
  Check,
  X,
  ArrowUp,
  Keyboard,
  Upload,
  FolderUp,
  FilePlus,
  ExternalLink,
  LoaderCircle,
  RefreshCw,
  Link2,
  Trash2,
  PanelLeft,
  ArrowLeft,
  Minus,
} from "lucide-react";
import Viewer, { Icon, useStats } from "./viewer";
import {
  sample,
  initialLog,
  Entry,
  FileChange,
  text,
  encode,
  bytes,
} from "./sample";
type Account = {
  lab: boolean;
  repo: string;
  branch: string;
  token: string;
  branches: string[];
};
const demo: Account = {
  lab: false,
  repo: "alexmorgan/orbit-web",
  branch: "main",
  branches: ["main", "develop", "feature/navigation"],
  token: "",
};
const valid = (p: string) =>
  p.length < 350 &&
  !p.includes("\\") &&
  !p
    .split("/")
    .some(
      (s) =>
        !s ||
        /^\.+$|^\.git$|^node_modules$|^\.env($|\.)|\.pem$|^\.next$/i.test(s),
    );
function Checkbox({
  on,
  partial,
  click,
  label,
}: {
  on: boolean;
  partial?: boolean;
  click: () => void;
  label: string;
}) {
  return (
    <button
      role="checkbox"
      aria-label={label}
      aria-checked={partial ? "mixed" : on}
      className={"box " + (on || partial ? "checked" : "")}
      onClick={click}
    >
      {partial ? <Minus /> : on ? <Check /> : null}
    </button>
  );
}
export default function Home() {
  const [acc, setAcc] = useState(demo),
    [files, setFiles] = useState(sample),
    [entries, setEntries] = useState(initialLog),
    [history, setHistory] = useState(false),
    [entry, setEntry] = useState(0),
    [current, setCurrent] = useState(0),
    [split, setSplit] = useState(false),
    [filter, setFilter] = useState(""),
    [search, setSearch] = useState(false),
    [title, setTitle] = useState(""),
    [body, setBody] = useState(""),
    [modal, setModal] = useState(""),
    [menu, setMenu] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(""),
    [lab, setLab] = useState(false),
    [mobile, setMobile] = useState(false),
    [draft, setDraft] = useState(""),
    [path, setPath] = useState(""),
    [prefix, setPrefix] = useState(""),
    [uploads, setUploads] = useState<File[]>([]),
    [wrap, setWrap] = useState(false),
    [font, setFont] = useState(13),
    [error, setError] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4200);
    return () => clearTimeout(timer);
  }, [notice]);
  const demoLogs = useRef<Record<string, Entry[]>>({});
  const live = !!acc.token;
  const selected = files.filter((f) => f.checked);
  const list = history ? entries[entry]?.changes || [] : files;
  const file = list[current];
  const totals = useStats(files);
  const Provider = acc.lab ? SiGitlab : SiGithub;
  function notify(s: string) {
    setNotice(s);
  }
  function open(m = "") {
    setError("");
    setMenu("");
    setModal(m);
  }
  function drop(m: string) {
    setMenu(menu === m ? "" : m);
  }
  function tab(h: boolean) {
    setHistory(h);
    setCurrent(0);
    setEntry(0);
    setFilter("");
    setSearch(false);
    setMobile(false);
    setMenu("");
  }
  async function run(s: string, fn: () => Promise<void>) {
    if (busy) return;
    setError("");
    setBusy(s);
    try {
      await fn();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Request failed";
      if (modal) setError(msg);
      else notify(msg);
    } finally {
      setBusy("");
    }
  }
  async function api(op: string, extra: object = {}, account = acc) {
    const response = await fetch("/api/git", {
      signal: AbortSignal.timeout(90000),
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...account,
        branches: undefined,
        op,
        head: entries[0]?.id,
        ...extra,
      }),
    });
    const data = await response.json().catch(() => {
      throw Error(
        `Request failed (${response.status}). Fetch origin before retrying a push.`,
      );
    });
    if (!response.ok) throw Error(data.error);
    return data;
  }
  const transferable = files.filter((f) => f.local && f.after !== null);
  const dirty = !!(files.some((f) => f.local) || title || body || busy);
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function changeAccount(a: Account, carry = false) {
    const log = a.token
      ? await api("log", {}, a)
      : demoLogs.current[a.branch] || initialLog;
    if (!log.length) throw Error("No commits on this branch.");
    if (carry)
      await add(
        transferable.map(({ path, after, checked }) => ({
          path,
          after,
          checked,
        })),
        { account: a, head: log[0].id },
      );
    setEntries(log);
    setAcc(a);
    if (!carry) {
      setFiles(
        !a.token && a.branch === "main" && !demoLogs.current.main ? sample : [],
      );
      setTitle("");
      setBody("");
    }
    tab(false);
    open();
    notify(a.token ? "Connected to " + a.repo : "Demo · " + a.branch);
  }
  async function baseline(p: string) {
    if (live) return api("file", { path: p });
    const old = entries
      .flatMap((c) => c.changes || [])
      .find((f) => f.path === p);
    return {
      content: old
        ? old.after
        : (sample.find((f) => f.path === p)?.before ?? null),
    };
  }
  async function add(
    input: { path: string; after: string | null; checked?: boolean }[],
    transfer?: { account: Account; head: string },
  ) {
    const byPath = new Map<string, FileChange>(
      (transfer ? [] : files).map((f) => [f.path, f]),
    );
    const account = transfer?.account ?? acc;
    const seen = new Set<string>();
    for (const item of input) {
      if (!valid(item.path))
        throw Error("Invalid or excluded path: " + item.path);
      if (seen.has(item.path))
        throw Error(
          "Duplicate path: " +
            item.path +
            ". Choose a folder to preserve paths.",
        );
      if ((item.after?.length || 0) > 3733336)
        throw Error(item.path + " exceeds 2.8 MB.");
      seen.add(item.path);
    }
    const inventory: string[] | null =
      account.token && !account.lab && input.length > 4
        ? await api(
            "inventory",
            { head: transfer?.head ?? entries[0].id },
            account,
          )
        : null;
    const known = inventory ? new Set(inventory) : null;
    let first = "";
    for (let i = 0; i < input.length; i += 5) {
      setBusy(`Comparing ${Math.min(i + 5, input.length)} of ${input.length}`);
      const results = await Promise.all(
        input.slice(i, i + 5).map(async (item) => {
          const old = byPath.get(item.path);
          const base = old
            ? { content: old.before, last: old.last }
            : known && !known.has(item.path)
              ? { content: null }
              : transfer
                ? await api(
                    "file",
                    { path: item.path, head: transfer.head },
                    account,
                  )
                : await baseline(item.path);
          return {
            ...item,
            before: base.content,
            last: base.last,
            checked: item.checked ?? true,
            local: true,
          };
        }),
      );
      for (const f of results) {
        if (f.after === f.before) byPath.delete(f.path);
        else {
          first ||= f.path;
          byPath.set(f.path, f);
        }
      }
    }
    const next = Array.from(byPath.values());
    setFiles(next);
    tab(false);
    setCurrent(
      Math.max(
        0,
        next.findIndex((f) => f.path === first),
      ),
    );
    open();
    if (!first) notify("No differences from the branch");
  }
  function upload() {
    run("Reading files", async () => {
      const items = [];
      const root = prefix.trim().replace(/\/+$/, "");
      for (const f of uploads) {
        const name = f.webkitRelativePath
          ? f.webkitRelativePath.split("/").slice(1).join("/")
          : f.name;
        if (!valid(name)) continue;
        if (f.size > 2800000) throw Error(name + " exceeds 2.8 MB per file.");
        if (items.length % 50 === 0)
          setBusy(`Reading ${items.length + 1} of ${uploads.length}`);
        items.push({
          path: root ? root + "/" + name : name,
          after: bytes(new Uint8Array(await f.arrayBuffer())),
        });
      }
      if (!items.length) throw Error("No supported files selected.");
      await add(items);
      setUploads([]);
      if (items.length < uploads.length)
        notify(`Skipped ${uploads.length - items.length} excluded files`);
    });
  }
  function refresh() {
    run("Fetching origin", async () => {
      if (live) {
        const log: Entry[] = await api("log");
        if (log[0].id !== entries[0].id) {
          const next = [];
          for (const f of files) {
            const base = await api("file", { path: f.path, head: log[0].id });
            if (base.content === f.after) continue;
            if (base.content !== f.before)
              throw Error(
                "Remote changes in " +
                  f.path +
                  ". Save your work, discard this change and fetch again.",
              );
            next.push({ ...f, last: base.last });
          }
          setFiles(next);
          setEntries(log);
          setCurrent(0);
          setEntry(0);
          notify("Updated from origin");
          return;
        }
      } else await new Promise((r) => setTimeout(r, 500));
      notify((live ? "" : "Demo · ") + "Already up to date");
    });
  }
  function confirm() {
    if (!selected.length) return notify("Select at least one change");
    if (!title.trim()) return notify("Enter a commit summary first");
    open("Commit & push");
  }
  function batches() {
    const groups: FileChange[][] = [[]];
    let size = 0;
    for (const f of selected) {
      const n = (f.after?.length || 0) + f.path.length * 6 + 200;
      if (
        live &&
        (groups[groups.length - 1].length >= 100 || size + n > 3800000)
      ) {
        groups.push([]);
        size = 0;
      }
      groups[groups.length - 1].push(f);
      size += n;
    }
    return groups;
  }
  function push() {
    run("Committing changes", async () => {
      const groups = batches();
      let log = entries;
      let remaining = files;
      for (const [index, group] of groups.entries()) {
        const summary =
          title.trim() +
          (groups.length > 1 ? ` (${index + 1}/${groups.length})` : "");
        setBusy(`Committing ${index + 1} of ${groups.length}`);
        const id = live
          ? (
              await api("push", {
                head: log[0].id,
                files: group.map((f) => ({
                  path: f.path,
                  exists: f.before !== null,
                  content: f.after,
                  last: f.last,
                })),
                title: summary,
                body,
              })
            ).id
          : crypto.randomUUID().replaceAll("-", "");
        log = [
          {
            id,
            date: new Date().toISOString(),
            message: summary + (body ? "\n\n" + body : ""),
            author: "You",
            changes: group,
          },
          ...log,
        ];
        if (!live) demoLogs.current[acc.branch] = log;
        const done = new Set(group);
        remaining = remaining.filter((f) => !done.has(f));
        setEntries(log);
        setFiles(remaining);
        setCurrent(0);
        setMobile(false);
        setFilter("");
      }
      setTitle("");
      setBody("");
      open();
      notify(
        live
          ? `Pushed ${selected.length} changes to ${acc.branch}`
          : "Demo commit saved to History · No remote push",
      );
    });
  }
  const [query, setQuery] = useState(""),
    [cursor, setCursor] = useState(0),
    [dragging, setDragging] = useState(false);
  function palette() {
    setQuery("");
    setCursor(0);
    open("Command palette");
  }
  const visible = useMemo(
    () =>
      files.flatMap((f, i) =>
        f.path.toLowerCase().includes(filter.toLowerCase()) ? [i] : [],
      ),
    [files, filter],
  );
  function bulk() {
    const ids = new Set(visible);
    const checked = visible.some((i) => !files[i].checked);
    setFiles(files.map((f, i) => (ids.has(i) ? { ...f, checked } : f)));
  }
  function editCurrent() {
    if (!file || history) return;
    const content = text(file.after);
    if (content === null)
      return notify("Preview unavailable for binary or large files");
    setPath(file.path);
    setDraft(content);
    open("Edit file");
  }
  function filterFiles() {
    if (history) tab(false);
    setSearch(true);
    setMobile(false);
    requestAnimationFrame(() =>
      document.querySelector<HTMLInputElement>(".listhead input")?.focus(),
    );
  }
  const commands: [string, string, () => void][] = [
    ["Upload files", "U", () => trigger("Upload files")],
    ["Upload folder", "Shift+U", () => trigger("Upload folder")],
    ["Create file", "N", () => trigger("Create file")],
    ["Filter files", "/", filterFiles],
    ["Toggle split diff", "S", () => setSplit(!split)],
    ["Wrap long lines", "W", () => setWrap(!wrap)],
    ["Fetch origin", "F", refresh],
    ["Connect repository", "R", () => open("Connect repository")],
    [history ? "Show changes" : "Show history", "H", () => tab(!history)],
    ["Settings", ",", () => open("Settings")],
    ["Keyboard shortcuts", "?", () => open("Keyboard shortcuts")],
  ];
  if (!history)
    commands.push(
      ["Toggle filtered selection", "A", bulk],
      [
        "Commit summary",
        "C",
        () => {
          flushSync(() => {
            open();
            setMobile(false);
          });
          document.querySelector<HTMLInputElement>(".composer input")?.focus();
        },
      ],
      ["Review commit", "Ctrl/⌘ ↵", confirm],
    );
  if (!history && file)
    commands.push(
      [
        "Toggle current file",
        "X",
        () =>
          setFiles(
            files.map((f) => (f === file ? { ...f, checked: !f.checked } : f)),
          ),
      ],
      ["Edit current file", "E", editCurrent],
      ["Discard current change", "D", () => open("Discard change")],
    );
  const matches =
    modal === "Command palette"
      ? [
          ...commands,
          ...files.map((f, i): [string, string, () => void] => [
            f.path,
            "File",
            () => {
              tab(false);
              setCurrent(i);
              setMobile(true);
            },
          ]),
        ]
          .filter(([label]) =>
            label.toLowerCase().includes(query.toLowerCase()),
          )
          .slice(0, 100)
      : [];
  function execute(i: number) {
    if (matches[i]) {
      open();
      matches[i][2]();
    }
  }
  useEffect(() => {
    document
      .querySelector(".palette .highlight")
      ?.scrollIntoView({ block: "nearest" });
  }, [cursor]);
  useEffect(() => {
    document
      .querySelector(".list .focus")
      ?.scrollIntoView({ block: "nearest" });
  }, [current, entry, history, filter]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (busy) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "Escape") {
        open();
        if (!modal) {
          setSearch(false);
          setFilter("");
          setMobile(false);
          (e.target as HTMLElement).blur();
        }
        return;
      }
      if (mod && e.key.toLowerCase() === "k" && !modal) {
        e.preventDefault();
        palette();
        return;
      }
      if (mod && e.key === "Enter") {
        if (e.repeat) return;
        e.preventDefault();
        if (!modal && !history) confirm();
        else if (
          [
            "Commit & push",
            "Create file",
            "Edit file",
            "Upload files",
            "Upload folder",
          ].includes(modal)
        )
          document
            .querySelector<HTMLButtonElement>(".dialog button.primary")
            ?.click();
        return;
      }
      if (modal || mod || e.altKey || menu) return;
      const target = e.target as HTMLElement;
      if (
        target.closest(".listhead") &&
        target.matches("input") &&
        e.key === "Enter"
      ) {
        target.blur();
        if (visible.length) {
          setCurrent(visible[0]);
          setMobile(true);
        }
        return;
      }
      if (target.matches("input,textarea,select")) return;
      if (["ArrowDown", "ArrowUp", "j", "k"].includes(e.key)) {
        e.preventDefault();
        const delta = ["ArrowUp", "k"].includes(e.key) ? -1 : 1;
        if (history) {
          setEntry((entry + delta + entries.length) % entries.length);
          setCurrent(0);
        } else if (visible.length) {
          const i = visible.indexOf(current);
          setCurrent(
            visible[i < 0 ? 0 : (i + delta + visible.length) % visible.length],
          );
        }
        return;
      }
      if (e.key === "Enter" && !target.matches("button,a")) {
        setMobile(true);
        return;
      }
      const shortcut =
        e.shiftKey && e.key === "U" ? "Shift+U" : e.key.toUpperCase();
      const action = commands.find((c) => c[1] === shortcut);
      if (action && !e.repeat) {
        e.preventDefault();
        action[2]();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  async function receive(event: React.DragEvent) {
    event.preventDefault();
    setDragging(false);
    if (busy || (modal && !modal.startsWith("Upload"))) return;
    const roots = Array.from(event.dataTransfer.items)
      .map((item) => item.webkitGetAsEntry?.())
      .filter((v): v is FileSystemEntry => !!v);
    const fallback = Array.from(event.dataTransfer.files);
    await run("Scanning files", async () => {
      const found: File[] = [];
      async function visit(node: FileSystemEntry, parent: string) {
        const relative = parent + node.name;
        if (!valid(relative)) return;
        if (node.isFile) {
          const f = await new Promise<File>((yes, no) =>
            (node as FileSystemFileEntry).file(yes, no),
          );
          Object.defineProperty(f, "webkitRelativePath", {
            value: "drop/" + relative,
          });
          found.push(f);
          return;
        }
        const reader = (node as FileSystemDirectoryEntry).createReader();
        while (true) {
          const chunk = await new Promise<FileSystemEntry[]>((yes, no) =>
            reader.readEntries(yes, no),
          );
          if (!chunk.length) break;
          for (const child of chunk) await visit(child, relative + "/");
        }
      }
      for (const root of roots) await visit(root, "");
      const result = roots.length ? found : fallback;
      if (!result.length) throw Error("No supported files found");

      trigger("Upload files");
      setUploads(result);
    });
  }
  const trigger = (m: string) => {
    setUploads([]);
    setPrefix("");
    setDraft("");
    setPath("");
    open(m);
  };
  const repoLabel = acc.repo.split("/").pop();
  const commit = entries[entry];
  return (
    <main
      onDragOver={(e) => {
        e.preventDefault();
        if (
          !busy &&
          (!modal || modal.startsWith("Upload")) &&
          e.dataTransfer.types.includes("Files")
        )
          setDragging(true);
      }}
      onDragLeave={(e) => {
        if (
          !e.relatedTarget ||
          !e.currentTarget.contains(e.relatedTarget as Node)
        )
          setDragging(false);
      }}
      onDrop={receive}
      className={wrap ? "wrap" : ""}
      style={{ "--code": font + "px" } as React.CSSProperties}
    >
      {menu && <div className="shield" onClick={() => setMenu("")} />}
      {dragging && (
        <div className="overlay dragging">
          <CloudUpload size={44} />
          Drop files or folders to review
        </div>
      )}
      <header inert={!!modal || !!busy}>
        <div className="wide top">
          <div className="brand">
            <svg
              width="34"
              height="34"
              aria-hidden="true"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 40 40"
            >
              <rect
                x="4"
                y="4"
                width="32"
                height="32"
                rx="7"
                transform="rotate(45 20 20)"
                fill="#54ebbe"
              />
              <path
                d="M17 32V10m-6 6 6-6 6 6m-6 11 10-6"
                fill="none"
                stroke="#09171b"
                strokeWidth="3.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="27" cy="21" r="3.8" fill="#09171b" />
            </svg>
            Gitpush
          </div>
          <div className="divider" />
          <div className="relative repo">
            <button className="selector" onClick={() => drop("repo")}>
              <Provider size={19} />
              <span>{repoLabel}</span>
              <ChevronDown size={14} />
            </button>
            {menu === "repo" && (
              <div className="menu left">
                <small>REPOSITORY</small>
                <div className="info">
                  <Provider />
                  {acc.repo}
                  <Check />
                </div>
                <button onClick={() => open("Connect repository")}>
                  <Link2 />
                  Connect repository
                </button>
                <button
                  onClick={() => open(live ? "Disconnect" : "Reset demo")}
                >
                  <RefreshCw />
                  {live ? "Disconnect" : "Reset demo"}
                </button>
              </div>
            )}
          </div>
          <span className="slash">/</span>
          <div className="relative branch">
            <button className="selector" onClick={() => drop("branch")}>
              <GitBranch />
              <span>{acc.branch}</span>
              <ChevronDown size={14} />
            </button>
            {menu === "branch" && (
              <div className="menu left">
                <small>SWITCH BRANCH</small>
                {acc.branches.map((b) => (
                  <button
                    key={b}
                    onClick={() => {
                      setMenu("");
                      if (b !== acc.branch) {
                        if (dirty || (live && files.length))
                          return notify(
                            "Commit or discard changes before switching branches",
                          );
                        run("Switching branch", () =>
                          changeAccount({ ...acc, branch: b }),
                        );
                      }
                    }}
                  >
                    <GitBranch />
                    {b}
                    {acc.branch === b && <Check />}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="grow" />
          <button className="fetch" title="Fetch origin" onClick={refresh}>
            <CloudDownload size={18} />
            <span>Fetch origin</span>
          </button>
          <div className="divider right" />
          <button
            className="command"
            onClick={palette}
            title="Command palette (Ctrl/⌘ K)"
          >
            <Command size={14} /> K
          </button>
          <button
            className="icon"
            aria-label="Settings"
            onClick={() => open("Settings")}
          >
            <Settings size={19} />
          </button>
          <button
            aria-label="Workspace account"
            className="avatar"
            title={live ? acc.repo : "Demo workspace"}
            onClick={() => drop("repo")}
          />
        </div>
      </header>
      <div className="wide workspace" inert={!!modal || !!busy}>
        <nav>
          <button
            className={!history ? "tab chosen" : "tab"}
            onClick={() => tab(false)}
          >
            <Files />
            Changes <b>{files.length}</b>
          </button>
          <button
            className={history ? "tab chosen" : "tab"}
            onClick={() => tab(true)}
          >
            <History size={17} />
            History
          </button>
          <div className="grow" />
          <button
            className="secondary newfile"
            onClick={() => trigger("Create file")}
          >
            <Plus size={16} />
            New file
          </button>
          <div className="relative">
            <div className="uploadgroup">
              <button onClick={() => trigger("Upload files")}>
                <Upload size={16} />
                Upload<span> files</span>
              </button>
              <button
                aria-label="More upload options"
                onClick={() => drop("add")}
              >
                <ChevronDown size={15} />
              </button>
            </div>
            {menu === "add" && (
              <div className="menu">
                {[
                  ["Upload files", Upload],
                  ["Upload folder", FolderUp],
                  ["Create file", FilePlus],
                ].map(([label, I]) => (
                  <button
                    key={String(label)}
                    onClick={() => trigger(String(label))}
                  >
                    <I />
                    {String(label)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </nav>
        <div className={"panels " + (mobile ? "detail" : "")}>
          <aside className="panel">
            {history ? (
              <>
                <div className="listhead">
                  <History />
                  Recent commits
                </div>
                <div className="list">
                  {entries.map((c, i) => (
                    <button
                      key={c.id}
                      className={"entry " + (entry === i ? "focus" : "")}
                      onClick={() => {
                        setEntry(i);
                        setCurrent(0);
                        setMobile(true);
                      }}
                    >
                      {c.message.split("\n")[0]}
                      <small>
                        {c.author} · {c.id.slice(0, 7)}
                      </small>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="listhead">
                  {search ? (
                    <>
                      <Checkbox
                        label="Toggle matching files"
                        on={
                          visible.length > 0 &&
                          visible.every((i) => files[i].checked)
                        }
                        partial={
                          visible.some((i) => files[i].checked) &&
                          visible.some((i) => !files[i].checked)
                        }
                        click={bulk}
                      />
                      <input
                        autoFocus
                        placeholder="Filter files"
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                      />
                      <button
                        className="icon"
                        onClick={() => {
                          setSearch(false);
                          setFilter("");
                        }}
                      >
                        <X />
                      </button>
                    </>
                  ) : (
                    <>
                      <Checkbox
                        label="Select all files"
                        on={!!files.length && selected.length === files.length}
                        partial={
                          selected.length > 0 && selected.length < files.length
                        }
                        click={() =>
                          setFiles(
                            files.map((f) => ({
                              ...f,
                              checked: selected.length !== files.length,
                            })),
                          )
                        }
                      />
                      {selected.length}{" "}
                      {selected.length === 1 ? "file" : "files"} selected
                      <div className="grow" />
                      <button
                        className="icon"
                        aria-label="Filter files"
                        onClick={() => setSearch(true)}
                      >
                        <Search size={17} />
                      </button>
                    </>
                  )}
                </div>
                <div className="list">
                  {files.map((f, i) => {
                    if (!f.path.toLowerCase().includes(filter.toLowerCase()))
                      return null;
                    const name = f.path.split("/").pop()!,
                      status =
                        f.before === null ? "A" : f.after === null ? "D" : "M";
                    return (
                      <div
                        key={f.path}
                        className={"row " + (i === current ? "focus" : "")}
                      >
                        <Checkbox
                          label={"Select " + f.path}
                          on={f.checked}
                          click={() =>
                            setFiles(
                              files.map((v, j) =>
                                i === j ? { ...v, checked: !v.checked } : v,
                              ),
                            )
                          }
                        />
                        <button
                          title={f.path}
                          onClick={() => {
                            setCurrent(i);
                            setMobile(true);
                          }}
                        >
                          <Icon path={f.path} />
                          <span>
                            {name}
                            <small>{f.path.slice(0, -name.length - 1)}</small>
                          </span>
                          <b className={status}>{status}</b>
                        </button>
                      </div>
                    );
                  })}
                  {!files.some((f) =>
                    f.path.toLowerCase().includes(filter.toLowerCase()),
                  ) && (
                    <p>
                      {files.length ? "No matching files" : "No changed files"}
                    </p>
                  )}
                </div>
                <button
                  className="dropzone"
                  onClick={() => trigger("Upload files")}
                >
                  <CloudUpload size={22} />
                  <div>
                    Drop files or folders
                    <br />
                    <span>or browse files</span>
                  </div>
                </button>
                <div className="composer">
                  <div>
                    <GitCommitHorizontal size={19} />
                    Commit
                    <span className="grow" />
                    <span className="target">
                      <GitBranch size={13} />
                      {acc.branch}
                    </span>
                  </div>
                  <input
                    value={title}
                    maxLength={150}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Summary (required)"
                  />
                  <textarea
                    maxLength={10000}
                    placeholder="Description (optional)"
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                  />
                  <button className="primary" onClick={confirm}>
                    <ArrowUp size={17} />
                    Commit & push<kbd>⌘ ↵</kbd>
                  </button>
                </div>
              </>
            )}
          </aside>
          <div className="rightpanel">
            <button className="back" onClick={() => setMobile(false)}>
              <ArrowLeft />
              {history ? "History" : "Changes"}
            </button>
            {history && (
              <div className="panel summary">
                <h3>{commit.message}</h3>
                <p>
                  {commit.author} · {new Date(commit.date).toLocaleString()} ·{" "}
                  {commit.id.slice(0, 7)}
                </p>
                {live && (
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={`https://${acc.lab ? "gitlab.com" : "github.com"}/${acc.repo}/${acc.lab ? "-/" : ""}commit/${commit.id}`}
                  >
                    View commit <ExternalLink />
                  </a>
                )}
                {list.length > 0 && (
                  <select
                    value={current}
                    onChange={(e) => setCurrent(+e.target.value)}
                  >
                    {list.map((f, i) => (
                      <option key={i} value={i}>
                        {f.path}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
            {file ? (
              <Viewer
                key={file.path}
                file={file}
                split={split}
                toggle={setSplit}
                notify={notify}
                edit={
                  !history && text(file.after) !== null
                    ? () => {
                        setPath(file.path);
                        setDraft(text(file.after) ?? "");
                        open("Edit file");
                      }
                    : undefined
                }
                discard={!history ? () => open("Discard change") : undefined}
              />
            ) : (
              !history && (
                <section className="empty panel">
                  <Check size={28} />
                  Working tree clean
                  <button
                    className="secondary"
                    onClick={() => trigger("Upload files")}
                  >
                    <Upload />
                    Upload files
                  </button>
                </section>
              )
            )}
          </div>
        </div>
        <footer>
          <span className="dot" />
          {live ? "Connected" : "Demo workspace"}
          {!live && (
            <button onClick={() => open("Connect repository")}>
              Connect repository <ArrowUp size={13} />
            </button>
          )}
          <div className="grow" />
          <span className="footstats">
            {files.length} files changed{" "}
            {totals && (
              <>
                <em>+{totals[0]}</em>
                <strong>−{totals[1]}</strong>
                {totals[2] > 0 && <span>{totals[2]} uncounted</span>}
              </>
            )}
          </span>
          <button
            aria-label="Keyboard shortcuts"
            className="icon"
            onClick={() => open("Keyboard shortcuts")}
          >
            <Keyboard size={17} />
            <span>Shortcuts</span>
          </button>
        </footer>
      </div>
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) open();
          }}
        >
          <section role="dialog" aria-label={modal} className="dialog panel">
            <div className="heading">
              {modal}
              <button className="icon" onClick={() => open()}>
                <X size={19} />
              </button>
            </div>
            {modal === "Command palette" && (
              <>
                <input
                  autoFocus
                  placeholder="Find commands or jump to a file…"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setCursor(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") execute(cursor);
                    if (
                      matches.length &&
                      ["ArrowUp", "ArrowDown"].includes(e.key)
                    ) {
                      e.preventDefault();
                      setCursor(
                        (cursor +
                          (e.key === "ArrowUp" ? -1 : 1) +
                          matches.length) %
                          matches.length,
                      );
                    }
                  }}
                />
                <div className="palette">
                  {matches.map(([label, key], i) => (
                    <button
                      className={i === cursor ? "highlight" : ""}
                      key={i}
                      onClick={() => execute(i)}
                    >
                      {label}
                      <kbd>{key}</kbd>
                    </button>
                  ))}
                  {!matches.length && <p>No matching commands or files</p>}
                </div>
              </>
            )}
            {modal === "Connect repository" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  run("Connecting", async () => {
                    const repo = String(form.get("repo"))
                      .trim()
                      .replace(/^https:\/\/(github|gitlab)\.com\//, "")
                      .replace(/\/$/, "")
                      .replace(/\.git$/, "");
                    const a = {
                      ...demo,
                      repo,
                      lab,
                      token: String(form.get("token")).trim(),
                    };
                    const info = await api("connect", {}, a);
                    await changeAccount({ ...a, ...info }, form.has("carry"));
                  });
                }}
              >
                <div className="providers">
                  <button
                    type="button"
                    className={!lab ? "active" : ""}
                    onClick={() => setLab(false)}
                  >
                    <SiGithub />
                    GitHub
                  </button>
                  <button
                    type="button"
                    className={lab ? "active" : ""}
                    onClick={() => setLab(true)}
                  >
                    <SiGitlab />
                    GitLab
                  </button>
                </div>
                <label>
                  Repository
                  <input
                    required
                    name="repo"
                    placeholder={lab ? "group/project" : "owner/repository"}
                  />
                </label>
                <label>
                  Personal access token
                  <input
                    type="password"
                    name="token"
                    autoComplete="off"
                    required
                    placeholder={lab ? "glpat-…" : "github_pat_…"}
                  />
                </label>
                <p>
                  Use a token with{" "}
                  {lab
                    ? "api scope on GitLab.com"
                    : "Contents read and write access on GitHub.com"}
                  . Tokens pass through this server to the provider and aren’t
                  saved. Reloading clears the workspace. Connecting replaces the
                  current workspace.
                </p>
                {!live && transferable.length > 0 && (
                  <label>
                    <input
                      type="checkbox"
                      style={{ width: "auto", marginRight: 8 }}
                      defaultChecked
                      name="carry"
                    />
                    Compare my {transferable.length} uploaded or edited files
                    against the default branch (excluding sample changes and
                    deletions)
                  </label>
                )}
                <button className="primary">Connect repository</button>
              </form>
            )}
            {modal.startsWith("Upload") && (
              <>
                <p>
                  {modal === "Upload folder"
                    ? "Select a folder. Its contents are mapped relative to the folder root."
                    : "Choose files to compare against the selected branch."}{" "}
                  No file-count cap. Up to 2.8 MB per file. Git metadata, .env
                  files and dependencies are skipped. Matching drafts are
                  replaced.
                </p>
                <input
                  key={modal}
                  type="file"
                  multiple
                  {...(modal === "Upload folder"
                    ? { webkitdirectory: "" }
                    : {})}
                  onChange={(e) => setUploads(Array.from(e.target.files || []))}
                />
                {uploads.length > 0 && (
                  <div className="review">
                    <b>
                      {uploads.length} selected ·{" "}
                      {(
                        uploads.reduce((n, f) => n + f.size, 0) / 1000000
                      ).toFixed(2)}{" "}
                      MB
                    </b>
                    {uploads.slice(0, 30).map((f, i) => (
                      <div key={i}>
                        {f.webkitRelativePath?.split("/").slice(1).join("/") ||
                          f.name}
                      </div>
                    ))}
                    {uploads.length > 30 && `… and ${uploads.length - 30} more`}
                  </div>
                )}
                <button
                  className="secondary"
                  onClick={() =>
                    trigger(
                      modal === "Upload files"
                        ? "Upload folder"
                        : "Upload files",
                    )
                  }
                >
                  {modal === "Upload files" ? (
                    <>
                      <FolderUp />
                      Choose a folder instead
                    </>
                  ) : (
                    <>
                      <Upload />
                      Choose individual files
                    </>
                  )}
                </button>
                <input
                  placeholder="Destination folder (optional)"
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                />
                <button
                  disabled={!uploads.length}
                  className="primary"
                  onClick={upload}
                >
                  Review changes
                </button>
              </>
            )}
            {(modal === "Edit file" || modal === "Create file") && (
              <>
                <input
                  placeholder="Path, e.g. src/index.ts"
                  disabled={modal === "Edit file"}
                  value={path}
                  onChange={(e) => setPath(e.target.value)}
                />
                <textarea
                  className="editor"
                  placeholder="File contents"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
                {modal === "Edit file" && file.before !== null && (
                  <button
                    onClick={() =>
                      run("Updating", () => add([{ path, after: null }]))
                    }
                  >
                    <Trash2 />
                    Mark for deletion
                  </button>
                )}
                <button
                  className="primary"
                  onClick={() =>
                    run("Comparing", () =>
                      add([{ path, after: encode(draft) }]),
                    )
                  }
                >
                  Review changes
                </button>
              </>
            )}
            {modal === "Commit & push" && (
              <>
                <h3>{title}</h3>
                <p>
                  {live ? "Push to" : "Simulate a push to"} {acc.repo} ·{" "}
                  {acc.branch}
                  {!live &&
                    ". This demo only updates local history until reload."}
                </p>
                {batches().length > 1 && (
                  <p>
                    This push uses {batches().length} sequential commits.
                    Completed commits will remain on the branch if a later batch
                    fails.
                  </p>
                )}
                <div className="review">
                  {selected.map((f) => (
                    <div key={f.path}>
                      {f.after === null
                        ? "Delete"
                        : f.before === null
                          ? "Add"
                          : "Update"}{" "}
                      · {f.path}
                    </div>
                  ))}
                </div>
                <button className="primary" onClick={push}>
                  {live ? "Commit & push" : "Save demo commit"}
                </button>
              </>
            )}
            {modal === "Discard change" && (
              <>
                <p>
                  Remove the pending change to {file.path}? This cannot be
                  undone.
                </p>
                <button
                  className="primary"
                  onClick={() => {
                    setFiles(files.filter((f) => f !== file));
                    setCurrent(0);
                    setMobile(false);
                    open();
                  }}
                >
                  Discard change
                </button>
              </>
            )}
            {(modal === "Reset demo" || modal === "Disconnect") && (
              <>
                <p>
                  This will clear your session and restore the sample workspace.
                </p>
                <button
                  className="primary"
                  onClick={() => {
                    demoLogs.current = {};
                    changeAccount(demo);
                  }}
                >
                  {modal}
                </button>
              </>
            )}
            {modal === "Settings" && (
              <>
                <label>
                  Code size · {font}px
                  <input
                    type="range"
                    min="11"
                    max="18"
                    value={font}
                    onChange={(e) => setFont(+e.target.value)}
                  />
                </label>
                <button onClick={() => setWrap(!wrap)}>
                  <PanelLeft />
                  Wrap long lines: {wrap ? "On" : "Off"}
                </button>
                <button onClick={() => open("Connect repository")}>
                  <Link2 />
                  Connect repository
                </button>
                <button onClick={() => open("Keyboard shortcuts")}>
                  <Keyboard />
                  Keyboard shortcuts
                </button>
              </>
            )}
            {modal === "Keyboard shortcuts" && (
              <>
                <div className="palette help">
                  {[
                    ["Command palette", "Ctrl/⌘ K"],
                    ["Navigate list", "J / K or ↓ / ↑"],
                    ["Close dialog or filter", "Esc"],
                    ...commands,
                  ].map(([label, key]) => (
                    <div key={String(label)}>
                      {String(label)}
                      <kbd>{String(key)}</kbd>
                    </div>
                  ))}
                </div>
              </>
            )}
            {error && <strong>{error}</strong>}
          </section>
        </div>
      )}
      {notice && (
        <button className="toast" onClick={() => setNotice("")}>
          {notice}
          <X />
        </button>
      )}
      {busy && (
        <div className="overlay loading">
          <LoaderCircle />
          {busy}…
        </div>
      )}
    </main>
  );
}

"use client";
import { useEffectEvent, useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";

import {
  CloudUpload,
  ChevronDown,
  History,
  Files,
  Plus,
  Check,
  ArrowUp,
  Keyboard,
  Upload,
  FolderUp,
  FilePlus,
  ExternalLink,
  LoaderCircle,
  ArrowLeft,
} from "lucide-react";

import { useStats } from "../state/useStats";
import { useWorkspace } from "../state/useWorkspace";
import { stage, payload, type Input } from "../state/staging";
import { valid } from "../core/paths";
import { bytes, text } from "../core/base64";
import type { Account, Entry, FileChange } from "../core/types";
import { getProvider, service } from "../providers";
import { demo, initialLog, sample } from "../providers/demo";
import { Expired } from "../providers/http";
import { HeadMoved, type GitProvider } from "../providers/types";

import { Dialog } from "./Dialog";
import { LazyViewer } from "./LazyViewer";
import { Connect } from "./dialogs/Connect";
import { Review } from "./dialogs/Review";
import { Toast } from "./Toast";
import { Header } from "./Header";
import { Composer } from "./Composer";
import { HistoryPanel } from "./HistoryPanel";
import { ChangesPanel } from "./ChangesPanel";
import { CommandPalette } from "./CommandPalette";
import { UploadDialog } from "./dialogs/UploadDialog";
import { EditFile } from "./dialogs/EditFile";
import { SettingsDialog } from "./dialogs/SettingsDialog";
import { Shortcuts } from "./dialogs/Shortcuts";

export default function Workspace() {
  const {
    acc,
    files,
    entries,
    setAcc,
    setFiles,
    setEntries,
    select,
    checked,
    loaded,
  } = useWorkspace();
  const [provider, setProvider] = useState(() => getProvider("demo", ""));
  const [signInAttempt, setSignInAttempt] = useState(0);
  const [expired, setExpired] = useState(false);
  const [page, setPage] = useState(1),
    [more, setMore] = useState(false),
    [branchFilter, setBranchFilter] = useState("");
  const [rebase, setRebase] = useState<{
    files: FileChange[];
    entries: Entry[];
    changed: string[];
    more: boolean;
  } | null>(null);
  const [returnFocus, setReturnFocus] = useState<HTMLElement | null>(null);
  const [history, setHistory] = useState(false),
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
  const live = acc.kind !== "demo";
  const selected = files.filter(checked);
  const list = history ? entries[entry]?.changes || [] : files;
  const file = list[current];
  const totals = useStats(files);
  const Provider = service(acc.kind).icon;
  function notify(s: string) {
    setNotice(s);
  }
  function close() {
    if (
      !busy &&
      (!editing ||
        window.confirm("Discard your unsaved edits? This cannot be undone."))
    )
      open();
  }
  function open(m = "") {
    if (m && !modal) setReturnFocus(document.activeElement as HTMLElement);
    if (!m && modal)
      requestAnimationFrame(() => {
        if (
          !document.querySelector(".dialog") &&
          !document.activeElement?.matches("input,textarea,select")
        )
          (returnFocus?.isConnected
            ? returnFocus
            : document.querySelector<HTMLElement>(".repo .selector")
          )?.focus();
      });
    setError("");
    setMenu("");
    setModal(m);
  }
  function drop(m: string) {
    setBranchFilter("");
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
      if (e instanceof Expired) {
        expire();
        return;
      }
      if (e instanceof HeadMoved) {
        try {
          await reload();
        } catch (err) {
          if (err instanceof Expired) {
            expire();
            return;
          }
          setError("Branch moved. Close and fetch origin before retrying.");
        }
        return;
      }
      const msg = e instanceof Error ? e.message : "Request failed";
      if (modal) setError(msg);
      else notify(msg);
    } finally {
      setBusy("");
    }
  }
  function expire() {
    if (modal === "Sign in") {
      setSignInAttempt((v) => v + 1);
      setError("Token expired or revoked. Sign in again.");
      return;
    }
    setProvider(getProvider("demo", ""));
    setExpired(true);
    open("Sign in");
    setError("Token expired or revoked. Sign in again to resume your work.");
  }
  const transferable = files.filter((f) => f.local && f.after !== null);
  const editing =
    modal === "Edit file"
      ? draft !== text(file?.after ?? file?.before ?? null)
      : modal === "Create file" && !!(path || draft);
  const dirty = !!(
    editing ||
    files.some((f) => f.local) ||
    title ||
    body ||
    busy
  );
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function changeAccount(a: Account, p = provider, carry = false) {
    if (expired && a.kind === acc.kind && a.repo === acc.repo) {
      setProvider(p);
      setExpired(false);
      open();
      notify("Signed in. Fetch origin to check for updates.");
      return;
    }
    const log = a.branches.length
      ? await p.commits(a.repo, a.branch, 1)
      : { entries: [], hasMore: false };
    const next = carry
      ? (await stage(p, a.repo, log.entries[0]?.id, transferable, [])).files
      : a.kind === "demo" &&
          a.branch === "main" &&
          log.entries[0]?.id === initialLog[0].id
        ? sample
        : [];
    setProvider(p);
    setExpired(false);
    setEntries(log.entries);
    setPage(1);
    setMore(log.hasMore);
    setAcc(a);
    setFiles(next, carry ? undefined : new Set());
    setDraft("");
    setPath("");
    setUploads([]);
    setRebase(null);
    if (!carry) {
      setTitle("");
      setBody("");
    }
    tab(false);
    open();
    notify(a.kind === "demo" ? "Demo · " + a.branch : "Connected to " + a.repo);
  }
  async function add(input: Input[]) {
    if (expired) throw Error("Sign in again before staging files.");
    const result = await stage(
      provider,
      acc.repo,
      entries[0]?.id,
      input,
      files,
    );
    setFiles(result.files);
    tab(false);
    setCurrent(
      Math.max(
        0,
        result.files.findIndex((f) => f.path === result.first),
      ),
    );
    open();
    if (!result.first) notify("No differences from the branch");
  }
  function upload() {
    run("Reading files", async () => {
      const items = [];
      if (prefix.startsWith("/"))
        throw Error("Use a relative destination folder.");
      const root = prefix.replace(/\/+$/, "");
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
    if (expired) return open("Sign in");
    run("Fetching origin", reload);
  }
  async function reload() {
    if (!entries.length) {
      const b = await provider.branches(acc.repo, 1);
      if (!b.entries.length) {
        notify("No commits yet");
        return;
      }
      setAcc({ ...acc, branches: b.entries, more: b.hasMore, page: 1 });
    }
    const log = await provider.commits(acc.repo, acc.branch, 1);
    const session = new Map(
      entries.filter((c) => c.changes).map((c) => [c.id, c.changes]),
    );
    log.entries = log.entries.map((c) => ({
      ...c,
      changes: session.get(c.id),
    }));
    if (log.entries[0]?.id === entries[0]?.id) {
      notify((live ? "" : "Demo · ") + "Already up to date");
      return;
    }
    const result = await stage(
      provider,
      acc.repo,
      log.entries[0]?.id,
      files,
      [],
    );
    const changed = result.files
      .filter((f) => files.find((v) => v.path === f.path)?.sha !== f.sha)
      .map((f) => f.path);
    const data = {
      files: result.files,
      entries: log.entries,
      more: log.hasMore,
      changed,
    };
    if (changed.length) {
      setRebase(data);
      open("Branch changed");
      return;
    }
    apply(data);
    notify("Updated from origin. Review before committing.");
  }
  function apply(data: NonNullable<typeof rebase>, discard = false) {
    setFiles(
      discard
        ? data.files.filter((f) => !data.changed.includes(f.path))
        : data.files,
    );
    setEntries(data.entries);
    setMore(data.more);
    setPage(1);
    setRebase(null);
    tab(false);
    open();
  }
  function moreHistory() {
    if (expired) return open("Sign in");
    run("Loading history", async () => {
      const next = await provider.commits(acc.repo, acc.branch, page + 1);
      setEntries([
        ...entries,
        ...next.entries.filter((c) => !entries.some((v) => v.id === c.id)),
      ]);
      setPage(page + 1);
      setMore(next.hasMore);
    });
  }
  function moreBranches() {
    if (expired) return open("Sign in");
    run("Loading branches", async () => {
      const page = (acc.page ?? 1) + 1;
      const b = await provider.branches(acc.repo, page);
      setAcc({
        ...acc,
        branches: [...new Set([...acc.branches, ...b.entries])],
        page,
        more: b.hasMore,
      });
    });
  }
  function confirm() {
    if (expired) return open("Sign in");
    if (!selected.length) return notify("Select at least one change");
    if (
      !entries.length &&
      provider.initialLimit &&
      selected.length > provider.initialLimit
    )
      return notify(
        "Select one file to initialize this repository. Remaining files will stay staged.",
      );
    if (!title.trim()) return notify("Enter a commit summary first");
    open("Commit & push");
  }
  function batches() {
    return provider.groups(
      selected,
      acc.branch,
      title.trim(),
      body,
      !entries.length,
    );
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
        const { id } = await provider
          .commit(
            acc.repo,
            acc.branch,
            payload(group, log[0]?.id ?? null, summary, body),
          )
          .catch((e) => {
            if (!index || e instanceof Expired) throw e;
            throw Error(
              `${index} of ${groups.length} commits completed. Remaining files are staged. Fetch origin before trying again. ${e instanceof Error ? e.message : ""}`,
            );
          });
        if (!acc.branches.length) setAcc({ ...acc, branches: [acc.branch] });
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
    select(
      visible.map((i) => files[i]),
      visible.some((i) => !checked(files[i])),
    );
  }
  function editCurrent() {
    if (!file || history) return;
    if (file.pending && file.after === null)
      return notify("Open the file and wait for the baseline to load.");
    const content = text(file.after === null ? file.before : file.after);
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
    ["Sign in", "R", () => open("Sign in")],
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
      ["Toggle current file", "X", () => select([file], !checked(file))],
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
  const handleKey = useEffectEvent((e: KeyboardEvent) => {
    if (busy) return;
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === "Escape") {
      close();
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
      if (history && entries.length) {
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
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => handleKey(e);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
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
  const repoLabel = acc.repo.split("/").pop()!;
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
      <Header
        modal={modal}
        busy={busy}
        menu={menu}
        drop={drop}
        acc={acc}
        repoLabel={repoLabel}
        Provider={Provider}
        open={open}
        live={live}
        branchFilter={branchFilter}
        setBranchFilter={setBranchFilter}
        setMenu={setMenu}
        expired={expired}
        dirty={dirty}
        files={files}
        notify={notify}
        run={run}
        changeAccount={changeAccount}
        moreBranches={moreBranches}
        refresh={refresh}
        palette={palette}
      />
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
              <HistoryPanel
                entries={entries}
                entry={entry}
                setEntry={setEntry}
                setCurrent={setCurrent}
                setMobile={setMobile}
                more={more}
                moreHistory={moreHistory}
              />
            ) : (
              <>
                <>
                  <ChangesPanel
                    files={files}
                    selected={selected}
                    checked={checked}
                    select={select}
                    visible={visible}
                    search={search}
                    setSearch={setSearch}
                    filter={filter}
                    setFilter={setFilter}
                    current={current}
                    setCurrent={setCurrent}
                    setMobile={setMobile}
                    bulk={bulk}
                    trigger={trigger}
                  />
                </>
                <Composer
                  acc={acc}
                  title={title}
                  body={body}
                  setTitle={setTitle}
                  setBody={setBody}
                  confirm={confirm}
                />
              </>
            )}
          </aside>
          <div className="rightpanel">
            <button className="back" onClick={() => setMobile(false)}>
              <ArrowLeft />
              {history ? "History" : "Changes"}
            </button>
            {history && commit && (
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
                    href={provider.commitUrl(acc.repo, commit.id)}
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
            {expired ? (
              <section className="empty panel">
                <button onClick={() => open("Sign in")}>
                  Sign in to resume
                </button>
              </section>
            ) : file ? (
              <LazyViewer
                provider={provider}
                repo={acc.repo}
                expire={expire}
                loaded={(before) => {
                  if (history) {
                    setEntries(
                      entries.map((c) =>
                        c !== commit
                          ? c
                          : {
                              ...c,
                              changes: list.map((f) =>
                                f === file
                                  ? { ...f, before, pending: false }
                                  : f,
                              ),
                            },
                      ),
                    );
                  } else loaded(file, before);
                }}
                key={file.path + file.ref}
                file={file}
                split={split}
                toggle={setSplit}
                notify={notify}
                edit={
                  !history && text(file.after) !== null
                    ? () => {
                        setPath(file.path);
                        setDraft(
                          text(
                            file.after === null ? file.before : file.after,
                          ) ?? "",
                        );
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
          {expired ? "Session expired" : live ? "Connected" : "Demo workspace"}
          {!live && (
            <button onClick={() => open("Sign in")}>
              Sign in <ArrowUp size={13} />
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
        <Dialog title={modal} close={close} busy={!!busy}>
          {modal === "Branch changed" && rebase && (
            <>
              <p>
                Origin moved from {entries[0]?.id.slice(0, 7) ?? "empty"} to{" "}
                {rebase.entries[0]?.id.slice(0, 7)}. These staged paths changed
                remotely:
              </p>
              <div className="review">
                {rebase.changed.map((path) => (
                  <div key={path}>
                    {path} ·{" "}
                    {rebase.files
                      .find((f) => f.path === path)
                      ?.sha?.slice(0, 7) ?? "deleted"}
                  </div>
                ))}
              </div>
              <p>
                Reapply keeps your versions against the new baseline. Review the
                diffs before pushing. Discard permanently removes only the
                changes listed here.
              </p>
              <button className="primary" onClick={() => apply(rebase)}>
                Reapply my changes
              </button>
              <button
                onClick={() => {
                  if (
                    window.confirm(
                      "Permanently discard the listed local changes?",
                    )
                  )
                    apply(rebase, true);
                }}
              >
                Discard conflicting changes
              </button>
            </>
          )}
          {modal === "Command palette" && (
            <CommandPalette
              query={query}
              setQuery={setQuery}
              cursor={cursor}
              setCursor={setCursor}
              matches={matches}
              execute={execute}
            />
          )}
          {modal === "Sign in" && (
            <Connect
              key={signInAttempt}
              initial={acc}
              resume={expired}
              dirty={dirty}
              count={!live ? transferable.length : 0}
              run={run}
              connect={changeAccount}
            />
          )}
          {modal.startsWith("Upload") && (
            <UploadDialog
              modal={modal}
              uploads={uploads}
              setUploads={setUploads}
              prefix={prefix}
              setPrefix={setPrefix}
              trigger={trigger}
              upload={upload}
            />
          )}
          {(modal === "Edit file" || modal === "Create file") && (
            <EditFile
              modal={modal}
              path={path}
              setPath={setPath}
              draft={draft}
              setDraft={setDraft}
              file={file}
              run={run}
              add={add}
            />
          )}
          {modal === "Commit & push" && (
            <Review
              acc={acc}
              live={live}
              title={title}
              body={body}
              selected={selected}
              groups={batches()}
              push={push}
            />
          )}
          {modal === "Discard change" && (
            <>
              <p>
                Remove the pending change to {file.path}? This cannot be undone.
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
                Unsaved changes cannot be recovered.
              </p>
              <button
                className="primary"
                onClick={() => {
                  changeAccount(demo, getProvider("demo", ""));
                }}
              >
                {modal}
              </button>
            </>
          )}
          {modal === "Settings" && (
            <SettingsDialog
              font={font}
              setFont={setFont}
              wrap={wrap}
              setWrap={setWrap}
              open={open}
            />
          )}
          {modal === "Keyboard shortcuts" && <Shortcuts commands={commands} />}
          {error && <strong role="alert">{error}</strong>}
        </Dialog>
      )}
      {notice && <Toast notice={notice} close={() => setNotice("")} />}
      {busy && (
        <div className="overlay loading">
          <LoaderCircle />
          {busy}…
        </div>
      )}
    </main>
  );
}

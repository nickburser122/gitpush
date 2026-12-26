"use client";
import { Choice } from "./Choice";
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
  FolderOpen,
  GitPullRequest,
  LoaderCircle,
  ArrowLeft,
} from "lucide-react";

import { Repository } from "./Repository";
import { RevisionPanel } from "./RevisionPanel";
import { Requests } from "./dialogs/Requests";
import type { Proposal } from "@/providers/requests";
import { drafts, draftKey, safeDraft, type Draft } from "@/state/drafts";
import { loadBlob } from "@/state/staging";
import type { FileChange } from "@/core/types";
import { useStats } from "../state/useStats";
import { useWorkspace } from "../state/useWorkspace";
import { stage, payload, type Input } from "../state/staging";
import { valid } from "../core/paths";
import { bytes, text } from "../core/base64";
import type { Account } from "../core/types";
import { getProvider, service } from "../providers";
import { demo, initialLog, sample } from "../providers/demo";
import { Expired } from "../providers/http";
import {
  HeadMoved,
  BranchProtected,
  proposalBranch,
  type GitProvider,
} from "../providers/types";

import { Confirm, Conflict, type Rebase } from "./dialogs/Confirm";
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
  const [rebase, setRebase] = useState<Rebase | null>(null);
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
  const [browse, setBrowse] = useState(false),
    [branchName, setBranchName] = useState(""),
    [target, setTarget] = useState(""),
    [proposal, setProposal] = useState(false),
    [requests, setRequests] = useState<{
      entries: Proposal[];
      hasMore: boolean;
    }>({ entries: [], hasMore: false }),
    [comparison, setComparison] = useState<{
      base: string;
      head: string;
      label: string;
    }>(),
    [editorBase, setEditorBase] = useState<string | null>("");
  const [native, setNative] = useState<{
    id: string;
    files: FileChange[];
    tip: string;
  }>();
  const tip = entries[0]?.id;
  const ctx = { provider, repo: acc.repo, run, expire, notify };
  const live = acc.kind !== "demo";
  const selected = useMemo(() => files.filter(checked), [files, checked]);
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
    if (m !== "Review revert") setNative(undefined);
    if (m === "New branch" || m === "Compare branches") {
      setBranchName("");
      setTarget(acc.branch);
    }
    if (m !== "Commit & push" && m !== "Propose changes") setProposal(false);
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
    setComparison(undefined);
    setBrowse(false);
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
      if (e instanceof BranchProtected) {
        showProposal(acc.branch, proposalBranch(title));
        setError(
          `${acc.branch} only accepts reviewed changes. Nothing was lost.`,
        );
        return;
      }
      const msg = e instanceof Error ? e.message : "Request failed";
      if (modal === "Commit & push" || modal === "Review revert") {
        open();
        notify(msg);
      } else if (modal) setError(msg);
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
      ? draft !== editorBase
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
  const key = draftKey(acc);
  const [storage, setStorage] = useState<{ key: string; offer?: Draft }>();
  useEffect(() => {
    let active = true;
    drafts(key)
      .then((offer) => {
        if (active) setStorage({ key, offer });
      })
      .catch(() => {
        if (active) setNotice("Draft storage unavailable. Keep this tab open.");
      });
    return () => {
      active = false;
    };
  }, [key, provider]);
  const offer = storage?.key === key ? storage.offer : undefined;
  useEffect(() => {
    if (storage?.key !== key || offer || busy || expired) return;
    const timer = setTimeout(() => {
      const d: Draft = {
        version: 1,
        tip,
        files: files.map(({ path, after, sha, linked, local }) => ({
          path,
          after,
          sha,
          linked,
          local,
        })),
        excluded: files.filter((f) => !checked(f)).map((f) => f.path),
        title,
        body,
        editor: editing ? { path, value: draft, mode: modal } : undefined,
      };
      const save = !!(files.some((f) => f.local) || title || body || editing);
      const safe = !save || safeDraft(d);
      if (!safe) setNotice("Possible credentials detected. Draft not saved.");
      drafts(key, save && safe ? d : null).catch(() =>
        setNotice("Draft could not be saved. Check device storage."),
      );
    }, 450);
    return () => clearTimeout(timer);
  }, [
    storage,
    key,
    offer,
    busy,
    expired,
    files,
    checked,
    title,
    body,
    editing,
    draft,
    path,
    modal,
    tip,
  ]);
  function restore(d: Draft) {
    run("Checking draft", async () => {
      const result = await stage(provider, acc.repo, tip, d.files, []);
      const rows = linkFiles(result.files, d.files);
      const changed = d.files
        .filter((f) => rows.find((row) => row.path === f.path)?.sha !== f.sha)
        .map((f) => f.path);
      if (
        (dirty || d.tip !== tip || changed.length) &&
        !window.confirm(
          `Replace current work and reapply the draft from ${d.tip?.slice(0, 8) ?? "empty"} to ${tip?.slice(0, 8) ?? "empty"}? Changed paths: ${changed.join(", ") || "none"}. Review all changes before committing.`,
        )
      )
        return;
      setFiles(rows, new Set(d.excluded));
      setTitle(d.title);
      setBody(d.body);
      setStorage({ key });
      tab(false);
      open();
      if (d.editor) {
        setPath(d.editor.path);
        setDraft(d.editor.value);
        setEditorBase(null);
        open(d.editor.mode === "Edit file" ? "Edit file" : "Create file");
      }
    });
  }
  function linkFiles(
    rows: FileChange[],
    old: { path: string; linked?: string }[],
  ) {
    const links = new Map(old.map((f) => [f.path, f.linked]));
    return rows.map((f) => {
      const linked = links.get(f.path);
      if (linked && !rows.some((v) => v.path === linked))
        throw Error(
          "Rename no longer matches both paths. Review the branch before continuing.",
        );
      return { ...f, linked };
    });
  }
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
  async function add(input: Input[], rename = false) {
    if (input.some((v) => files.find((f) => f.path === v.path)?.linked))
      throw Error("Discard the linked rename before changing these paths.");
    if (rename && files.some((f) => f.path === input[1].path))
      throw Error("Destination is already staged.");
    if (expired) throw Error("Sign in again before staging files.");
    if (input.reduce((n, f) => n + (f.after?.length ?? 0), 0) > 128000000)
      throw Error("Selection exceeds 96 MB. Choose fewer files.");
    const result = await stage(
      provider,
      acc.repo,
      entries[0]?.id,
      input,
      files,
    );
    if (rename) {
      const [a, b] = input.map((v) =>
        result.files.find((f) => f.path === v.path),
      );
      if (!a || !b || a.before === null || b.before !== null)
        throw Error("Choose an unused destination path.");
      a.linked = b.path;
      b.linked = a.path;
      setFiles(
        result.files,
        new Set(
          files
            .filter((f) => !checked(f) && f.path !== a.path)
            .map((f) => f.path),
        ),
      );
    } else setFiles(result.files);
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
      if (uploads.reduce((n, f) => n + f.size, 0) > 96000000)
        throw Error("Selection exceeds 96 MB. Choose fewer files.");
      const items = [];
      if (prefix.startsWith("/"))
        throw Error("Use a relative destination folder.");
      const root = prefix.replace(/\/+$/, "");
      for (const f of uploads) {
        if (f.webkitRelativePath && !valid(f.webkitRelativePath)) continue;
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
    result.files = linkFiles(result.files, files);
    const previous = new Map(files.map((f) => [f.path, f.sha]));
    const changed = result.files
      .filter((f) => previous.get(f.path) !== f.sha)
      .map((f) => f.path);
    for (const f of result.files)
      if (f.linked && changed.includes(f.path) && !changed.includes(f.linked))
        changed.push(f.linked);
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
    const conflicts = new Set(data.changed);
    setFiles(
      discard ? data.files.filter((f) => !conflicts.has(f.path)) : data.files,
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
      let page = acc.page ?? 1;
      const b = { entries: [] as string[], hasMore: true };
      for (let i = 0; i < (branchFilter ? 10 : 1) && b.hasMore; i++) {
        const next = await provider.branches(acc.repo, ++page);
        b.entries.push(...next.entries);
        b.hasMore = next.hasMore;
        if (
          next.entries.some((name) =>
            name.toLowerCase().includes(branchFilter.toLowerCase()),
          )
        )
          break;
      }
      setAcc({
        ...acc,
        branches: [...new Set([...acc.branches, ...b.entries])],
        page,
        more: b.hasMore,
      });
    });
  }
  function showRequests() {
    if (expired) return open("Sign in");
    run("Loading requests", async () => {
      setRequests(await provider.proposals(acc.repo, 1));
      open("Requests");
    });
  }
  function showProposal(into: string, name: string) {
    setTarget(into);
    setBranchName(name);
    setProposal(true);
    open("Propose changes");
  }
  function startProposal() {
    if (expired) return open("Sign in");
    if (!tip || !title.trim() || !selected.length)
      return notify(
        "Select changes, enter a summary and start from an existing branch.",
      );
    run("Finding target", async () => {
      showProposal((await provider.repoInfo(acc.repo)).defaultBranch, "");
    });
  }
  function checkBranch() {
    if (
      !tip ||
      !branchName.trim() ||
      branchName !== branchName.trim() ||
      branchName.startsWith("-") ||
      branchName.includes("..") ||
      branchName.includes("@{") ||
      /[\\ ~^:?*\[\x00-\x1f\x7f]/.test(branchName) ||
      branchName
        .split("/")
        .some(
          (n) =>
            !n || n.startsWith(".") || n.endsWith(".") || n.endsWith(".lock"),
        ) ||
      acc.branches.includes(branchName)
    )
      throw Error(
        "Choose a valid, unused branch name and a nonempty starting branch.",
      );
  }
  async function createBranch() {
    checkBranch();
    if ((await provider.head(acc.repo, acc.branch)) !== tip)
      throw new HeadMoved();
    await provider.createBranch(acc.repo, branchName, tip!);
    setAcc({
      ...acc,
      branch: branchName,
      branches: [branchName, ...acc.branches],
    });
    if (!offer)
      await drafts(key, null).catch(() =>
        setNotice("Could not remove old draft."),
      );
    open();
    notify("Created " + branchName + " from " + tip!.slice(0, 8));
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
    run("Preparing review", async () => {
      if (proposal) {
        checkBranch();
        if (
          !target ||
          branchName === target ||
          !(await provider.head(acc.repo, target))
        )
          throw Error("Choose an existing target branch.");
      }
      const groups = batches();
      if (
        groups.some((g) =>
          g.some((f) => f.linked && !g.some((v) => v.path === f.linked)),
        )
      )
        throw Error(
          "Rename would cross commit boundaries. Select fewer files.",
        );
      let budget = 12000000;
      const updated = new Map<FileChange, FileChange>();
      for (const f of selected) {
        if (!f.pending || budget <= 0) continue;
        const before = await loadBlob(provider, acc.repo, f);
        budget -= before.length;
        updated.set(f, { ...f, pending: false, before });
      }
      if (updated.size) setFiles(files.map((f) => updated.get(f) ?? f));
      open("Commit & push");
    });
  }
  function batches() {
    return provider.groups(
      selected,
      proposal ? branchName : acc.branch,
      title.trim(),
      body,
      !entries.length,
      acc.repo,
    );
  }
  function push() {
    run("Committing changes", async () => {
      const groups = batches();
      const dest = proposal ? branchName : acc.branch;
      if (proposal) await createBranch();
      let log = entries;
      let remaining = files;
      for (const [index, group] of groups.entries()) {
        const summary = title.trim();
        setBusy(`Committing ${index + 1} of ${groups.length}`);
        const { id } = await provider
          .commit(
            acc.repo,
            dest,
            payload(group, log[0]?.id ?? null, summary, body),
          )
          .catch((e) => {
            if (e instanceof Expired) throw e;
            if (proposal)
              throw Error(
                `Branch ${dest} created. ${index} commits confirmed. Fetch origin before retrying. No request sent. ${e instanceof Error ? e.message : ""}`,
              );
            if (!index) throw e;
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
      if (!remaining.length && !offer)
        await drafts(draftKey({ ...acc, branch: dest }), null).catch(() =>
          setNotice("Could not remove old draft."),
        );
      setTitle("");
      setBody("");
      open();
      if (proposal) {
        setBusy("Opening request");
        try {
          const request = await provider.propose(
            acc.repo,
            dest,
            target,
            title.trim(),
            body,
          );
          notify(`Committed to ${dest} and opened request #${request.id}`);
        } catch (e) {
          if (e instanceof Expired) throw e;
          throw Error(
            `Committed to ${dest}. Request not confirmed. Check Requests before creating one from this branch. ${e instanceof Error ? e.message : ""}`,
          );
        }
        return;
      }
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
    if (file.linked)
      return notify("Discard the rename before editing the original file.");
    if (expired) return open("Sign in");
    if (file.pending && file.after === null)
      return notify("Open the file and wait for the baseline to load.");
    const content = text(file.after === null ? file.before : file.after);
    if (content === null)
      return notify("Preview unavailable for binary or large files");
    setPath(file.path);
    setEditorBase(content);
    setDraft(content);
    open("Edit file");
  }
  function filterFiles() {
    if (history || browse) tab(false);
    setSearch(true);
    setMobile(false);
    requestAnimationFrame(() =>
      document.querySelector<HTMLInputElement>(".listhead input")?.focus(),
    );
  }
  const commands: [string, string, () => void][] = [
    [
      "Repository files",
      "B",
      () => {
        if (expired) return open("Sign in");
        tab(false);
        setBrowse(true);
      },
    ],
    ["Requests", "P", showRequests],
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
  if (!history && !browse)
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
  if (!history && !browse && file)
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
    if (busy || e.defaultPrevented) return;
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
      if (!modal && !history && !browse) confirm();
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
        setComparison(undefined);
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
            className={!history && !browse ? "tab chosen" : "tab"}
            onClick={() => tab(false)}
          >
            <Files />
            Changes <b>{files.length}</b>
          </button>
          <button
            className={browse ? "tab chosen" : "tab"}
            onClick={() => {
              if (expired) return open("Sign in");
              tab(false);
              setBrowse(true);
            }}
          >
            <FolderOpen size={17} />
            Files
          </button>
          <button
            className={history ? "tab chosen" : "tab"}
            onClick={() => tab(true)}
          >
            <History size={17} />
            History
          </button>
          <button
            className="tab requestsTab"
            onClick={showRequests}
            aria-label="Requests"
          >
            <GitPullRequest size={17} />
            <span>Requests</span>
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
        {offer && !expired && (
          <div className="tools offer">
            Restore your work on {acc.branch}?
            <button onClick={() => restore(offer)}>Restore</button>
            <button
              onClick={() =>
                run("Clearing draft", async () => {
                  await drafts(key, null);
                  setStorage({ key });
                })
              }
            >
              Discard draft
            </button>
          </div>
        )}
        <div className={"panels " + (mobile ? "detail" : "")}>
          {browse && !expired ? (
            <Repository
              key={key + tip}
              {...ctx}
              files={files}
              tip={tip}
              add={add}
              mobile={setMobile}
              edit={(name, value) => {
                setEditorBase(value);
                setPath(name);
                setDraft(value);
                open("Edit file");
              }}
            />
          ) : (
            <>
              <aside className="panel">
                {history ? (
                  <HistoryPanel
                    entries={entries}
                    entry={entry}
                    setEntry={(i) => {
                      setComparison(undefined);
                      setEntry(i);
                    }}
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
                      propose={startProposal}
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
                {history && commit && !expired ? (
                  <RevisionPanel
                    {...ctx}
                    key={
                      comparison ? comparison.base + comparison.head : commit.id
                    }
                    tip={tip!}
                    older={entries[entry + 1]}
                    commit={
                      comparison
                        ? {
                            id: comparison.head,
                            message: comparison.label,
                            author: "Comparison",
                            date: "",
                          }
                        : commit
                    }
                    base={comparison?.base}
                    split={split}
                    toggle={setSplit}
                    stage={async (items, msg) => {
                      if (msg && provider.revert && tip) {
                        if (
                          items.some((item) =>
                            files.some((f) => f.path === item.path),
                          )
                        )
                          throw Error(
                            "Commit or discard overlapping staged paths before reverting.",
                          );
                        const prepared = await stage(
                          provider,
                          acc.repo,
                          tip,
                          items,
                          [],
                        );
                        if (prepared.files.length !== items.length)
                          throw Error(
                            "Incomplete inverse. Fetch origin and inspect history.",
                          );
                        const changes: FileChange[] = [];
                        let budget = 16000000;
                        for (const f of prepared.files) {
                          const before = f.pending
                            ? await loadBlob(provider, acc.repo, f)
                            : f.before;
                          budget -= before?.length ?? 0;
                          if (budget < 0)
                            throw Error("Revert too large for review.");
                          changes.push({ ...f, before, pending: false });
                        }
                        setNative({ files: changes, id: commit.id, tip });
                        open("Review revert");
                        return;
                      }
                      if (
                        items.some((item) =>
                          files.some((f) => f.path === item.path),
                        ) &&
                        !window.confirm(
                          "Replace staged versions of the affected paths?",
                        )
                      )
                        return;
                      await add(items);
                      if (msg) setTitle(msg);
                    }}
                  />
                ) : expired ? (
                  <section className="empty panel">
                    <button onClick={() => open("Sign in")}>
                      Sign in to resume
                    </button>
                  </section>
                ) : file ? (
                  <LazyViewer
                    blocked={!!modal || !!busy}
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
                      !history && text(file.after ?? file.before) !== null
                        ? editCurrent
                        : undefined
                    }
                    discard={
                      !history ? () => open("Discard change") : undefined
                    }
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
            </>
          )}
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
          {modal === "Requests" && (
            <Requests
              {...ctx}
              acc={acc}
              first={requests}
              done={(s) => {
                open();
                notify(s);
              }}
            />
          )}
          {["New branch", "Compare branches", "Propose changes"].includes(
            modal,
          ) && (
            <>
              <p>
                {acc.repo} · {acc.branch} @ {tip?.slice(0, 8) ?? "empty"}
                {!live && " · Demo only"}
              </p>
              <label>
                {modal === "Compare branches"
                  ? "Head branch"
                  : "New branch name"}
                {modal === "Compare branches" ? (
                  <Choice editable label="Head branch" value={branchName} change={setBranchName}
                    options={acc.branches.map((b) => [b, b])} />
                ) : (
                  <input autoComplete="off" value={branchName} onChange={(e) => setBranchName(e.target.value)} />
                )}
              </label>
              {modal !== "New branch" && (
                <label>
                  {modal === "Compare branches"
                    ? "Base branch"
                    : "Target branch"}
                  <Choice editable label={modal === "Compare branches" ? "Base branch" : "Target branch"}
                    value={target} change={setTarget} options={acc.branches.map((b) => [b, b])} />
                </label>
              )}
              {modal === "New branch" ? (
                <>
                  <p>
                    Switch to this new branch and carry your current staged
                    work. No commit will be made.
                  </p>
                  <button
                    className="primary"
                    onClick={() => run("Creating branch", createBranch)}
                  >
                    Create branch
                  </button>
                </>
              ) : modal === "Propose changes" ? (
                <button className="primary" onClick={confirm}>
                  Review proposal
                </button>
              ) : (
                <button
                  className="primary"
                  onClick={() =>
                    run("Comparing branches", async () => {
                      const [base, head] = await Promise.all([
                        provider.head(acc.repo, target),
                        provider.head(acc.repo, branchName),
                      ]);
                      if (!base || !head)
                        throw Error("Select two existing branches");
                      tab(true);
                      setComparison({
                        base,
                        head,
                        label: target + " → " + branchName,
                      });
                      setMobile(true);
                      open();
                    })
                  }
                >
                  Compare tips
                </button>
              )}
            </>
          )}
          {modal === "Branch changed" && rebase && (
            <Conflict previous={entries[0]?.id} rebase={rebase} apply={apply} />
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
              file={
                files.find((f) => f.path === path) ?? {
                  path,
                  before: editorBase,
                  after: draft,
                }
              }
              run={run}
              add={add}
            />
          )}
          {modal === "Review revert" && native && (
            <Review
              reverting
              live
              acc={acc}
              title={"Revert " + native.id.slice(0, 8)}
              body=""
              selected={native.files}
              groups={[native.files]}
              push={() =>
                run("Verifying revert", async () => {
                  const id = await provider.revert!(
                    acc.repo,
                    acc.branch,
                    native.id,
                    native.tip,
                  );
                  open();
                  setEntries([
                    {
                      id,
                      date: new Date().toISOString(),
                      author: "You",
                      message: "Revert " + native.id.slice(0, 8),
                      changes: native.files,
                    },
                    ...entries,
                  ]);
                  tab(true);
                  notify("Revert committed · " + id.slice(0, 8));
                })
              }
            />
          )}
          {modal === "Commit & push" && (
            <Review
              target={proposal ? target : undefined}
              acc={proposal ? { ...acc, branch: branchName } : acc}
              live={live}
              title={title.trim()}
              body={body}
              selected={selected}
              groups={batches()}
              push={push}
            />
          )}
          {modal === "Discard change" && (
            <Confirm
              action={modal}
              onConfirm={() => {
                setFiles(
                  files.filter((f) => f !== file && f.path !== file.linked),
                );
                setCurrent(0);
                setMobile(false);
                open();
              }}
            >
              Remove the pending change to {file.path}
              {file.linked && " and " + file.linked}? This cannot be undone.
            </Confirm>
          )}
          {(modal === "Reset demo" || modal === "Disconnect") && (
            <Confirm
              action={modal}
              onConfirm={() =>
                run("Clearing workspace", async () => {
                  await drafts(key, null, true).catch(() =>
                    notify("Could not clear local storage"),
                  );
                  setStorage(undefined);
                  await changeAccount(demo, getProvider("demo", ""));
                })
              }
            >
              This clears your session and all saved drafts for this repository
              and restores the sample workspace. Unsaved changes cannot be
              recovered.
            </Confirm>
          )}
          {modal === "Settings" && (
            <button
              className="secondary"
              onClick={() => open("Reset workspace")}
            >
              Reset workspace
            </button>
          )}
          {modal === "Reset workspace" && (
            <Confirm
              action={modal}
              onConfirm={() =>
                run("Resetting workspace", async () => {
                  await drafts(key, null);
                  setStorage({ key });
                  setFiles([], new Set());
                  setTitle("");
                  setBody("");
                  setDraft("");
                  setPath("");
                  tab(false);
                  open();
                })
              }
            >
              Discard all staged work and remove the saved draft for{" "}
              {acc.branch}? This does not change the repository.
            </Confirm>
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

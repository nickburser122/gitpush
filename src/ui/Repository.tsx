import { useEffectEvent, useEffect, useState } from "react";
import { ArrowLeft, Folder, FolderOpen } from "lucide-react";
import type { GitProvider, Node } from "@/providers/types";
import type { FileChange } from "@/core/types";
import { Expired } from "@/providers/http";
import { valid } from "@/core/paths";
import { decode, size, text } from "@/core/base64";
import { loadBlob, type Input } from "@/state/staging";
import { Icon } from "./Icon";
export type Run = (label: string, fn: () => Promise<void>) => void;
export type Context = {
  provider: GitProvider;
  repo: string;
  run: Run;
  expire: () => void;
  notify: (s: string) => void;
};
export function Repository({
  provider,
  repo,
  tip,
  files,
  run,
  expire,
  notify,
  add,
  edit,
  mobile,
}: Context & {
  tip?: string;
  files: FileChange[];
  add: (input: Input[], rename?: boolean) => Promise<void>;
  edit: (path: string, value: string) => void;
  mobile: (v: boolean) => void;
}) {
  const [dir, setDir] = useState(""),
    [nodes, setNodes] = useState<Node[]>([]),
    [message, setMessage] = useState("Loading…"),
    [item, setItem] = useState<{ path: string; data: string }>();
  const onExpired = useEffectEvent(expire);
  useEffect(() => {
    let active = true;
    if (!tip) return;
    provider
      .tree(repo, tip, dir)
      .then((rows) => {
        if (active) {
          setNodes(
            rows.sort(
              (a, b) =>
                Number(b.type === "tree") - Number(a.type === "tree") ||
                a.path.localeCompare(b.path),
            ),
          );
          setMessage(rows.length ? "" : "Empty directory");
        }
      })
      .catch((e) => {
        if (active) {
          if (e instanceof Expired) onExpired();
          else setMessage(e.message);
        }
      });
    return () => {
      active = false;
    };
  }, [dir, provider, repo, tip]);
  function browse(d: string) {
    setDir(d);
    setNodes([]);
    setMessage("Loading…");
    setItem(undefined);
    mobile(false);
  }
  function choose(n: Node) {
    if (n.type === "tree") return browse(n.path);
    if (
      n.type !== "blob" ||
      n.mode !== "100644" ||
      (n.size ?? 0) > 2800000 ||
      !valid(n.path)
    )
      return notify("Excluded, oversized or unsupported file.");
    run("Opening file", async () => {
      const data = await loadBlob(provider, repo, {
        path: n.path,
        sha: n.sha,
        ref: tip,
        before: null,
        after: null,
      });
      setItem({ path: n.path, data });
      mobile(true);
    });
  }
  const path = item?.path ?? "",
    content = item ? text(item.data) : null,
    staged = files.find((f) => f.path === path);
  return (
    <>
      <aside className="panel">
        <div className="listhead">
          <FolderOpen /> <span className="truncate">{dir || "Repository"}</span>
        </div>
        <div className="list">
          {dir && (
            <button
              className="entry"
              onClick={() => browse(dir.split("/").slice(0, -1).join("/"))}
            >
              ← Parent directory
            </button>
          )}
          {(!tip || message) && <p>{tip ? message : "No commits yet"}</p>}
          {nodes.map((n) => (
            <button
              className={"entry treeitem " + (path === n.path ? "focus" : "")}
              key={n.path}
              onClick={() => choose(n)}
            >
              {n.type === "tree" ? (
                <Folder size={16} />
              ) : (
                <Icon path={n.path} />
              )}
              <span className="truncate" title={n.path}>
                {n.path.split("/").pop()}
              </span>
            </button>
          ))}
        </div>
      </aside>
      <div className="rightpanel">
        <button className="back" onClick={() => mobile(false)}>
          <ArrowLeft /> Files
        </button>
        {!item ? (
          <section className="panel empty">
            <FolderOpen />
            Choose a file to preview
          </section>
        ) : (
          <section className="panel viewer">
            <div className="tools">
              <b>{path}</b>
              <small>{size(item.data).toLocaleString()} bytes</small>
              <button
                onClick={() =>
                  run("Copying", async () => {
                    await navigator.clipboard.writeText(path);
                    notify("Path copied");
                  })
                }
              >
                Copy path
              </button>
              <button
                onClick={() => {
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(
                    new Blob([new Uint8Array(decode(item.data))]),
                  );
                  a.download = path.split("/").pop()!;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                }}
              >
                Download
              </button>
              <button
                disabled={
                  content === null ||
                  !!staged?.linked ||
                  text(staged?.after ?? item.data) === null
                }
                onClick={() =>
                  edit(path, text(staged?.after ?? item.data) ?? content!)
                }
              >
                Edit
              </button>
              <button
                disabled={!!staged?.linked}
                onClick={() => {
                  const name = prompt("New repository path", path);
                  if (name && name !== path)
                    run("Checking rename", () =>
                      add(
                        [
                          { path, after: null },
                          { path: name, after: staged?.after ?? item.data },
                        ],
                        true,
                      ),
                    );
                }}
              >
                Rename
              </button>
              <button
                disabled={!!staged?.linked}
                onClick={() =>
                  confirm(
                    "Replace any pending edits with a staged deletion of " +
                      path +
                      "?",
                  ) &&
                  run("Staging deletion", () => add([{ path, after: null }]))
                }
              >
                Delete
              </button>
            </div>
            {staged && (
              <p className="tools">
                Showing the committed version. Pending changes are in Changes.
              </p>
            )}
            <pre className="scroll contentsView">
              {content ?? "Binary or large file · Download to inspect"}
            </pre>
          </section>
        )}
      </div>
    </>
  );
}

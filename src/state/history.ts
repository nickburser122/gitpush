import type { GitProvider, Node } from "../providers/types";
import { pool } from "../providers/types";
import { loadBlob } from "./staging";
import { valid } from "../core/paths";
export type Delta = {
  path: string;
  old?: Node;
  next?: Node;
  unsupported: boolean;
};
export type Revision = {
  base?: string;
  head: string;
  rows: Delta[];
  partial: boolean;
  merge: boolean;
};
type Tree = Map<string, Node>;
const trees = new WeakMap<GitProvider, Map<string, Promise<Tree>>>();
const running = new WeakMap<GitProvider, number>();
async function download(p: GitProvider, repo: string, ref: string) {
  const nodes = await p.inventory(repo, ref);
  if (!nodes)
    throw Error(
      "Incomplete or oversized tree. Open the provider to review. Restore and revert are disabled.",
    );
  return new Map(
    nodes.filter((n) => n.type !== "tree").map((n) => [n.path, n]),
  );
}
function inventory(p: GitProvider, repo: string, ref?: string): Promise<Tree> {
  if (!ref) return Promise.resolve(new Map());
  const recent = trees.get(p) ?? new Map<string, Promise<Tree>>();
  trees.set(p, recent);
  const key = JSON.stringify([repo, ref]);
  let tree = recent.get(key);
  recent.delete(key);
  if (!tree) {
    running.set(p, (running.get(p) ?? 0) + 1);
    const started = download(p, repo, ref).finally(() =>
      running.set(p, running.get(p)! - 1),
    );
    started.catch(() => {
      if (recent.get(key) === started) recent.delete(key);
    });
    tree = started;
  }
  recent.set(key, tree);
  if (recent.size > 12) recent.delete(recent.keys().next().value!);
  return tree;
}
export async function preload(p: GitProvider, repo: string, ref?: string) {
  if (!ref || running.get(p)) return;
  await inventory(p, repo, ref).catch(() => {});
}
const cache = new WeakMap<GitProvider, Map<string, Revision>>();
const revisionKey = (repo: string, head: string, from?: string) =>
  JSON.stringify([repo, head, from]);
export async function revision(
  p: GitProvider,
  repo: string,
  head: string,
  from?: string,
  parents?: string[],
) {
  const key = revisionKey(repo, head, from);
  const recent = cache.get(p) ?? new Map<string, Revision>();
  cache.set(p, recent);
  const cached = recent.get(key);
  if (cached) return cached;
  const value = await buildRevision(p, repo, head, from, parents);
  if (recent.size >= 20) recent.delete(recent.keys().next().value!);
  recent.set(key, value);
  return value;
}
export function openRevision(
  p: GitProvider,
  repo: string,
  head: string,
  from: string | undefined,
  parents: string[] | undefined,
  done: (value: Revision) => void,
  fail: (error: unknown) => void,
) {
  let active = true;
  const timer = setTimeout(
    () => {
      revision(p, repo, head, from, parents).then(
        (value) => {
          if (active) done(value);
        },
        (error) => {
          if (active) fail(error);
        },
      );
    },
    cache.get(p)?.has(revisionKey(repo, head, from)) ? 0 : 150,
  );
  return () => {
    active = false;
    clearTimeout(timer);
  };
}
async function buildRevision(
  p: GitProvider,
  repo: string,
  head: string,
  from?: string,
  known?: string[],
): Promise<Revision> {
  const parents = from ? [from] : (known ?? (await p.parents(repo, head))),
    base = parents[0];
  const [a, b] = await Promise.all([
    inventory(p, repo, base),
    inventory(p, repo, head),
  ]);
  const rows: Delta[] = [];
  for (const path of new Set([...a.keys(), ...b.keys()])) {
    const old = a.get(path),
      next = b.get(path);
    if (old?.sha === next?.sha && old?.mode === next?.mode) continue;
    const unsupported =
      !valid(path) ||
      [old, next].some(
        (n) =>
          n &&
          (n.type !== "blob" || n.mode !== "100644" || (n.size ?? 0) > 2800000),
      );
    rows.push({ path, old, next, unsupported });
    if (rows.length > 300) break;
  }
  return {
    base,
    head,
    rows: rows.slice(0, 300),
    partial: rows.length > 300,
    merge: parents.length > 1,
  };
}
export async function readDelta(
  p: GitProvider,
  repo: string,
  r: Revision,
  row: Delta,
) {
  if (row.unsupported)
    throw Error("Excluded path, large file or unsupported mode.");
  const read = (node?: Node, ref?: string) =>
    node
      ? loadBlob(p, repo, {
          path: row.path,
          ref,
          sha: node.sha,
          before: null,
          after: null,
        })
      : null;
  const [before, after] = await Promise.all([
    read(row.old, r.base),
    read(row.next, r.head),
  ]);
  return { path: row.path, before, after };
}
export async function inverse(
  p: GitProvider,
  repo: string,
  tip: string,
  r: Revision,
) {
  if (
    r.merge ||
    r.partial ||
    r.rows.length > 100 ||
    r.rows.some((row) => row.unsupported)
  )
    throw Error(
      "Cannot safely revert a merge, oversized or incomplete change set.",
    );
  const current = await inventory(p, repo, tip);
  for (const row of r.rows) {
    const node = current.get(row.path);
    if (node?.sha !== row.next?.sha || node?.mode !== row.next?.mode)
      throw Error(
        "Changed since commit: " + row.path + ". Restore individually instead.",
      );
  }
  let length = 0;
  return pool(r.rows, async (row) => {
    const after = row.old
      ? await loadBlob(p, repo, {
          path: row.path,
          ref: r.base,
          sha: row.old.sha,
          before: null,
          after: null,
        })
      : null;
    length += after?.length ?? 0;
    if (length > 16000000)
      throw Error("Revert exceeds the workspace memory limit.");
    return { path: row.path, after };
  });
}

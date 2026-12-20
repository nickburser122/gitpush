import { checkPaths } from "../core/paths";
import { size, MAX } from "../core/base64";
import type { FileChange, ChangeSet } from "../core/types";
import { indexTree, pool, type GitProvider } from "../providers/types";
import { hash } from "./hash";
export type Input = Pick<FileChange, "path" | "after">;
const blobs = new WeakMap<GitProvider, Map<string, string>>();
export async function loadBlob(
  provider: GitProvider,
  repo: string,
  f: FileChange,
) {
  const cache = blobs.get(provider) ?? new Map<string, string>();
  blobs.set(provider, cache);
  if (cache.has(f.sha!)) return cache.get(f.sha!)!;
  const b = await provider.readFile(repo, f.ref!, f.path);
  if (b.sha !== f.sha)
    throw Error("Baseline changed. Fetch origin before reviewing.");
  if (b.base64.length <= 200000) {
    if (cache.size >= 200) cache.delete(cache.keys().next().value!);
    cache.set(b.sha, b.base64);
  }
  return b.base64;
}
export async function stage(
  provider: GitProvider,
  repo: string,
  ref: string | undefined,
  input: Input[],
  existing: FileChange[],
) {
  checkPaths(input.map((f) => f.path));
  const map = new Map(existing.map((f) => [f.path, f]));
  checkPaths(new Set([...map.keys(), ...input.map((f) => f.path)]));
  const index =
    ref && input.some((f) => !map.has(f.path))
      ? await provider.treeIndex(repo, ref)
      : new Map<string, string>();
  const dirs = new Map<string, Promise<Map<string, string>>>();
  async function lookup(path: string) {
    const parts = path.split("/");
    let dir = "";
    for (const part of parts) {
      const full = dir ? dir + "/" + part : part;
      let nodes = index;
      if (!nodes) {
        if (!dirs.has(dir))
          dirs.set(dir, provider.tree(repo, ref!, dir).then(indexTree));
        nodes = await dirs.get(dir)!;
      }
      const sha = nodes.get(full);
      if (full === path) {
        if (sha === "!" || sha === "dir")
          throw Error("Directory, large file or unsupported file: " + path);
        return sha;
      }
      if (!sha) return undefined;
      if (sha !== "dir")
        throw Error("Path conflicts with remote file: " + full);
      dir = full;
    }
  }
  const changed = await pool(input, async ({ path, after }) => {
    if (after !== null && size(after) > MAX)
      throw Error(path + " exceeds 2.8 MB.");
    const old = map.get(path);
    const sha = old ? old.sha : await lookup(path);
    if (
      old && !old.pending
        ? old.before === after
        : sha === (after === null ? undefined : await hash(after))
    )
      return { path, change: null };
    const change: FileChange = old
      ? { ...old, after, local: true }
      : {
          path,
          after,
          local: true,
          ref,
          sha,
          before: sha ? "" : null,
          pending: !!sha,
        };
    return { path, change };
  });
  let first = "";
  for (const { path, change } of changed) {
    if (change) {
      first ||= path;
      map.set(path, change);
    } else map.delete(path);
  }
  return { files: [...map.values()], first };
}
export function payload(
  group: FileChange[],
  expectedHead: string | null,
  title: string,
  body: string,
): ChangeSet {
  return {
    expectedHead,
    title,
    body,
    bases: new Map(
      group.flatMap((f) => (f.sha ? [[f.path, f.sha] as const] : [])),
    ),
    upserts: group.flatMap((f) =>
      f.after === null ? [] : [{ path: f.path, base64: f.after }],
    ),
    deletions: group.filter((f) => f.after === null).map((f) => f.path),
  };
}

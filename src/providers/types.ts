import type { Collaboration } from "./requests";
import type { ChangeSet, Entry, FileChange } from "../core/types";
export type Page<T> = { entries: T[]; hasMore: boolean };
export type Repo = { name: string; defaultBranch: string; private: boolean };
export type Node = {
  path: string;
  type: string;
  sha: string;
  size?: number;
  mode: string;
};
export type BlobData = { base64: string; sha: string; lastCommitId?: string };
export interface GitProvider extends Collaboration {
  revert?(
    repo: string,
    branch: string,
    id: string,
    expected: string,
  ): Promise<string>;
  inventory(repo: string, ref: string): Promise<Node[] | null>;
  listRepos(page: number): Promise<Page<Repo>>;
  repoInfo(repo: string): Promise<Repo>;
  branches(repo: string, page: number, query?: string): Promise<Page<string>>;
  head(repo: string, branch: string): Promise<string | null>;
  commits(repo: string, branch: string, page: number): Promise<Page<Entry>>;
  tree(repo: string, ref: string, dir?: string): Promise<Node[]>;
  treeIndex(repo: string, ref: string): Promise<Map<string, string> | null>;
  readFile(repo: string, ref: string, path: string): Promise<BlobData>;
  commit(
    repo: string,
    branch: string,
    set: ChangeSet,
  ): Promise<{ id: string; url: string }>;
  commitUrl(repo: string, id: string): string;
  initialLimit?: number;
  groups(
    files: FileChange[],
    branch: string,
    title: string,
    body: string,
    empty: boolean,
    repo: string,
  ): FileChange[][];
}
export const pageOf = <T>(entries: T[], size = 100) => ({
  entries,
  hasMore: entries.length === size,
});
export function indexTree(nodes: Node[]) {
  return new Map(
    nodes.map((n) => [
      n.path,
      n.type === "tree"
        ? "dir"
        : n.type === "blob" && /^100/.test(n.mode) && (n.size ?? 0) <= 2800000
          ? n.sha
          : "!",
    ]),
  );
}
export class HeadMoved extends Error {
  constructor() {
    super("Branch changed. Fetch origin and review before committing.");
  }
}
export class BranchProtected extends Error {
  constructor() {
    super("This branch only accepts reviewed changes.");
  }
}
export function proposalBranch(title: string, now = new Date()) {
  const words = title
    .toLowerCase()
    .replace(new RegExp("[^\\p{L}\\p{M}\\p{N}]+", "gu"), "-");
  const slug = Array.from(words)
    .slice(0, 40)
    .join("")
    .replace(/^-+|-+$/g, "");
  const two = (n: number) => String(n).padStart(2, "0");
  return `push/${slug || "changes"}-${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}`;
}
export async function pool<T, U>(items: T[], fn: (item: T) => Promise<U>) {
  const output: U[] = [];
  for (let i = 0; i < items.length; i += 5)
    output.push(...(await Promise.all(items.slice(i, i + 5).map(fn))));
  return output;
}

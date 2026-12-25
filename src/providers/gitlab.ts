import { collaboration } from "./requests";
import type { ChangeSet, FileChange } from "../core/types";
import { request, paged, validateRepo, ProviderError } from "./http";
import {
  HeadMoved,
  indexTree,
  pool,
  type GitProvider,
  type Node,
} from "./types";
const enc = encodeURIComponent,
  projects = "https://gitlab.com/api/v4/projects";
const root = (repo: string) => {
  validateRepo(repo, false);
  return projects + "/" + enc(repo);
};
const base = (repo: string) => root(repo) + "/repository";
const fileUrl = (repo: string, ref: string, path: string) =>
  base(repo) + "/files/" + enc(path) + "?ref=" + enc(ref);
type Meta = {
  path_with_namespace: string;
  default_branch: string;
  visibility: string;
};
const meta = (m: Meta) => ({
  name: m.path_with_namespace,
  defaultBranch: m.default_branch || "main",
  private: m.visibility !== "public",
});
export function gitlabActions(s: ChangeSet, ids = s.bases) {
  return [
    ...s.upserts.map((f) => ({
      action: s.bases.has(f.path) ? "update" : "create",
      file_path: f.path,
      content: f.base64,
      encoding: "base64",
      last_commit_id: ids.get(f.path),
    })),
    ...s.deletions.map((path) => ({
      action: "delete",
      file_path: path,
      last_commit_id: ids.get(path),
    })),
  ];
}
function groups(
  files: FileChange[],
  branch: string,
  title: string,
  body: string,
) {
  const result: FileChange[][] = [[]];
  const len = (x: unknown) =>
    new TextEncoder().encode(JSON.stringify(x)).length;
  const fixed = len({
    branch,
    commit_message: title + (body ? "\n\n" + body : ""),
    force: false,
    actions: [],
  });
  let size = fixed;
  for (const f of files) {
    const action = {
      action:
        f.after === null ? "delete" : f.before === null ? "create" : "update",
      file_path: f.path,
      ...(f.after === null ? {} : { content: "", encoding: "base64" }),
      last_commit_id: f.before === null ? undefined : "0".repeat(40),
    };
    const n = len(action) + (f.after?.length ?? 0);
    if (size + n + (size === fixed ? 0 : 1) > 300 * 1024 * 1024) {
      result.push([]);
      size = fixed;
    }
    size += n + (size === fixed ? 0 : 1);
    result[result.length - 1].push(f);
  }
  return result;
}
export function gitlab(token: string): GitProvider {
  const get = <T>(url: string) => request<T>("GET", url, { token });
  async function nodes(
    repo: string,
    ref: string,
    dir: string,
    recursive: boolean,
  ) {
    const all: Node[] = [];
    for (let page = 1; ; page++) {
      const { entries: rows, hasMore } = await paged<Node & { id: string }>(
        base(repo) +
          `/tree?ref=${enc(ref)}&path=${enc(dir)}&recursive=${recursive}&per_page=100&page=${page}`,
        token,
      );
      all.push(...rows.map((n) => ({ ...n, sha: n.id })));
      if (!hasMore || !rows.length) return all;
      if (recursive && page >= 20) return null;
      if (page >= 40)
        throw Error(
          "Directory exceeds 4,000 entries. Cannot verify the full tree.",
        );
    }
  }
  return {
    ...collaboration(token, root, false),
    async inventory(repo, ref) {
      return nodes(repo, ref, "", true);
    },
    async listRepos(page) {
      const { entries, hasMore } = await paged<Meta>(
        projects +
          `?membership=true&order_by=last_activity_at&per_page=100&page=${page}`,
        token,
      );
      return { entries: entries.map(meta), hasMore };
    },
    async repoInfo(repo) {
      return meta(await get<Meta>(root(repo)));
    },
    async branches(repo, page, query = "") {
      const { entries, hasMore } = await paged<{ name: string }>(
        base(repo) + `/branches?per_page=100&page=${page}&search=${enc(query)}`,
        token,
      );
      return { entries: entries.map((b) => b.name), hasMore };
    },
    async commits(repo, branch, page) {
      const { entries, hasMore } = await paged<{
        id: string;
        message: string;
        author_name: string;
        committed_date: string;
        parent_ids?: string[];
      }>(
        base(repo) +
          `/commits?ref_name=${enc(branch)}&per_page=30&page=${page}`,
        token,
        30,
      );
      return {
        entries: entries.map((c) => ({
          id: c.id,
          message: c.message,
          author: c.author_name,
          date: c.committed_date,
          parents: c.parent_ids,
        })),
        hasMore,
      };
    },
    async head(repo, branch) {
      const list = await this.branches(repo, 1);
      if (!list.entries.length) return null;
      return (
        await get<{ commit: { id: string } }>(
          base(repo) + "/branches/" + enc(branch),
        )
      ).commit.id;
    },
    async treeIndex(repo, ref) {
      const t = await nodes(repo, ref, "", true);
      return t ? indexTree(t) : null;
    },
    async tree(repo, ref, dir = "") {
      try {
        return (await nodes(repo, ref, dir, false)) ?? [];
      } catch (e) {
        if (dir && e instanceof ProviderError && e.status === 404) return [];
        throw e;
      }
    },
    async readFile(repo, ref, path) {
      const headers = await request<Headers>("HEAD", fileUrl(repo, ref, path), {
        token,
      });
      if (
        !headers.has("x-gitlab-size") ||
        Number(headers.get("x-gitlab-size")) > 2800000
      )
        throw Error("Unsupported or large file: " + path);
      const f = await get<{
        blob_id: string;
        content: string;
        encoding: string;
        size: number;
        last_commit_id: string;
      }>(fileUrl(repo, ref, path));
      if (f.encoding !== "base64" || f.size > 2800000)
        throw Error("Unsupported or large file: " + path);
      return {
        base64: f.content.replace(/\s/g, ""),
        sha: f.blob_id,
        lastCommitId: f.last_commit_id,
      };
    },
    async revert(repo, branch, id, expected) {
      const endpoint = base(repo) + "/commits/" + enc(id) + "/revert";
      const dry = await request<{ dry_run: string }>("POST", endpoint, {
        token,
        body: { branch, dry_run: true },
      });
      if (dry.dry_run !== "success")
        throw Error("GitLab could not verify the revert.");
      if ((await this.head(repo, branch)) !== expected) throw new HeadMoved();
      const c = await request<{ id: string; parent_ids: string[] }>(
        "POST",
        endpoint,
        { token, body: { branch } },
      );
      if (c.parent_ids?.[0] !== expected)
        throw Error(
          "Revert returned a different parent. Fetch origin and inspect history. Do not repeat the revert.",
        );
      return c.id;
    },
    groups,
    commitUrl: (repo, id) => `https://gitlab.com/${repo}/-/commit/${id}`,
    async commit(repo, branch, s) {
      const ids = new Map(
        await pool([...s.bases], async ([path, sha]) => {
          const h = await request<Headers>(
            "HEAD",
            fileUrl(repo, s.expectedHead!, path),
            { token },
          );
          const id = h.get("x-gitlab-last-commit-id");
          if (
            !id ||
            !h.has("x-gitlab-size") ||
            h.get("x-gitlab-blob-id") !== sha ||
            Number(h.get("x-gitlab-size")) > 2800000
          )
            throw Error(
              "Cannot verify baseline for " +
                path +
                ". Fetch origin before retrying.",
            );
          return [path, id] as const;
        }),
      );
      if ((await this.head(repo, branch)) !== s.expectedHead)
        throw new HeadMoved();
      const c = await request<{ id: string }>("POST", base(repo) + "/commits", {
        token,
        body: {
          branch,
          commit_message: s.title + (s.body ? "\n\n" + s.body : ""),
          actions: gitlabActions(s, ids),
          force: false,
        },
      });
      return { id: c.id, url: this.commitUrl(repo, c.id) };
    },
  };
}

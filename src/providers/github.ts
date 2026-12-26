import { collaboration } from "./requests";
import type { ChangeSet, FileChange } from "../core/types";
import { request, paged, ProviderError, validateRepo } from "./http";
import {
  BranchProtected,
  HeadMoved,
  indexTree,
  pageOf,
  type GitProvider,
  type Node,
} from "./types";
const enc = encodeURIComponent;
const root = (repo: string) => {
  validateRepo(repo, true);
  return "https://api.github.com/repos/" + repo;
};
type Meta = { full_name: string; default_branch: string; private: boolean };
const meta = (m: Meta) => ({
  name: m.full_name,
  defaultBranch: m.default_branch || "main",
  private: m.private,
});
type Commit = {
  sha: string;
  commit: { message: string; author: { name: string; date: string } };
  parents?: { sha: string }[];
};
type Content = {
  encoding: string;
  size: number;
  sha: string;
  type?: string;
  content: string;
};
export function githubInput(repo: string, branch: string, s: ChangeSet) {
  return {
    branch: { repositoryNameWithOwner: repo, branchName: branch },
    expectedHeadOid: s.expectedHead,
    message: { headline: s.title, body: s.body },
    fileChanges: {
      additions: s.upserts.map(({ path, base64 }) => ({
        path,
        contents: base64,
      })),
      deletions: s.deletions.map((path) => ({ path })),
    },
  };
}
function mutation(repo: string, branch: string, s: ChangeSet) {
  return {
    query:
      "mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid url}}}",
    variables: { input: githubInput(repo, branch, s) },
  };
}

// Account for the exact JSON envelope, UTF-8 paths and commas within each array.
// Base64 is unescaped ASCII, so measuring it needs no duplicate strings.
function plan(
  files: FileChange[],
  repo: string,
  branch: string,
  title: string,
  body: string,
  limit: number,
) {
  const length = (value: unknown) =>
    new TextEncoder().encode(JSON.stringify(value)).length;
  const fixed = length(
    mutation(repo, branch, {
      expectedHead: "0".repeat(40),
      title,
      body,
      upserts: [],
      deletions: [],
      bases: new Map(),
    }),
  );
  const groups: FileChange[][] = [[]];
  let size = fixed;
  const seen = new Set<boolean>();
  for (const file of files) {
    const { path, after } = file;
    const deletion = after === null;
    const bytes = deletion
      ? length({ path })
      : length({ path, contents: "" }) + after.length;
    if (size > fixed && size + bytes + Number(seen.has(deletion)) > limit) {
      groups.push([]);
      seen.clear();
      size = fixed;
    }
    size += bytes + Number(seen.has(deletion));
    seen.add(deletion);
    groups[groups.length - 1].push(file);
  }
  return groups;
}
export function github(token: string): GitProvider {
  let reportedLimit = 0;
  const get = <T>(url: string) => request<T>("GET", url, { token });
  async function treeAt(repo: string, sha: string, recursive = false) {
    return get<{ tree: Node[]; truncated: boolean }>(
      root(repo) + "/git/trees/" + enc(sha) + (recursive ? "?recursive=1" : ""),
    );
  }
  return {
    ...collaboration(token, root, true),
    async inventory(repo, ref) {
      const t = await treeAt(repo, ref, true);
      return t.truncated || t.tree.length > 40000 ? null : t.tree;
    },
    async listRepos(page) {
      const { entries, hasMore } = await paged<Meta>(
        `https://api.github.com/user/repos?sort=updated&per_page=100&page=${page}`,
        token,
      );
      return { entries: entries.map(meta), hasMore };
    },
    async repoInfo(repo) {
      return meta(await get<Meta>(root(repo)));
    },
    async branches(repo, page, query = "") {
      const { entries, hasMore } = await paged<{ name: string }>(
        root(repo) + `/branches?per_page=100&page=${page}`,
        token,
      );
      return {
        entries: entries.map((b) => b.name).filter((n) => n.includes(query)),
        hasMore,
      };
    },
    async commits(repo, branch, page) {
      try {
        const { entries, hasMore } = await paged<Commit>(
          root(repo) + `/commits?sha=${enc(branch)}&per_page=30&page=${page}`,
          token,
          30,
        );
        return {
          entries: entries.map(({ sha, commit: c, parents }) => ({
            id: sha,
            parents: parents?.map((p) => p.sha),
            message: c.message,
            author: c.author.name,
            date: c.author.date,
          })),
          hasMore,
        };
      } catch (e) {
        if (
          e instanceof ProviderError &&
          e.status === 409 &&
          /empty/i.test(e.message)
        )
          return pageOf([]);
        throw e;
      }
    },
    async head(repo, branch) {
      return (await this.commits(repo, branch, 1)).entries[0]?.id ?? null;
    },
    async treeIndex(repo, ref) {
      const t = await treeAt(repo, ref, true);
      return t.truncated || t.tree.length > 40000 ? null : indexTree(t.tree);
    },
    async tree(repo, ref, dir = "") {
      let t = await treeAt(repo, ref);
      for (const part of dir.split("/").filter(Boolean)) {
        if (t.truncated) throw Error("Directory too large to verify.");
        const child = t.tree.find((n) => n.path === part);
        if (!child) return [];
        if (child.type !== "tree")
          throw Error("Folder conflicts with a remote file.");
        t = await treeAt(repo, child.sha);
      }
      if (t.truncated) throw Error("Directory too large to verify.");
      return t.tree.map((n) => ({
        ...n,
        path: dir ? dir + "/" + n.path : n.path,
      }));
    },
    async readFile(repo, ref, path) {
      let f = await get<Content>(
        root(repo) +
          "/contents/" +
          path.split("/").map(enc).join("/") +
          "?ref=" +
          enc(ref),
      );
      if (f.type !== "file" || f.size > 2800000)
        throw Error("Unsupported or large file: " + path);
      if (f.encoding === "none")
        f = await get<Content>(root(repo) + "/git/blobs/" + f.sha);
      if (f.encoding !== "base64")
        throw Error("Unsupported encoding for " + path);
      return { base64: f.content.replace(/\s/g, ""), sha: f.sha };
    },
    initialLimit: 1,
    groups(files, branch, title, body, empty, repo) {
      return reportedLimit && !empty
        ? plan(files, repo, branch, title, body, reportedLimit)
        : [files];
    },
    commitUrl: (repo, id) => `https://github.com/${repo}/commit/${id}`,
    async commit(repo, branch, s) {
      if (!s.expectedHead) {
        if (s.upserts.length !== 1 || s.deletions.length)
          throw Error(
            "Select a single file to initialize an empty repository, then commit the remaining changes.",
          );
        if ((await this.branches(repo, 1)).entries.length)
          throw new HeadMoved();
        const f = s.upserts[0];
        const result = await request<{ commit: { sha: string } }>(
          "PUT",
          root(repo) + "/contents/" + f.path.split("/").map(enc).join("/"),
          {
            token,
            body: {
              branch,
              content: f.base64,
              message: s.title + (s.body ? "\n\n" + s.body : ""),
            },
          },
        );
        return {
          id: result.commit.sha,
          url: this.commitUrl(repo, result.commit.sha),
        };
      }
      try {
        const r = await request<{
          data: {
            createCommitOnBranch: { commit: { oid: string; url: string } };
          };
        }>("POST", "https://api.github.com/graphql", {
          token,
          body: mutation(repo, branch, s),
        });
        const c = r.data.createCommitOnBranch.commit;
        return { id: c.oid, url: c.url };
      } catch (e) {
        if (e instanceof ProviderError) {
          if (e.code === "STALE_DATA") throw new HeadMoved();
          const cap =
            /request payload cannot be larger than (\d+)\s*M(i?)B/i.exec(
              e.message,
            );
          if (cap && Number(cap[1]) > 0) {
            reportedLimit = Number(cap[1]) * (cap[2] ? 1048576 : 1000000);
            throw Error(
              `GitHub rejected this request (${cap[1]} M${cap[2]}B limit). Review again to see the revised commit count.`,
            );
          }
        }
        if (
          e instanceof ProviderError &&
          /expected.*(?:head|oid|point|commit)|head.*changed|does not match.*(?:branch|ref)|not the head/i.test(
            e.message,
          )
        )
          throw new HeadMoved();
        if (
          e instanceof ProviderError &&
          /protected branch|rule violation|through a pull request|required status check|not authorized to push/i.test(
            e.message,
          )
        )
          throw new BranchProtected();
        throw e;
      }
    },
  };
}

import { NextResponse } from "next/server";
type Change = {
  path: string;
  content: string | null;
  last?: string;
  exists: boolean;
};
const enc = encodeURIComponent;
export async function POST(req: Request) {
  try {
    const { lab, repo, token, branch, op, path, head, files, title, body } =
      await req.json();
    if (
      !token ||
      !repo ||
      !repo
        .split("/")
        .every((s: string) => /^[\w.-]+$/.test(s) && !/^\.+$/.test(s)) ||
      repo.split("/").length < 2 ||
      (!lab && repo.split("/").length !== 2)
    )
      throw Error("Enter a repository path and access token.");
    const root = lab
      ? "https://gitlab.com/api/v4/projects/" + enc(repo)
      : "https://api.github.com/repos/" + repo;
    async function call(url: string, data?: unknown, missing = false) {
      const r = await fetch(url, {
        headers: {
          ...(lab
            ? { "PRIVATE-TOKEN": token }
            : { Authorization: "Bearer " + token }),
          "Content-Type": "application/json",
        },
        method: data ? "POST" : "GET",
        body: data ? JSON.stringify(data) : undefined,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });
      if (missing && r.status === 404) return null;
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || j.errors)
        throw Error(
          String(
            j?.errors?.[0]?.message ||
              j?.message ||
              `Provider error ${r.status}`,
          ).slice(0, 300),
        );
      return j;
    }
    const base = root + (lab ? "/repository" : "");
    const json = NextResponse.json;
    if (op === "connect") {
      const meta = await call(root);
      const list = await call(base + "/branches?per_page=100");
      if (!list.length)
        throw Error(
          "Initialize your repository with a first commit before connecting.",
        );
      return json({
        branch: meta.default_branch || list[0].name,
        branches: list.map((b: { name: string }) => b.name),
      });
    }
    if (!branch || /^\.+$/.test(branch)) throw Error("Choose a branch.");
    const log = async () => {
      const entries = await call(
        base +
          "/commits?per_page=30&" +
          (lab ? "ref_name" : "sha") +
          "=" +
          enc(branch),
      );
      return entries.map(
        (c: {
          id: string;
          sha: string;
          message: string;
          committed_date: string;
          author_name: string;
          commit: { message: string; author: { name: string; date: string } };
        }) =>
          lab
            ? {
                id: c.id,
                message: c.message,
                date: c.committed_date,
                author: c.author_name,
              }
            : {
                id: c.sha,
                message: c.commit.message,
                date: c.commit.author.date,
                author: c.commit.author.name,
              },
      );
    };
    if (op === "log") return json(await log());
    if (!/^[a-f0-9]{40,64}$/.test(head)) throw Error("Refresh your branch.");
    if (!lab && op === "inventory") {
      const tree = await call(base + "/git/trees/" + head + "?recursive=1");
      if (tree.truncated) return json(null);
      const paths = tree.tree.map((node: { path: string }) => node.path);
      return json(
        Buffer.byteLength(JSON.stringify(paths)) < 3600000 ? paths : null,
      );
    }
    if (op === "file") {
      if (!path || path.split("/").some((s: string) => !s || /^\.+$/.test(s)))
        throw Error("Invalid path.");
      let file = await call(
        base +
          (lab
            ? "/files/" + enc(path)
            : "/contents/" + path.split("/").map(enc).join("/")) +
          "?ref=" +
          head,
        undefined,
        true,
      );
      if (!file) return json({ content: null });
      if (
        !lab &&
        file.type === "file" &&
        file.encoding === "none" &&
        file.size <= 2800000
      ) {
        file = await call(base + "/git/blobs/" + file.sha);
      }
      if (
        file.encoding !== "base64" ||
        file.size > 2800000 ||
        file.type === "symlink"
      )
        throw Error("Unsupported or large file: " + path);
      return json({
        content: file.content.replace(/\s/g, ""),
        last: file.last_commit_id,
      });
    }
    if (op !== "push" || !title.trim() || !files.length)
      throw Error("Select changes and enter a summary.");
    if (lab) {
      if ((await log())[0].id !== head)
        throw Error("Branch changed. Fetch origin and review again.");
      const c = await call(base + "/commits", {
        branch,
        commit_message: title + (body ? "\n\n" + body : ""),
        actions: files.map((f: Change) => ({
          action:
            f.content === null ? "delete" : f.exists ? "update" : "create",
          file_path: f.path,
          ...(f.content === null
            ? {}
            : { content: f.content, encoding: "base64" }),
          last_commit_id: f.last,
        })),
      });
      return json({ id: c.id });
    }
    const input = {
      branch: { repositoryNameWithOwner: repo, branchName: branch },
      expectedHeadOid: head,
      message: { headline: title, body },
      fileChanges: {
        additions: files
          .filter((f: Change) => f.content !== null)
          .map((f: Change) => ({ path: f.path, contents: f.content })),
        deletions: files
          .filter((f: Change) => f.content === null)
          .map(({ path }: Change) => ({ path })),
      },
    };
    const result = await call("https://api.github.com/graphql", {
      query:
        "mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid}}}",
      variables: { input },
    });
    return json({ id: result.data.createCommitOnBranch.commit.oid });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Request failed" },
      { status: 400 },
    );
  }
}

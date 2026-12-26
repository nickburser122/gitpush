import { expect, it } from "vitest";
import { encode } from "../../src/core/base64";
import { blobSha } from "../../src/core/sha";
import type { ChangeSet } from "../../src/core/types";
import { github } from "../../src/providers/github";
import { ProviderError, request } from "../../src/providers/http";
import { BranchProtected, HeadMoved } from "../../src/providers/types";

function env(name: string) {
  const value = process.env[name];
  if (!value) throw Error(name + " is required for the live test.");
  return value;
}

const file = (path: string, content: string) => ({
  path,
  base64: encode(content),
});
const names = (kind: string, count: number) =>
  Array.from({ length: count }, (_, i) => `ci-push/${kind}-${i}.txt`);
const set = (
  expectedHead: string,
  title: string,
  upserts: ChangeSet["upserts"],
  deletions: string[] = [],
): ChangeSet => ({
  expectedHead,
  title,
  body: "",
  upserts,
  deletions,
  bases: new Map(),
});

it("lands 194 changes as one commit and refuses a stale head", async () => {
  const token = env("LIVE_TOKEN"),
    repo = env("LIVE_REPO"),
    branch = "gitpush-ci/" + env("LIVE_RUN"),
    p = github(token);
  const main = await p.head(repo, "main");
  if (!main) throw Error("main has no commits.");
  let created = false;
  try {
    await p.createBranch(repo, branch, main);
    created = true;
    const edited = names("edit", 120),
      removed = names("remove", 14),
      added = names("add", 60);
    const seed = await p.commit(
      repo,
      branch,
      set(
        main,
        "Seed live test",
        [...edited, ...removed].map((path) => file(path, "before " + path)),
      ),
    );
    const upserts = [...edited, ...added].map((path) =>
      file(path, "after " + path),
    );
    const push = await p.commit(
      repo,
      branch,
      set(seed.id, "Push 194 changes", upserts, removed),
    );
    expect(upserts.length + removed.length).toBe(194);
    expect(await p.head(repo, branch)).toBe(push.id);
    expect(await p.parents(repo, push.id)).toEqual([seed.id]);
    const tree = await p.treeIndex(repo, push.id);
    if (!tree) throw Error("Tree is incomplete.");
    for (const { path, base64 } of upserts)
      expect(tree.get(path), path).toBe(await blobSha(base64));
    expect(removed.filter((path) => tree.has(path))).toEqual([]);
    await expect(
      p.commit(
        repo,
        branch,
        set(seed.id, "Stale push", [file("ci-push/stale.txt", "stale")]),
      ),
    ).rejects.toBeInstanceOf(HeadMoved);
    expect(await p.head(repo, branch)).toBe(push.id);
  } finally {
    await request(
      "DELETE",
      `https://api.github.com/repos/${repo}/git/refs/heads/${branch}`,
      { token },
    ).catch((error: unknown) => {
      if (created) throw error;
    });
  }
});

it("is refused by protected-check without moving it", async () => {
  const repo = env("LIVE_REPO"),
    p = github(env("LIVE_TOKEN"));
  const head = await p
    .head(repo, "protected-check")
    .catch((error: unknown) => {
      if (
        error instanceof ProviderError &&
        (error.status === 404 || error.status === 422)
      )
        return null;
      throw error;
    });
  if (!head)
    throw Error(
      "Branch protected-check is missing. Create it with a ruleset that requires pull requests.",
    );
  await expect(
    p.commit(
      repo,
      "protected-check",
      set(head, "Push to a protected branch", [
        file("ci-push/protected.txt", "refused"),
      ]),
    ),
  ).rejects.toBeInstanceOf(BranchProtected);
  expect(await p.head(repo, "protected-check")).toBe(head);
});

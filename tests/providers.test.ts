import { afterEach, expect, it, vi } from "vitest";
import { github, githubInput } from "../src/providers/github";
import { gitlab } from "../src/providers/gitlab";
import type { ChangeSet } from "../src/core/types";
import {
  BranchProtected,
  HeadMoved,
  proposalBranch,
} from "../src/providers/types";
import { execFileSync } from "node:child_process";
const s: ChangeSet = {
  expectedHead: null,
  title: "Initial",
  body: "",
  upserts: [{ path: "index.ts", base64: "YQ==" }],
  deletions: [],
  bases: new Map(),
};
const repo = "group/project",
  branch = "main";
afterEach(() => vi.restoreAllMocks());
it("initializes GitHub with a single PUT and no proxy", async () => {
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json({ commit: { sha: "new" } }));
  const p = github("fixture");
  expect((await p.commit(repo, branch, s)).id).toBe("new");
  expect(fetcher).toHaveBeenLastCalledWith(
    "https://api.github.com/repos/group/project/contents/index.ts",
    expect.objectContaining({
      method: "PUT",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
    }),
  );
});
it("names the GitHub branch with exactly repository and branch", () => {
  expect(githubInput(repo, branch, s).branch).toStrictEqual({
    repositoryNameWithOwner: repo,
    branchName: branch,
  });
});
it("issues one GraphQL write with 105 changes", async () => {
  const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({
      data: { createCommitOnBranch: { commit: { oid: "new", url: "url" } } },
    }),
  );
  const p = github("fixture");
  await p.commit(repo, branch, {
    ...s,
    expectedHead: "old",
    upserts: Array.from({ length: 105 }, (_, i) => ({
      path: `file${i}`,
      base64: "YQ==",
    })),
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0]).toBe("https://api.github.com/graphql");
  expect(
    JSON.parse(String(fetcher.mock.calls[0][1]?.body)).variables.input
      .expectedHeadOid,
  ).toBe("old");
});
it("blocks GitLab writes when branch moves", async () => {
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json([{ name: branch }]))
    .mockResolvedValueOnce(Response.json({ commit: { id: "new" } }));
  await expect(
    gitlab("fixture").commit(repo, branch, { ...s, expectedHead: "old" }),
  ).rejects.toBeInstanceOf(HeadMoved);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("uses only metadata for unopened GitLab files and binds last_commit_id", async () => {
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      new Response(null, {
        headers: {
          "x-gitlab-last-commit-id": "last",
          "x-gitlab-blob-id": "blob",
          "x-gitlab-size": "123",
        },
      }),
    )
    .mockResolvedValueOnce(Response.json([{ name: branch }]))
    .mockResolvedValueOnce(Response.json({ commit: { id: "old" } }))
    .mockResolvedValueOnce(Response.json({ id: "new" }));
  await gitlab("fixture").commit(repo, branch, {
    ...s,
    expectedHead: "old",
    bases: new Map([["index.ts", "blob"]]),
  });
  expect(fetcher.mock.calls.map((c) => c[1]?.method)).toEqual([
    "HEAD",
    "GET",
    "GET",
    "POST",
  ]);
  expect(JSON.parse(String(fetcher.mock.calls[3][1]?.body))).toMatchObject({
    force: false,
    actions: [{ action: "update", last_commit_id: "last" }],
  });
});
it("issues only a single create request for empty GitLab projects", async () => {
  const f = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json({ id: "first" }));
  await gitlab("fixture").commit(repo, branch, s);
  expect(f).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(f.mock.calls[1][1]?.body))).toMatchObject({
    branch,
    force: false,
    actions: [{ action: "create" }],
  });
});

it("honors pagination metadata even if pages are not full", async () => {
  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json([{ name: "topic" }], {
        headers: { Link: '<https://api.github.com/example>; rel="next"' },
      }),
    )
    .mockResolvedValueOnce(
      Response.json([{ name: "one" }], { headers: { "X-Next-Page": "2" } }),
    )
    .mockResolvedValueOnce(
      Response.json(Array(100).fill({ name: "last" }), {
        headers: { "X-Next-Page": "" },
      }),
    );
  expect((await github("fixture").branches(repo, 1)).hasMore).toBe(true);
  const p = gitlab("fixture");
  expect((await p.branches(repo, 1)).hasMore).toBe(true);
  expect((await p.branches(repo, 2)).hasMore).toBe(false);
});

it("treats a GraphQL STALE_DATA result as a head move, not a retry", async () => {
  const f = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({
      errors: [{ type: "STALE_DATA", message: "Ref no longer current" }],
    }),
  );
  await expect(
    github("fixture").commit(repo, branch, { ...s, expectedHead: "old" }),
  ).rejects.toBeInstanceOf(HeadMoved);
  expect(f).toHaveBeenCalledTimes(1);
});

it("replans only after an explicit body limit and never retries the write", async () => {
  const files = ["a", "b", "c"].map((path) => ({
    path,
    before: null,
    after: "a".repeat(490000),
  }));
  const f = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json(
        { message: "The request payload cannot be larger than 1MB" },
        { status: 413 },
      ),
    );
  const p = github("fixture");
  const plan = () => p.groups(files, branch, "title", "", false, repo);
  expect(plan()).toEqual([files]);
  await expect(
    p.commit(repo, branch, {
      ...s,
      expectedHead: "old",
      upserts: files.map((file) => ({ path: file.path, base64: file.after })),
    }),
  ).rejects.toThrow(/Review again/);
  expect(plan().map((group) => group.length)).toEqual([2, 1]);
  expect(f).toHaveBeenCalledTimes(1);
});

it("does not split large selections below the documented GitLab body limit", () => {
  const content = "A".repeat(3500000);
  const files = Array.from({ length: 180 }, (_, i) => ({
    path: `file${i}`,
    before: null,
    after: i % 2 ? content : "",
  }));
  const groups = gitlab("fixture").groups(
    files,
    branch,
    "title",
    "",
    false,
    repo,
  );
  expect(groups.length).toBe(2);
  expect(groups[0].length).toBeGreaterThan(100);
  expect(groups.flat().map((f) => f.path)).toEqual(files.map((f) => f.path));
});

it("reports the first provider validation error without disclosing credentials", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json(
      { errors: [{ message: "Invalid fixture" }, { message: "other error" }] },
      { status: 422 },
    ),
  );
  await expect(github("fixture").repoInfo(repo)).rejects.toThrow(
    /Invalid \[redacted\]/,
  );
});

it("rejects changed GitLab metadata without any write", async () => {
  const f = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      new Response(null, {
        headers: {
          "x-gitlab-last-commit-id": "last",
          "x-gitlab-size": "42",
          "x-gitlab-blob-id": "changed",
        },
      }),
    );
  await expect(
    gitlab("fixture").commit(repo, branch, {
      ...s,
      expectedHead: "old",
      bases: new Map([["index.ts", "before"]]),
    }),
  ).rejects.toThrow(/baseline/);
  expect(f).toHaveBeenCalledTimes(1);
  expect(f.mock.calls[0][1]?.method).toBe("HEAD");
});

const refused = (message: string, type = "FORBIDDEN") =>
  vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ errors: [{ type, message }] }));
const push = () =>
  github("fixture").commit(repo, branch, { ...s, expectedHead: "old" });

it.each([
  "Protected branch update failed for refs/heads/main.",
  "Repository rule violations found\n\nChanges must be made.",
  "Changes must be made through a pull request.",
  'Required status check "check" is expected.',
  "You're not authorized to push to this branch.",
])("reports a protected branch after one write: %s", async (message) => {
  const f = refused(message);
  await expect(push()).rejects.toBeInstanceOf(BranchProtected);
  expect(f).toHaveBeenCalledTimes(1);
});

it("checks for a moved head before protection", async () => {
  refused("Protected branch update failed", "STALE_DATA");
  await expect(push()).rejects.toBeInstanceOf(HeadMoved);
});

it.each([
  ["Fix the login page", "push/fix-the-login-page-0305-0907"],
  ["  ..a//b~^:?*[\\ @{x}.lock. ", "push/a-b-x-lock-0305-0907"],
  ["修复登录错误", "push/修复登录错误-0305-0907"],
  ["Исправить вход", "push/исправить-вход-0305-0907"],
  ["हिन्दी", "push/हिन्दी-0305-0907"],
  ["!!! 🎉", "push/changes-0305-0907"],
  [
    "word ".repeat(30),
    "push/word-word-word-word-word-word-word-word-0305-0907",
  ],
])("suggests a valid branch for %j", (title, name) => {
  expect(proposalBranch(title, new Date(2026, 2, 5, 9, 7))).toBe(name);
  expect(() =>
    execFileSync("git", ["check-ref-format", "--branch", name]),
  ).not.toThrow();
});

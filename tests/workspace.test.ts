import { afterEach, expect, it, vi } from "vitest";
import { demo, demoProvider, initialLog } from "../src/providers/demo";
import { github } from "../src/providers/github";
import { gitlab } from "../src/providers/gitlab";
import { encode } from "../src/core/base64";
import { revision, inverse, readDelta } from "../src/state/history";
import { draftKey, safeDraft, type Draft } from "../src/state/drafts";
import { stage, payload } from "../src/state/staging";
import { HeadMoved } from "../src/providers/types";
const repo = "owner/test";
const tip = initialLog[0].id;
const api = (...data: unknown[]) => {
  const fn = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json(data.shift()),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
};
afterEach(() => vi.unstubAllGlobals());
it("isolates demo trees, stages a nested path, and restores an inverse without rewriting history", async () => {
  const requests = api(),
    p = demoProvider();
  expect(
    (await p.tree(repo, tip)).some(
      (n) => n.path === "src" && n.type === "tree",
    ),
  ).toBe(true);
  const path = "src/new.ts";
  const staged = await stage(
    p,
    repo,
    tip,
    [{ path, after: encode("first") }],
    [],
  );
  const a = await p.commit(
    repo,
    "main",
    payload(staged.files, tip, "first", ""),
  );
  const r = await revision(p, repo, a.id);
  expect((await readDelta(p, repo, r, r.rows[0])).after).toBe(encode("first"));
  expect(await inverse(p, repo, a.id, r)).toEqual([{ path, after: null }]);
  const updated = await stage(
    p,
    repo,
    a.id,
    [{ path, after: encode("second") }],
    [],
  );
  const b = await p.commit(
    repo,
    "main",
    payload(updated.files, a.id, "second", ""),
  );
  await expect(inverse(p, repo, b.id, r)).rejects.toThrow(
    "Changed since commit",
  );
  expect(await p.parents(repo, b.id)).toEqual([a.id]);
  expect(requests).not.toHaveBeenCalled();
});
it("blocks incomplete trees and merge inverses", async () => {
  const p = demoProvider(),
    r = await revision(p, repo, tip);
  await expect(inverse(p, repo, tip, { ...r, merge: true })).rejects.toThrow();
  await expect(
    inverse(p, repo, tip, { ...r, partial: true }),
  ).rejects.toThrow();
  vi.spyOn(p, "inventory").mockResolvedValue(null);
  await expect(revision(p, repo, initialLog[1].id)).rejects.toThrow(
    /Incomplete/,
  );
});
it.each(["squash", "merge"] as const)(
  "supports local %s without network calls",
  async (action) => {
    const requests = api(),
      p = demoProvider();
    await p.createBranch(repo, "topic", tip);
    const staged = await stage(
      p,
      repo,
      tip,
      [{ path: "docs/test", after: encode("hello") }],
      [],
    );
    const c = await p.commit(
      repo,
      "topic",
      payload(staged.files, tip, "topic", ""),
    );
    const item = await p.propose(repo, "topic", "main", "Changes", "");
    await p.decide(repo, item, action);
    expect((await p.proposals(repo, 1)).entries).toHaveLength(0);
    const head = await p.head(repo, "main");
    expect(head).not.toBe(tip);
    expect(head === c.id).toBe(action === "merge");
    expect(requests).not.toHaveBeenCalled();
  },
);
const pull = {
  number: 5,
  title: "change",
  head: { ref: "work", sha: "old" },
  base: { ref: "main", sha: "main-id" },
  state: "open",
  mergeable: true,
  mergeable_state: "clean",
};
it("rechecks pull request head and makes no write after a race", async () => {
  const fn = api(pull, {}, { ...pull, head: { ...pull.head, sha: "new" } }, {}),
    p = github("fixture");
  const item = await p.proposal(repo, 5);
  await expect(p.decide(repo, item, "squash")).rejects.toThrow(/changed/);
  expect(fn.mock.calls.every(([, init]) => init.method === "GET")).toBe(true);
});
it("uses a pinned GitHub SHA and the reviewed merge method", async () => {
  const fn = api(pull, {}, pull, {}, { merged: true }),
    p = github("fixture");
  await p.decide(repo, await p.proposal(repo, 5), "squash");
  expect(JSON.parse(String(fn.mock.calls.at(-1)![1].body))).toEqual({
    sha: "old",
    merge_method: "squash",
  });
});
it("uses GitLab project encoding and merge request IID", async () => {
  const item = {
    iid: 9,
    title: "fix",
    source_branch: "a",
    target_branch: "b",
    sha: "new",
    state: "opened",
    detailed_merge_status: "mergeable",
  };
  const fn = api(item, item, { state: "merged" }),
    p = gitlab("fixture");
  await p.decide(repo, await p.proposal(repo, 9), "merge");
  expect(fn.mock.calls[2][0]).toContain("owner%2Ftest/merge_requests/9/merge");
  expect(JSON.parse(String(fn.mock.calls[2][1].body))).toEqual({
    sha: "new",
    squash: false,
  });
});
it("dry runs GitLab revert then blocks a moved head", async () => {
  const fn = api({ dry_run: "success" }, [{ name: "main" }], {
    commit: { id: "other" },
  });
  await expect(
    gitlab("fixture").revert!(repo, "main", "sha", "old"),
  ).rejects.toBeInstanceOf(HeadMoved);
  expect(
    fn.mock.calls.filter(([, init]) => init.method === "POST"),
  ).toHaveLength(1);
});
it("keeps branch drafts separate and avoids saving credential-shaped content", () => {
  const d: Draft = {
    version: 1,
    title: "summary",
    body: "",
    files: [],
    excluded: [],
  };
  expect(safeDraft(d)).toBe(true);
  expect(
    safeDraft({
      ...d,
      files: [{ path: "a", after: encode("github_pat_example") }],
    }),
  ).toBe(false);
  expect(
    safeDraft({
      ...d,
      editor: { path: "a", value: "glpat-example", mode: "Edit file" },
    }),
  ).toBe(false);
  expect(draftKey(demo)).not.toBe(draftKey({ ...demo, branch: "feature/new" }));
});

import { afterEach, expect, it, vi } from "vitest";
import { github } from "../src/providers/github";
import { gitlab } from "../src/providers/gitlab";
import type { ChangeSet } from "../src/core/types";
import { HeadMoved } from "../src/providers/types";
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
it("issues one GraphQL write with 105 changes", async () => {
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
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

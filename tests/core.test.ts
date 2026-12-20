import { describe, expect, it, vi } from "vitest";
import { valid, checkPaths } from "../src/core/paths";
import { text, bytes, encode, decode } from "../src/core/base64";
import { compare } from "../src/core/diff";
import { fileKind } from "../src/core/fileKind";
import { highlight } from "../src/ui/Highlight";
import { renderToStaticMarkup } from "react-dom/server";
import { blobSha } from "../src/core/sha";
import { scan, suspicious } from "../src/core/secrets";
import { demoProvider, demo } from "../src/providers/demo";
import { githubInput } from "../src/providers/github";
import { gitlabActions } from "../src/providers/gitlab";
import { stage, payload } from "../src/state/staging";
import { request, Expired } from "../src/providers/http";

describe("paths", () => {
  it.each([
    "a/../b",
    "node_modules/x",
    "a/.ssh/id",
    "a/.aws/credentials",
    ".gnupg",
    ".git/config",
    ".next/x",
    ".npmrc",
    ".netrc",
    ".git-credentials",
    ".envrc",
    "a/b.pem",
    "id_ed25519",
    "ID_RSA",
    "credentials.json",
    "a.key",
    "x.p12",
    "a.jks",
    "a.pfx",
    "a.keystore",
    "a/ b",
    "a.",
    "a/b ",
    "a\\b",
    "a\u202eb",
    "a\n",
    "a//b",
    "/a",
    "x".repeat(350),
  ])("rejects %s", (path) => expect(valid(path)).toBe(false));
  it("detects case and ancestor collisions in either order", () => {
    for (const paths of [
      ["a/b", "A/B"],
      ["a/b", "A"],
      ["B", "b/c"],
    ])
      expect(() => checkPaths(paths)).toThrow();
    expect(() => checkPaths(["src/main.ts", "src/page.tsx"])).not.toThrow();
  });
});
it("hashes canonical git blob bytes", async () => {
  expect(await blobSha("")).toBe("e69de29bb2d1d6434b8b29ae775ad8c2e48c5391");
  expect(await blobSha(encode("hello\n"))).toBe(
    "ce013625030ba8dba906f756967f9e9ca394464a",
  );
});
it("round trips across base64 chunks and refuses invalid text", () => {
  const s = "🪐".repeat(300000);
  expect(new TextDecoder().decode(decode(encode(s)))).toBe(s);
  expect(text(encode(s))).toBeNull();
  expect(text(bytes(Uint8Array.of(255)))).toBeNull();
  expect(text(encode("a\0"))).toBeNull();
  expect(text(encode("a".repeat(150000)))?.length).toBe(150000);
  expect(() => encode("a".repeat(2800001))).toThrow();
});
it("pairs replacements, reports stats and caps display", () => {
  const f = { before: encode("a\nb\n"), after: encode("a\nc\nd\n") };
  const d = compare(f);
  expect(d?.rows.map((r) => r.kind)).toEqual(["", "del", "add", "add"]);
  expect(d?.pairs[1].map((r) => r?.line)).toEqual(["b", "c"]);
  expect(compare(f, true)).toMatchObject({
    plus: 2,
    minus: 1,
    rows: [],
    pairs: [],
  });
  expect(
    compare({ before: null, after: encode("a\n".repeat(2501)) })?.rows,
  ).toEqual([]);
});
it("finds warning patterns across chunk boundaries", () => {
  expect(scan(encode("x".repeat(1048571) + "github_pat_fixture"))).toBe(true);
  for (const s of [
    "-----BEGIN RSA PRIVATE KEY-----",
    "glpat-",
    "AKIA1234567890123456",
    "ghp_",
    "gho_",
    "ghu_",
    "ghs_",
    "ghr_",
    "sk_live_",
  ])
    expect(suspicious(s)).toBe(true);
  expect(scan(encode("normal file"))).toBe(false);
});
it("detects extension from filename only", () => {
  expect(fileKind("src.V2/a.TSX").language).toBe("tsx");
  expect(fileKind("lib.ts/name").language).toBe("plain");
});
const attack =
  "<script>alert(1)</script><img onerror=alert(2) src=x> `${value}` &lt;script&gt;";
it.each(["tsx", "jsx", "js", "ts", "json", "html", "css", "md"])(
  "escapes untrusted Prism markup: %s",
  (ext) => {
    const html = renderToStaticMarkup(highlight("a." + ext, attack));
    expect(html.replace(/<\/?span(?: class="[\w -]+")?>/g, "")).not.toContain(
      "<",
    );
    expect(html).toContain("&lt;");
    expect(
      renderToStaticMarkup(highlight("a." + ext, "x".repeat(1001) + attack)),
    ).not.toContain("<");
  },
);
const change = {
  expectedHead: "abc",
  title: "test",
  body: "description",
  upserts: [
    { path: "foo", base64: "YQ==" },
    { path: "bar", base64: "" },
  ],
  deletions: ["old"],
  bases: new Map([
    ["foo", "sha"],
    ["old", "sha2"],
  ]),
};
it("builds atomic guarded GraphQL changes", () => {
  expect(githubInput("a/b", "main", change)).toMatchObject({
    branch: { repositoryNameWithOwner: "a/b", branchName: "main" },
    expectedHeadOid: "abc",
    fileChanges: {
      additions: [
        { path: "foo", contents: "YQ==" },
        { path: "bar", contents: "" },
      ],
      deletions: [{ path: "old" }],
    },
  });
});
it("sends GitLab file commit ids on update and deletion", () => {
  expect(
    gitlabActions(
      change,
      new Map([
        ["foo", "id"],
        ["old", "last"],
      ]),
    ),
  ).toMatchObject([
    { action: "update", last_commit_id: "id" },
    { action: "create", content: "" },
    { action: "delete", last_commit_id: "last" },
  ]);
});
it("demo commit is local, head checked, unchanged staging requires no reads", async () => {
  const p = demoProvider();
  const read = vi.spyOn(p, "readFile");
  const head = await p.head(demo.repo, "main");
  const input = [{ path: "src/a.ts", after: encode("abc") }];
  const s = payload([{ ...input[0], before: null }], head, "Add file", "");
  const { id } = await p.commit(demo.repo, "main", s);
  expect(await p.head(demo.repo, "main")).toBe(id);
  await expect(p.commit(demo.repo, "main", s)).rejects.toThrow(
    "Branch changed",
  );
  expect((await stage(p, demo.repo, id, input, [])).files).toHaveLength(0);
  expect(read).not.toHaveBeenCalled();
  expect(
    (await p.commits(demo.repo, "main", 1)).entries[0].changes?.[0].after,
  ).toBe(input[0].after);
});
it("maps expiry and retry delays without retrying writes", async () => {
  const fetcher = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response("", { status: 401 }))
    .mockResolvedValueOnce(
      new Response("", { status: 429, headers: { "Retry-After": "42" } }),
    );
  try {
    const write = () =>
      request("PUT", "https://api.github.com/test", { token: "fixture" });
    await expect(write()).rejects.toBeInstanceOf(Expired);
    await expect(write()).rejects.toThrow("42 seconds");
    expect(fetcher).toHaveBeenCalledTimes(2);
  } finally {
    fetcher.mockRestore();
  }
});

it("uses directory metadata on a truncated tree without reading files", async () => {
  const p = demoProvider();
  const read = vi.spyOn(p, "readFile");
  vi.spyOn(p, "treeIndex").mockResolvedValue(null);
  const tree = vi
    .spyOn(p, "tree")
    .mockResolvedValueOnce([
      { path: "src", type: "tree", mode: "040000", sha: "dir" },
    ])
    .mockResolvedValueOnce([
      {
        path: "src/a",
        type: "blob",
        mode: "100644",
        sha: await blobSha(encode("same")),
      },
      { path: "src/b", type: "blob", mode: "100644", sha: "old" },
    ]);
  const result = await stage(
    p,
    demo.repo,
    "ref",
    [
      { path: "src/a", after: encode("same") },
      { path: "src/b", after: encode("changed") },
    ],
    [],
  );
  expect(result.files).toMatchObject([
    { path: "src/b", pending: true, sha: "old" },
  ]);
  expect(tree).toHaveBeenCalledTimes(2);
  expect(read).not.toHaveBeenCalled();
});

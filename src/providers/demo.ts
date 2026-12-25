import { checkDecision, type Proposal } from "./requests";
const header = `import React from 'react'
import { Link } from 'react-router-dom'
import { Logo } from './Logo'

const navigation = [
  { name: 'Home', href: '/' },
  { name: 'Products', href: '/products' },
  { name: 'About', href: '/about' },
]

export function Header() {
  return (
    <header className="site-header">
      <div className="container">
        <Logo />
        <nav className="navigation">
          {navigation.map((item) => (
            <Link key={item.name} to={item.href}>
              {item.name}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  )
}`;
const updated = header
  .replace("import React", "import React, { useState }")
  .replace(
    "import { Logo }",
    `import { Menu, X } from 'lucide-react'
import { Logo }`,
  )
  .replace(
    "  { name: 'Products', href: '/products' },",
    `  { name: 'Features', href: '/features' },
  { name: 'Pricing', href: '/pricing' },
  { name: 'Docs', href: '/docs' },`,
  )
  .replace(
    "  return (",
    `  const [isOpen, setIsOpen] = useState(false)

  return (`,
  )
  .replace('"site-header"', '"site-header sticky"')
  .replace(
    '        <nav className="navigation">',
    `        <button onClick={() => setIsOpen(!isOpen)}>
          {isOpen ? <X /> : <Menu />}
        </button>
        <nav data-open={isOpen}>`,
  );
function change(path: string, a: string | null, b: string | null): FileChange {
  return {
    path,
    before: a === null ? null : encode(a + "\n"),
    after: b === null ? null : encode(b + "\n"),
  };
}
export const sample = [
  change("src/components/Header.tsx", header, updated),
  change(
    "src/components/Button.tsx",
    `export function Button({ children }) {
  return <button>{children}</button>
}`,
    `export function Button({ children, onClick }) {
  return (
    <button className="btn" onClick={onClick}>
      {children}
    </button>
  )
}`,
  ),
  change(
    "src/hooks/useScroll.ts",
    null,
    `import { useEffect, useState } from 'react'

export function useScroll() {
  const [offset, setOffset] = useState(0)
  useEffect(() => {
    const update = () => setOffset(window.scrollY)
    window.addEventListener('scroll', update)
    return () => window.removeEventListener('scroll', update)
  }, [])
  return offset
}`,
  ),
  change(
    "src/styles/globals.css",
    `.site-header {
  padding: 16px;
}`,
    `.site-header {
  padding: 20px 24px;
  background: var(--surface);
}

.sticky {
  position: sticky;
  top: 0;
  z-index: 10;
}`,
  ),
  change(
    "src/utils/helpers.ts",
    `export const trim = (value: string) => value.trim()`,
    null,
  ),
  change(
    "package.json",
    `{
  "name": "orbit-web",
  "version": "1.2.0"
}`,
    `{
  "name": "orbit-web",
  "version": "1.3.0",
  "dependencies": {
    "lucide-react": "^0.516.0"
  }
}`,
  ),
  change(
    "README.md",
    "# Orbit Web",
    "# Orbit Web\n\nRun `npm run dev` to start the local server.",
  ),
];
export const initialLog: Entry[] = [
  "Set up navigation layout",
  "Update theme colors",
  "Add shared UI components",
  "Initialize Orbit web",
].map((message, i) => ({
  message,
  id: ["ec132af", "86af321", "93cc24e", "3ab430c"][i],
  author: "Alex Morgan",
  date: `2026-03-0${7 - i}T12:00:00Z`,
}));
import type { Entry, FileChange, Account } from "../core/types";
import { encode } from "../core/base64";
import { blobSha } from "../core/sha";
import { HeadMoved, pageOf, type GitProvider } from "./types";
export const demo: Account = {
  kind: "demo",
  repo: "alexmorgan/orbit-web",
  branch: "main",
  branches: ["main", "develop", "feature/navigation"],
};
export function demoProvider(): GitProvider {
  const logs = new Map<string, Entry[]>(),
    snapshots = new Map<string, Map<string, string>>();
  const initial = new Map(
    sample.flatMap((f) =>
      f.before === null ? [] : [[f.path, f.before] as const],
    ),
  );
  const parents = new Map<string, string>();
  const requests = new Map<number, Proposal>();
  const forks = new Map<string, string>();
  const log = (branch: string) => logs.get(branch) ?? initialLog;
  for (const [i, c] of initialLog.entries()) {
    const next = initialLog[i + 1];
    if (next) parents.set(c.id, next.id);
    snapshots.set(c.id, new Map([...initial].filter((_, j) => j % 4 >= i)));
  }
  const snapshot = (ref: string) => snapshots.get(ref) ?? initial;
  const repo = { name: demo.repo, defaultBranch: "main", private: false };
  return {
    async parents(_, id) {
      return parents.has(id) ? [parents.get(id)!] : [];
    },
    async createBranch(_, name, sha) {
      if (demo.branches.includes(name) || logs.has(name))
        throw Error("Branch already exists");
      for (const items of [initialLog, ...logs.values()]) {
        const i = items.findIndex((c) => c.id === sha);
        if (i !== -1) {
          logs.set(name, items.slice(i));
          forks.set(name, sha);
          return;
        }
      }
      throw new HeadMoved();
    },
    async proposal(_, id) {
      const p = requests.get(id);
      if (!p) throw Error("Unknown request");
      const base = log(p.target)[0].id;
      const ready = base === forks.get(p.source);
      return {
        ...p,
        sha: log(p.source)[0].id,
        base,
        ready,
        status: ready ? "Ready · demo" : "Target diverged · demo",
      };
    },
    async proposals(repo) {
      return pageOf(
        await Promise.all(
          [...requests.values()]
            .filter((p) => p.open)
            .map((p) => this.proposal(repo, p.id)),
        ),
      );
    },
    async propose(repo, source, target, title) {
      if (
        source === target ||
        !logs.has(source) ||
        (!demo.branches.includes(target) && !logs.has(target))
      )
        throw Error("Choose two existing, different branches");
      const id = requests.size + 1;
      requests.set(id, {
        id,
        source,
        target,
        title,
        sha: "",
        ready: false,
        url: "",
        status: "",
        open: true,
      });
      return this.proposal(repo, id);
    },
    async decide(repo, item, action) {
      const p = await this.proposal(repo, item.id);
      checkDecision(item, p, action);
      if (action === "merge") logs.set(p.target, log(p.source));
      if (action === "squash") {
        const old = snapshot(p.base!),
          next = snapshot(p.sha);
        await this.commit(repo, p.target, {
          expectedHead: p.base!,
          title: p.title,
          body: "",
          bases: new Map(),
          upserts: [...next]
            .filter(([path, b]) => old.get(path) !== b)
            .map(([path, base64]) => ({ path, base64 })),
          deletions: [...old.keys()].filter((path) => !next.has(path)),
        });
      }
      requests.set(p.id, { ...p, open: false });
    },
    async listRepos() {
      return pageOf([repo]);
    },
    async repoInfo() {
      return repo;
    },
    async branches() {
      return pageOf([...new Set([...demo.branches, ...logs.keys()])]);
    },
    async commits(_, branch) {
      return pageOf(
        log(branch).map((c) => ({
          ...c,
          parents: parents.has(c.id) ? [parents.get(c.id)!] : [],
        })),
      );
    },
    async head(_, branch) {
      return (logs.get(branch) ?? initialLog)[0].id;
    },
    async tree(repo, ref, dir = "") {
      const prefix = dir ? dir + "/" : "";
      const seen = new Set<string>();
      return (await this.inventory(repo, ref))!
        .filter((n) => n.path.startsWith(prefix))
        .map((n) => {
          const path = prefix + n.path.slice(prefix.length).split("/")[0];
          return path === n.path
            ? n
            : { path, type: "tree", sha: path, mode: "040000" };
        })
        .filter((n) => !seen.has(n.path) && seen.add(n.path));
    },
    async inventory(_, ref) {
      return Promise.all(
        [...snapshot(ref)].map(async ([path, s]) => ({
          path,
          type: "blob",
          mode: "100644",
          sha: await blobSha(s),
        })),
      );
    },
    async treeIndex(repo, ref) {
      const index = new Map<string, string>();
      for (const n of (await this.inventory(repo, ref))!) {
        index.set(n.path, n.sha);
        let dir = n.path;
        while (dir.includes("/")) {
          dir = dir.slice(0, dir.lastIndexOf("/"));
          index.set(dir, "dir");
        }
      }
      return index;
    },
    async readFile(_, ref, path) {
      const base64 = snapshot(ref).get(path);
      if (base64 === undefined) throw Error("Missing demo file.");
      return { base64, sha: await blobSha(base64) };
    },
    groups: (files) => [files],
    commitUrl: () => "",
    async commit(repo, branch, s) {
      if ((await this.head(repo, branch)) !== s.expectedHead)
        throw new HeadMoved();
      const id = crypto.randomUUID().replaceAll("-", ""),
        next = new Map(snapshot(s.expectedHead!));
      const changes: FileChange[] = [];
      for (const { path, base64 } of s.upserts) {
        changes.push({ path, before: next.get(path) ?? null, after: base64 });
        next.set(path, base64);
      }
      for (const path of s.deletions) {
        changes.push({ path, before: next.get(path) ?? null, after: null });
        next.delete(path);
      }
      parents.set(id, s.expectedHead!);
      snapshots.set(id, next);
      logs.set(branch, [
        {
          id,
          date: new Date().toISOString(),
          message: s.title + (s.body ? "\n\n" + s.body : ""),
          changes,
          author: "You",
        },
        ...(logs.get(branch) ?? initialLog),
      ]);
      return { id, url: "" };
    },
  };
}

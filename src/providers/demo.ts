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
  const snapshot = (ref: string) => snapshots.get(ref) ?? initial;
  const repo = { name: demo.repo, defaultBranch: "main", private: false };
  return {
    async listRepos() {
      return pageOf([repo]);
    },
    async repoInfo() {
      return repo;
    },
    async branches() {
      return pageOf(demo.branches);
    },
    async commits(_, branch) {
      return pageOf(logs.get(branch) ?? initialLog);
    },
    async head(_, branch) {
      return (logs.get(branch) ?? initialLog)[0].id;
    },
    async tree(_, ref, dir = "") {
      return Promise.all(
        [...snapshot(ref)]
          .filter(([p]) => p.startsWith(dir ? dir + "/" : ""))
          .map(async ([path, s]) => ({
            path,
            type: "blob",
            mode: "100644",
            sha: await blobSha(s),
          })),
      );
    },
    async treeIndex(repo, ref) {
      const index = new Map<string, string>();
      for (const n of await this.tree(repo, ref)) {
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

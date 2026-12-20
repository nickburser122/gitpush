export type FileChange = {
  path: string;
  before: string | null;
  after: string | null;
  last?: string;
  checked: boolean;
  local?: boolean;
};
export type Entry = {
  id: string;
  message: string;
  date: string;
  author: string;
  changes?: FileChange[];
};
export function encode(s: string) {
  return bytes(new TextEncoder().encode(s));
}
export function bytes(a: Uint8Array) {
  let s = "";
  for (let i = 0; i < a.length; i += 8192)
    s += String.fromCharCode(...a.subarray(i, i + 8192));
  return btoa(s);
}
export function text(s: string | null) {
  if (!s) return "";
  try {
    const raw = atob(s);
    if (raw.includes("\x00") || raw.length > 150000) return null;
    return new TextDecoder("utf-8", { fatal: true }).decode(
      Uint8Array.from(raw, (c) => c.charCodeAt(0)),
    );
  } catch {
    return null;
  }
}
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
    checked: true,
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

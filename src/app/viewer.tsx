"use client";
import { useMemo, useState } from "react";
import { diffLines } from "diff";
import Prism from "prismjs";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-jsx";
import "prismjs/components/prism-tsx";
import "prismjs/components/prism-json";
import { SiReact, SiTypescript, SiCss, SiMarkdown } from "react-icons/si";
import {
  ArrowUp,
  ArrowDown,
  Braces,
  File,
  Columns2,
  Rows2,
  Ellipsis,
  Copy,
  Trash2,
  Pencil,
  ChevronRight,
} from "lucide-react";
import { FileChange, text } from "./sample";
export function Icon({ path }: { path: string }) {
  const ext = path.split(".").pop();
  return ext === "tsx" || ext === "jsx" ? (
    <SiReact color="#65d7fa" />
  ) : ext === "ts" ? (
    <SiTypescript color="#539cf6" size={14} />
  ) : ext === "css" ? (
    <SiCss color="#ae8bfc" size={14} />
  ) : ext === "md" ? (
    <SiMarkdown color="#8bbef9" size={18} />
  ) : ext === "json" ? (
    <Braces color="#f3c765" />
  ) : (
    <File />
  );
}
type Row = { a?: number; b?: number; line: string; kind: string };
function compare(f: FileChange) {
  const before = text(f.before),
    after = text(f.after);
  if (before === null || after === null) return null;
  let a = 0,
    b = 0;
  const rows: Row[] = [];
  const pairs: [Row?, Row?][] = [];
  let pending: Row[] = [];
  const flush = () => {
    pending.forEach((r) => pairs.push([r, undefined]));
    pending = [];
  };
  const parts = diffLines(before, after, { timeout: 200 });
  if (!parts) return null;
  for (const p of parts) {
    for (const line of p.value.replace(/\n$/, "").split("\n")) {
      const r = {
        a: p.added ? undefined : ++a,
        b: p.removed ? undefined : ++b,
        line,
        kind: p.added ? "add" : p.removed ? "del" : "",
      };
      rows.push(r);
      if (p.removed) pending.push(r);
      else if (p.added) pairs.push([pending.shift(), r]);
      else {
        flush();
        pairs.push([r, r]);
      }
    }
  }
  flush();
  return { a, b, rows, pairs, plus: rows.length - a, minus: rows.length - b };
}
const counts = new WeakMap<FileChange, number[]>();
export function stats(files: FileChange[]) {
  return files.reduce(
    ([p, m], f) => {
      let result = counts.get(f);
      if (!result) {
        if (f.before === null || f.after === null) {
          const content = text(f.after ?? f.before);
          const n = content ? content.replace(/\n$/, "").split("\n").length : 0;
          result = f.before === null ? [n, 0] : [0, n];
        } else {
          const d = compare(f);
          result = [d?.plus || 0, d?.minus || 0];
        }
        counts.set(f, result);
      }
      return [p + result[0], m + result[1]];
    },
    [0, 0],
  );
}
export default function Viewer({
  file,
  split,
  toggle,
  edit,
  discard,
  notify,
}: {
  file: FileChange;
  split: boolean;
  toggle: (s: boolean) => void;
  edit?: () => void;
  discard?: () => void;
  notify: (s: string) => void;
}) {
  const [menu, setMenu] = useState(false);
  const data = useMemo(() => compare(file), [file]);
  const path = file.path.split("/");
  const name = path.pop()!;
  const contents = useMemo(() => {
    const ext = file.path.split(".").pop()!;
    const grammar = [
      "tsx",
      "jsx",
      "js",
      "ts",
      "json",
      "html",
      "css",
      "javascript",
      "typescript",
    ].includes(ext)
      ? Prism.languages[ext]
      : Prism.languages.plain;
    if (!data || data.rows.length > 2500) return null;
    function cell(r?: Row, right = false) {
      return (
        <div className={"line " + (r?.kind || "")}>
          <span className="numbers">
            {!split ? (
              <>
                <i>{r?.a}</i>
                <i>{r?.b}</i>
              </>
            ) : (
              <i>{right ? r?.b : r?.a}</i>
            )}
          </span>
          <b>{r?.kind === "add" ? "+" : r?.kind === "del" ? "-" : ""}</b>
          <code
            dangerouslySetInnerHTML={{
              __html: r ? Prism.highlight(r.line, grammar, ext) : "",
            }}
          />
        </div>
      );
    }
    return split
      ? data.pairs.map(([l, r], i) => (
          <div className="pair" key={i}>
            {cell(l)}
            {cell(r, true)}
          </div>
        ))
      : data.rows.map((r, i) => <div key={i}>{cell(r)}</div>);
  }, [data, split, file.path]);
  function jump(reverse: boolean) {
    const area = document.querySelector<HTMLElement>(".scroll");
    if (!area) return;
    const rows = Array.from(
      area.querySelectorAll<HTMLElement>(".codebody > div:not(.hunk)"),
    );
    const changed = rows.filter(
      (r, i) =>
        r.querySelector(".add,.del") &&
        !rows[i - 1]?.querySelector(".add,.del"),
    );
    const top = area.getBoundingClientRect().top + 32;
    if (reverse) changed.reverse();
    const target =
      changed.find(
        (el) => (el.getBoundingClientRect().top - top) * (reverse ? -1 : 1) > 2,
      ) || changed[0];
    if (target) {
      area.scrollBy({
        top: target.getBoundingClientRect().top - top,
        behavior: "smooth",
      });
      target.animate([{ opacity: 0.45 }, { opacity: 1 }], { duration: 550 });
    }
  }
  return (
    <section className="panel viewer">
      <div className="filebar">
        <Icon path={name} />
        <div className="crumb">
          {path.map((p, i) => (
            <span key={i}>
              {p}
              <ChevronRight size={13} />
            </span>
          ))}
          {name}
        </div>
        {data && (
          <div className="counts">
            <em>+{data.plus}</em>
            <strong>−{data.minus}</strong>
          </div>
        )}
        <div className="switch">
          <button
            title="Unified diff"
            className={!split ? "active" : ""}
            onClick={() => toggle(false)}
          >
            <Rows2 />
            <span>Unified</span>
          </button>
          <button
            title="Split diff"
            className={split ? "active" : ""}
            onClick={() => toggle(true)}
          >
            <Columns2 />
            <span>Split</span>
          </button>
        </div>
        <div className="relative">
          <button
            className="icon"
            aria-label="File actions"
            onClick={() => setMenu(!menu)}
          >
            <Ellipsis size={20} />
          </button>
          {menu && (
            <>
              <div className="shield" onClick={() => setMenu(false)} />
              <div className="menu">
                <button
                  onClick={async () => {
                    setMenu(false);
                    try {
                      await navigator.clipboard.writeText(file.path);
                      notify("Path copied");
                    } catch {
                      notify(file.path);
                    }
                  }}
                >
                  <Copy />
                  Copy path
                </button>
                {edit && (
                  <button
                    onClick={() => {
                      setMenu(false);
                      edit();
                    }}
                  >
                    <Pencil />
                    Edit file
                  </button>
                )}
                {discard && (
                  <button
                    onClick={() => {
                      setMenu(false);
                      discard();
                    }}
                  >
                    <Trash2 />
                    Discard change
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      {data && contents ? (
        <div className="scroll" key={file.path + split}>
          <div className="codebody">
            <div className="hunk">
              <div>
                <button title="Previous change" onClick={() => jump(true)}>
                  <ArrowUp />
                </button>
                <button title="Next change" onClick={() => jump(false)}>
                  <ArrowDown />
                </button>
              </div>
              @@ -{data.a ? 1 : 0},{data.a} +{data.b ? 1 : 0},{data.b} @@
            </div>
            {contents}
          </div>
        </div>
      ) : (
        <div className="empty">Binary or large file · Preview unavailable</div>
      )}
    </section>
  );
}

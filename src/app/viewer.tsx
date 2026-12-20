"use client";
import { useMemo, useState, useEffect } from "react";
import { compare, type Row } from "./compare";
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
import type { FileChange } from "./sample";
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
type Result = ReturnType<typeof compare>;
type Job = {
  file: FileChange;
  summary: boolean;
  resolve: (data: Result) => void;
};
let worker: Worker | null = null;
let disabled = false;
let running = false;
const jobs: Job[] = [];

function drain() {
  if (running || !jobs.length) return;
  running = true;
  const job = jobs.shift()!;
  const { before, after } = job.file;
  let timer: ReturnType<typeof setTimeout>;
  function finish(data: Result) {
    clearTimeout(timer);
    running = false;
    job.resolve(data);
    drain();
  }
  function fallback() {
    clearTimeout(timer);
    if (worker) {
      worker.onmessage = worker.onmessageerror = worker.onerror = null;
      worker.terminate();
      worker = null;
    }
    disabled = true;
    setTimeout(() => {
      let data: Result = null;
      try {
        data = compare(job.file, job.summary);
      } catch {}
      finish(data);
    }, 0);
  }
  if (disabled) return fallback();
  try {
    worker ??= new Worker(new URL("./diff.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (event) => finish(event.data);
    worker.onerror = worker.onmessageerror = fallback;
    timer = setTimeout(fallback, 4000);
    worker.postMessage({ before, after, summary: job.summary });
  } catch {
    fallback();
  }
}

function compute(file: FileChange, summary: boolean) {
  if ((file.before?.length || 0) > 200000 || (file.after?.length || 0) > 200000)
    return Promise.resolve(null);
  return new Promise<Result>((resolve) => {
    const job = { file, summary, resolve };
    if (summary) jobs.push(job);
    else jobs.unshift(job);
    drain();
  });
}

const counts = new WeakMap<FileChange, [number, number, number]>();
export function useStats(files: FileChange[]) {
  const [totals, setTotals] = useState<number[] | null>(null);
  useEffect(() => {
    let stopped = false;
    async function sum() {
      let plus = 0,
        minus = 0,
        omitted = 0;
      for (const f of files) {
        let result = counts.get(f);
        if (!result) {
          setTotals(null);
          const d = await compute(f, true);
          if (stopped) return;
          result = d ? [d.plus, d.minus, 0] : [0, 0, 1];
          counts.set(f, result);
        }
        plus += result[0];
        minus += result[1];
        omitted += result[2];
      }
      if (!stopped) setTotals([plus, minus, omitted]);
    }
    void sum();
    return () => {
      stopped = true;
    };
  }, [files]);
  return totals;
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
  const { before, after } = file;
  const [preview, setPreview] = useState<{
    before: string | null;
    after: string | null;
    data: Result;
  }>();
  useEffect(() => {
    let stopped = false;
    compute({ before, after, path: "", checked: false }, false).then((data) => {
      if (!stopped) setPreview({ before, after, data });
    });
    return () => {
      stopped = true;
    };
  }, [before, after]);
  const data =
    preview && preview.before === before && preview.after === after
      ? preview.data
      : undefined;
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
    if (!data || !data.rows.length) return null;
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
              __html: r
                ? Prism.highlight(
                    r.line,
                    r.line.length > 1000 ? Prism.languages.plain : grammar,
                    ext,
                  )
                : "",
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
        <div className="empty">
          {data === undefined
            ? "Comparing…"
            : data && !data.plus && !data.minus
              ? "Empty file"
              : "Binary, large or complex file · Preview unavailable"}
        </div>
      )}
    </section>
  );
}

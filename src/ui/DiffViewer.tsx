"use client";
import { useMemo, useState, useEffect } from "react";
import type { Row } from "../core/diff";
import { compute, type Result } from "../state/useStats";
import { Icon } from "./Icon";
import { highlight } from "./Highlight";
import {
  ArrowUp,
  ArrowDown,
  Columns2,
  Rows2,
  Ellipsis,
  Copy,
  Trash2,
  Pencil,
  ChevronRight,
} from "lucide-react";
import type { FileChange } from "../core/types";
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
    compute({ before, after, path: "" }, false).then((data) => {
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
          <code>{r ? highlight(file.path, r.line) : null}</code>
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

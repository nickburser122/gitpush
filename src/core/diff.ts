import { diffLines } from "diff";
import { text } from "./base64";
import type { FileChange } from "./types";

export type Row = { a?: number; b?: number; line: string; kind: string };
export function compare(
  f: Pick<FileChange, "before" | "after">,
  summary = false,
) {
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
  let plus = 0,
    minus = 0,
    length = 0;
  for (const part of parts) {
    length += part.count;
    if (part.added) plus += part.count;
    if (part.removed) minus += part.count;
  }
  if (summary || length > 2500) return { a, b, rows, pairs, plus, minus };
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
  return { a, b, rows, pairs, plus, minus };
}

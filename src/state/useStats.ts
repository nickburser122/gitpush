import { useEffect, useState } from "react";
import { compare } from "../core/diff";
import type { FileChange } from "../core/types";
export type Result = ReturnType<typeof compare>;
type Job = {
  file: FileChange;
  summary: boolean;
  resolve: (data: Result) => void;
};
let worker: Worker | null = null;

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

    setTimeout(() => {
      let data: Result = null;
      try {
        data = compare(job.file, job.summary);
      } catch {}
      finish(data);
    }, 0);
  }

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

export function compute(file: FileChange, summary: boolean) {
  if (
    file.pending ||
    (file.before?.length || 0) > 200000 ||
    (file.after?.length || 0) > 200000
  )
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

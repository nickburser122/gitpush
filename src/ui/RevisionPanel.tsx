import { useEffectEvent, useEffect, useState } from "react";
import { Expired } from "@/providers/http";
import type { Entry, FileChange } from "@/core/types";
import { revision, inverse, readDelta, type Revision } from "@/state/history";
import type { Input } from "@/state/staging";
import type { Context } from "./Repository";
import Viewer from "./DiffViewer";
export function RevisionPanel({
  provider,
  repo,
  tip,
  commit,
  base,
  notify,
  expire,
  run,
  stage,
  split,
  toggle,
}: Context & {
  tip: string;
  commit: Entry;
  base?: string;
  stage: (items: Input[], title?: string) => Promise<void>;
  split: boolean;
  toggle: (v: boolean) => void;
}) {
  const [rev, setRev] = useState<Revision>(),
    [i, setI] = useState(0),
    [file, setFile] = useState<FileChange | undefined>(
      commit.changes?.[0]?.pending ? undefined : commit.changes?.[0],
    ),
    [error, setError] = useState("");
  const onExpired = useEffectEvent(expire);
  useEffect(() => {
    let active = true;
    revision(provider, repo, commit.id, base)
      .then((r) => {
        if (active) {
          setRev(r);
          setFile(undefined);
        }
      })
      .catch((e) => {
        if (active) {
          if (e instanceof Expired) onExpired();
          else setError(e.message);
        }
      });
    return () => {
      active = false;
    };
  }, [provider, repo, commit.id, base]);
  const row = rev?.rows[i];
  useEffect(() => {
    if (!rev || !row) return;
    let active = true;
    readDelta(provider, repo, rev, row)
      .then((f) => {
        if (active) setFile(f);
      })
      .catch((e) => {
        if (active) {
          if (e instanceof Expired) onExpired();
          else setError(e.message);
        }
      });
    return () => {
      active = false;
    };
  }, [provider, repo, rev, row]);
  return (
    <>
      <div className="panel summary">
        <h3>{commit.message}</h3>
        <p>
          {commit.author} · {commit.id.slice(0, 8)}{" "}
          {rev?.merge && " · First parent only (merge)"}
        </p>
        {provider.commitUrl(repo, commit.id) && (
          <a
            target="_blank"
            rel="noreferrer"
            href={provider.commitUrl(repo, commit.id)}
          >
            View commit ↗
          </a>
        )}
        {rev?.partial && (
          <strong>First 300 paths only · Revert unavailable</strong>
        )}
        {rev && row && (
          <>
            <select
              aria-label="Changed files"
              value={i}
              onChange={(e) => {
                setFile(undefined);
                setError("");
                setI(+e.target.value);
              }}
            >
              {rev.rows.map((v, j) => (
                <option key={v.path} value={j}>
                  {!v.old ? "A" : !v.next ? "D" : "M"} · {v.path}
                </option>
              ))}
            </select>
            <div className="tools">
              <button
                disabled={!file}
                onClick={() =>
                  file &&
                  run("Restoring file", () =>
                    stage([
                      { path: file.path, after: file.after ?? file.before },
                    ]),
                  )
                }
              >
                Restore file
              </button>
              {!base && (
                <button
                  disabled={
                    rev.merge ||
                    rev.partial ||
                    rev.rows.length > 100 ||
                    rev.rows.some((v) => v.unsupported)
                  }
                  onClick={() =>
                    confirm(
                      "Stage the inverse as a new commit for review? History will not be erased.",
                    ) &&
                    run("Verifying inverse", async () =>
                      stage(
                        await inverse(provider, repo, tip, rev),
                        "Revert: " +
                          commit.message.split("\n")[0].slice(0, 140),
                      ),
                    )
                  }
                >
                  Revert this commit
                </button>
              )}
            </div>
          </>
        )}
        {error && <strong>{error}</strong>}
      </div>
      {file ? (
        <Viewer file={file} split={split} toggle={toggle} notify={notify} />
      ) : (
        <section className="panel empty">
          {error
            ? "Preview unavailable"
            : rev && !row
              ? "No file differences"
              : "Loading changes…"}
        </section>
      )}
    </>
  );
}

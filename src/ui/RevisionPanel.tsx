import { Choice } from "./Choice";
import { useEffectEvent, useEffect, useState } from "react";
import { Expired } from "@/providers/http";
import type { Entry, FileChange } from "@/core/types";
import {
  openRevision,
  preload,
  inverse,
  readDelta,
  type Revision,
} from "@/state/history";
import type { Input } from "@/state/staging";
import type { Context } from "./Repository";
import Viewer from "./DiffViewer";
export function RevisionPanel({
  provider,
  repo,
  tip,
  commit,
  older,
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
  older?: Entry;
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
  const parents = commit.parents?.join(" ");
  useEffect(
    () =>
      openRevision(
        provider,
        repo,
        commit.id,
        base,
        parents?.split(" ").filter(Boolean),
        (r) => {
          setRev(r);
          setFile(undefined);
        },
        (e) => {
          if (e instanceof Expired) onExpired();
          else setError(e instanceof Error ? e.message : String(e));
        },
      ),
    [provider, repo, commit.id, base, parents],
  );
  const next = base ? undefined : older?.parents?.[0];
  useEffect(() => {
    if (rev) void preload(provider, repo, next);
  }, [provider, repo, rev, next]);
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
            <Choice
              label="Changed files"
              value={String(i)}
              change={(key) => {
                setFile(undefined);
                setError("");
                setI(+key);
              }}
              options={rev.rows.map((v, j) => [String(j), `${!v.old ? "A" : !v.next ? "D" : "M"} · ${v.path}`])}
            />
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

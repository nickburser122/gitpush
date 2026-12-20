import { useMemo, useState } from "react";
import type { Account, FileChange } from "../../core/types";
import { scan, suspicious } from "../../core/secrets";
export function Review({
  acc,
  live,
  title,
  body,
  selected,
  groups,
  push,
}: {
  acc: Account;
  live: boolean;
  title: string;
  body: string;
  selected: FileChange[];
  groups: FileChange[][];
  push: () => void;
}) {
  const [approved, setApproved] = useState<string[]>([]);
  const warnings = useMemo(
    () => [
      ...(suspicious(title + "\n" + body) ? ["Commit message"] : []),
      ...selected
        .filter((f) => f.after && scan(f.after))
        .map((f) => "File: " + f.path),
    ],
    [selected, title, body],
  );
  return (
    <>
      <h3>{title}</h3>
      {body && (
        <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {body}
        </p>
      )}
      <p>
        {live ? "Push to" : "Simulate a push to"} {acc.repo} ·{" "}
        {acc.branches.length ? "current" : "initial"} branch {acc.branch}.{" "}
        {!live && "This demo only updates local history until reload."}
      </p>
      <p>
        {groups.length === 1
          ? "One atomic commit."
          : `${groups.length} sequential commits. Completed commits remain on the branch if a later batch fails.`}
      </p>
      <div className="review">
        {selected.map((f) => (
          <div key={f.path}>
            {f.after === null ? "Delete" : f.before === null ? "Add" : "Update"}{" "}
            · {f.path}
          </div>
        ))}
      </div>
      {!!warnings.length && (
        <>
          <strong>Possible credentials detected</strong>
          <p>
            Remove sensitive data or explicitly allow each item for this push
            only.
          </p>
          {warnings.map((w) => (
            <label key={w}>
              <input
                style={{ width: "auto", marginRight: 8 }}
                type="checkbox"
                checked={approved.includes(w)}
                onChange={(e) =>
                  setApproved(
                    e.target.checked
                      ? [...approved, w]
                      : approved.filter((v) => v !== w),
                  )
                }
              />
              Allow {w}
            </label>
          ))}
        </>
      )}
      <button
        disabled={warnings.some((w) => !approved.includes(w))}
        className="primary"
        onClick={push}
      >
        {live ? "Commit & push" : "Save demo commit"}
      </button>
    </>
  );
}

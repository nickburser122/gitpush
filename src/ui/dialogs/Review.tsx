import { useStats } from "@/state/useStats";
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
  reverting,
  target,
  push,
}: {
  acc: Account;
  live: boolean;
  title: string;
  body: string;
  selected: FileChange[];
  groups: FileChange[][];
  reverting?: boolean;
  target?: string;
  push: () => void;
}) {
  const totals = useStats(selected);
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
      {reverting && (
        <p>
          The provider will generate the message for this new revert commit.
          Earlier history is preserved. A dry run and a branch tip check precede
          the write.
        </p>
      )}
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
      {target && (
        <p>
          Create branch → commit → open request against {target}.{" "}
          {groups.length + 2} writes. Each completed step is permanent.
        </p>
      )}
      {totals && (
        <p>
          {selected.length} files · <em>+{totals[0]}</em>{" "}
          <strong>−{totals[1]}</strong>{" "}
          {totals[2] > 0 && ` · ${totals[2]} uncounted`}
        </p>
      )}
      <div className="review">
        {["Added", "Updated", "Deleted"].map((label, i) => {
          const rows = selected.filter(
            (f) => (f.after === null ? 2 : f.before === null ? 0 : 1) === i,
          );
          return rows.length ? (
            <div key={label}>
              <b>
                {label} · {rows.length}
              </b>
              {rows.map((f) => (
                <div key={f.path}>
                  {f.path}
                  {f.linked && " ↔ " + f.linked}
                </div>
              ))}
            </div>
          ) : null;
        })}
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
        {reverting
          ? "Confirm revert"
          : target
            ? "Create branch, commit & propose"
            : live
              ? "Commit & push"
              : "Save demo commit"}
      </button>
    </>
  );
}

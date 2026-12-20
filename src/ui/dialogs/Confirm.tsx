import type { ReactNode } from "react";
import type { Entry, FileChange } from "../../core/types";
export function Confirm({
  action,
  children,
  onConfirm,
}: {
  action: string;
  children: ReactNode;
  onConfirm: () => void;
}) {
  return (
    <>
      <p>{children}</p>
      <button className="primary" onClick={onConfirm}>
        {action}
      </button>
    </>
  );
}
export type Rebase = {
  files: FileChange[];
  entries: Entry[];
  changed: string[];
  more: boolean;
};
export function Conflict({
  previous,
  rebase,
  apply,
}: {
  previous?: string;
  rebase: Rebase;
  apply: (value: Rebase, discard?: boolean) => void;
}) {
  const blobs = new Map(rebase.files.map((f) => [f.path, f.sha]));
  return (
    <>
      <p>
        Origin moved from {previous?.slice(0, 7) ?? "empty"} to{" "}
        {rebase.entries[0]?.id.slice(0, 7)}. These staged paths changed
        remotely:
      </p>
      <div className="review">
        {rebase.changed.map((path) => (
          <div key={path}>
            {path} · {blobs.get(path)?.slice(0, 7) ?? "deleted"}
          </div>
        ))}
      </div>
      <p>
        Reapply keeps your versions against the new baseline. Review the diffs
        before pushing. Discard permanently removes only the changes listed
        here.
      </p>
      <button className="primary" onClick={() => apply(rebase)}>
        Reapply my changes
      </button>
      <button
        onClick={() => {
          if (window.confirm("Permanently discard the listed local changes?"))
            apply(rebase, true);
        }}
      >
        Discard conflicting changes
      </button>
    </>
  );
}

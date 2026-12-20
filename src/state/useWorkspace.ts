import { useReducer, useCallback } from "react";
import type { Account, Entry, FileChange } from "../core/types";
import { demo, initialLog, sample } from "../providers/demo";
type State = {
  files: FileChange[];
  entries: Entry[];
  acc: Account;
  excluded: Set<string>;
};
function reduce(state: State, action: Partial<State>): State {
  return { ...state, ...action };
}
export function useWorkspace() {
  const [state, dispatch] = useReducer(reduce, {
    files: sample,
    entries: initialLog,
    acc: demo,
    excluded: new Set<string>(),
  });
  const { excluded, files } = state;
  const checked = useCallback(
    (f: FileChange) => !excluded.has(f.path),
    [excluded],
  );
  function select(items: FileChange[], on: boolean) {
    const next = new Set(excluded);
    const paths = new Set(items.flatMap((f) => [f.path, f.linked]));
    for (const f of files.filter((f) => paths.has(f.path))) {
      if (on) next.delete(f.path);
      else next.add(f.path);
    }
    dispatch({ excluded: next });
  }
  return {
    ...state,
    select,
    checked,
    setAcc: (acc: Account) => dispatch({ acc }),
    setFiles: (files: FileChange[], skip = excluded) =>
      dispatch({
        files,
        excluded: new Set(
          files.filter((f) => skip.has(f.path)).map((f) => f.path),
        ),
      }),
    setEntries: (entries: Entry[]) => dispatch({ entries }),
    loaded: (f: FileChange, before: string) =>
      dispatch({
        files: files.map((v) =>
          v === f ? { ...f, before, pending: false } : v,
        ),
      }),
  };
}

import { History } from "lucide-react";

import type { Entry } from "@/core/types";
export function HistoryPanel({
  entries,
  entry,
  setEntry,
  setCurrent,
  setMobile,
  more,
  moreHistory,
}: {
  entries: Entry[];
  entry: number;
  setEntry: (v: number) => void;
  setCurrent: (v: number) => void;
  setMobile: (v: boolean) => void;
  more: boolean;
  moreHistory: () => void;
}) {
  return (
    <>
      <div className="listhead">
        <History />
        Recent commits
      </div>
      <div className="list">
        {entries.map((c, i) => (
          <button
            key={c.id}
            className={"entry " + (entry === i ? "focus" : "")}
            onClick={() => {
              setEntry(i);
              setCurrent(0);
              setMobile(true);
            }}
          >
            {c.message.split("\n")[0]}
            <small>
              {c.author} · {c.id.slice(0, 7)}
            </small>
          </button>
        ))}
        {more && (
          <button className="entry" onClick={moreHistory}>
            Load more
          </button>
        )}
        {!entries.length && <p>No commits yet</p>}
      </div>
    </>
  );
}

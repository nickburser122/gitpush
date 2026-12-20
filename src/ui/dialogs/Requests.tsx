import { useState } from "react";
import type { Context } from "../Repository";
import type { Proposal, Decision } from "@/providers/requests";
import type { Account } from "@/core/types";
import { suspicious } from "@/core/secrets";
export function Requests({
  provider,
  repo,
  run,
  acc,
  first,
  done,
}: Context & {
  acc: Account;
  first: { entries: Proposal[]; hasMore: boolean };
  done: (s: string) => void;
}) {
  const [rows, setRows] = useState(first),
    [page, setPage] = useState(1),
    [item, setItem] = useState<Proposal>(),
    [create, setCreate] = useState(false),
    [target, setTarget] = useState(""),
    [title, setTitle] = useState(""),
    [body, setBody] = useState("");
  function detail(id: number) {
    run("Checking request", async () =>
      setItem(await provider.proposal(repo, id)),
    );
  }
  function decide(p: Proposal, action: Decision) {
    if (!confirm(`${action} #${p.id} · ${p.source} → ${p.target}?`)) return;
    run("Checking request", async () => {
      await provider.decide(repo, p, action);
      done(
        action === "close"
          ? "Request closed"
          : "Request merged. Fetch origin to update your workspace.",
      );
    });
  }
  if (create)
    return (
      <>
        <p>From {acc.branch} · committed files only</p>
        <label>
          Target branch
          <input value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
        <input
          placeholder="Request title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <textarea
          placeholder="Description"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <button
          disabled={!title.trim() || !target || target === acc.branch}
          className="primary"
          onClick={() =>
            run("Opening request", async () => {
              if (suspicious(title + "\n" + body))
                throw Error("Remove possible credentials before continuing.");
              const p = await provider.propose(
                repo,
                acc.branch,
                target,
                title,
                body,
              );
              done("Opened request #" + p.id);
            })
          }
        >
          Open request
        </button>
      </>
    );
  if (item)
    return (
      <>
        <h3>
          #{item.id} · {item.title}
        </h3>
        <p>
          {item.source} ({item.sha?.slice(0, 8)}) → {item.target} (
          {item.base?.slice(0, 8)})
        </p>
        <p>{item.open ? item.status : "Closed"}</p>
        {item.url && /^https:\/\/(github|gitlab)\.com\//.test(item.url) && (
          <a href={item.url} target="_blank" rel="noreferrer">
            View checks and resolve conflicts ↗
          </a>
        )}
        <div className="tools">
          <button onClick={() => detail(item.id)}>Refresh</button>
          <button
            disabled={!item.open || !item.ready}
            onClick={() => decide(item, "merge")}
          >
            Merge
          </button>
          <button
            disabled={!item.open || !item.ready}
            onClick={() => decide(item, "squash")}
          >
            Squash
          </button>
          <button disabled={!item.open} onClick={() => decide(item, "close")}>
            Close request
          </button>
        </div>
        <button onClick={() => setItem(undefined)}>← All requests</button>
      </>
    );
  return (
    <>
      <button
        className="secondary"
        onClick={() =>
          run("Finding target", async () => {
            setTarget((await provider.repoInfo(repo)).defaultBranch);
            setCreate(true);
          })
        }
      >
        Open request from {acc.branch}
      </button>
      {!rows.entries.length && <p>No open requests</p>}
      {rows.entries.map((p) => (
        <button key={p.id} className="entry" onClick={() => detail(p.id)}>
          #{p.id} · {p.title}
          <small>
            {p.source} → {p.target}
          </small>
        </button>
      ))}
      {rows.hasMore && (
        <button
          onClick={() =>
            run("Loading requests", async () => {
              const next = await provider.proposals(repo, page + 1);
              setRows({ ...next, entries: [...rows.entries, ...next.entries] });
              setPage(page + 1);
            })
          }
        >
          Load more
        </button>
      )}
    </>
  );
}

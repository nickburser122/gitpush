import { useState } from "react";
import { getProvider, services, defaultService } from "../../providers";
import type { Account } from "../../core/types";
import type { GitProvider, Repo } from "../../providers/types";
type Kind = keyof typeof services;
export function Connect({
  count,
  run,
  connect,
  initial,
  dirty,
  resume,
}: {
  count: number;
  run: (label: string, fn: () => Promise<void>) => void;
  connect: (a: Account, p: GitProvider, carry: boolean) => Promise<void>;
  initial: Account;
  dirty: boolean;
  resume: boolean;
}) {
  const [kind, setKind] = useState<Kind>(
      initial.kind === "demo" ? defaultService : initial.kind,
    ),
    [repo, setRepo] = useState(initial.kind === "demo" ? "" : initial.repo),
    [token, setToken] = useState(""),
    [repos, setRepos] = useState<Repo[]>([]),
    [page, setPage] = useState(0),
    [more, setMore] = useState(false);
  const info = services[kind];
  function reset() {
    setPage(0);
    setMore(false);
    setRepos([]);
  }
  function list() {
    run("Loading repositories", async () => {
      const data = await getProvider(kind, token.trim()).listRepos(page + 1);
      setRepos([...repos, ...data.entries]);
      setPage(page + 1);
      setMore(data.hasMore);
    });
  }
  return (
    <form
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        const carry = new FormData(e.currentTarget).has("carry");
        if (
          dirty &&
          !(initial.kind === kind && initial.repo === repo.trim() && resume) &&
          !window.confirm(
            "Replace this workspace? Any work not carried over will be lost and cannot be recovered.",
          )
        )
          return;
        run("Connecting", async () => {
          const p = getProvider(kind, token.trim());
          const path = repo
            .trim()
            .replace(/^https:\/\/(github|gitlab)\.com\//, "")
            .replace(/\/$/, "")
            .replace(/\.git$/, "");
          const meta = await p.repoInfo(path);
          const b = await p.branches(meta.name, 1);
          await connect(
            {
              kind,
              repo: meta.name,
              branch: meta.defaultBranch,
              branches: b.entries,
              more: b.hasMore,
              page: 1,
            },
            p,
            carry,
          );
        });
      }}
    >
      <div className="providers">
        {(Object.keys(services) as Kind[]).map((k) => {
          const Icon = services[k].icon;
          return (
            <button
              key={k}
              type="button"
              className={kind === k ? "active" : ""}
              onClick={() => {
                if (kind !== k) {
                  setKind(k);
                  setToken("");
                  setRepo("");
                  reset();
                }
              }}
            >
              <Icon />
              {services[k].name}
            </button>
          );
        })}
      </div>
      <p>
        Tokens stay in memory. Local drafts are saved on this device. Your
        browser sends requests directly to {info.name}, never through Gitpush.
        Disconnect to clear this repository’s drafts.
      </p>
      {info.authorize && (
        <button
          type="button"
          className="secondary"
          onClick={() =>
            run("Waiting for GitLab", async () => {
              const auth = await info.authorize!();
              setToken(auth);
              reset();
              const data = await getProvider(kind, auth).listRepos(1);
              setRepos(data.entries);
              setPage(1);
              setMore(data.hasMore);
            })
          }
        >
          Continue with GitLab
        </button>
      )}
      {token.startsWith("Bearer ") ? (
        <button
          type="button"
          onClick={() => {
            setToken("");
            reset();
          }}
        >
          Authorized · Use a token instead
        </button>
      ) : (
        <label>
          Personal access token
          <input
            type="password"
            autoComplete="off"
            placeholder={info.placeholder}
            required
            value={token}
            onChange={(e) => {
              setToken(e.target.value);
              reset();
            }}
          />
        </label>
      )}
      <p>{info.scope}</p>
      <a href={info.url} rel="noreferrer" target="_blank">
        Create a token on {info.name} ↗
      </a>
      <label>
        Repository
        <input
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
          placeholder={info.path}
          required
        />
      </label>
      {page > 0 && (
        <div className="palette">
          {repos
            .filter((r) => r.name.toLowerCase().includes(repo.toLowerCase()))
            .map(({ name, defaultBranch, private: restricted }) => (
              <button key={name} type="button" onClick={() => setRepo(name)}>
                {name}{" "}
                <small>
                  {restricted ? "Private" : "Public"} · {defaultBranch}
                </small>
              </button>
            ))}
          {!repos.some((r) =>
            r.name.toLowerCase().includes(repo.toLowerCase()),
          ) && <p>No matches on loaded pages</p>}
        </div>
      )}
      {(!page || more) && (
        <button
          type="button"
          disabled={!token.trim()}
          className="secondary"
          onClick={list}
        >
          {page ? "Load more" : "List my repositories"}
        </button>
      )}
      {count > 0 && (
        <label>
          <input
            type="checkbox"
            style={{ width: "auto", marginRight: 8 }}
            defaultChecked
            name="carry"
          />
          Compare my {count} uploaded or edited files against the default branch
          (excluding sample changes and deletions)
        </label>
      )}
      <button className="primary">Sign in</button>
    </form>
  );
}

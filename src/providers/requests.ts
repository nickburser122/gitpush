import { paged, request } from "./http";
import type { Page } from "./types";
export type Proposal = {
  id: number;
  title: string;
  source: string;
  target: string;
  sha: string;
  base?: string;
  url: string;
  open: boolean;
  ready: boolean;
  status: string;
};
export type Decision = "merge" | "squash" | "close";
export interface Collaboration {
  createBranch(repo: string, name: string, sha: string): Promise<void>;
  parents(repo: string, id: string): Promise<string[]>;
  proposals(repo: string, page: number): Promise<Page<Proposal>>;
  proposal(repo: string, id: number): Promise<Proposal>;
  propose(
    repo: string,
    source: string,
    target: string,
    title: string,
    body: string,
  ): Promise<Proposal>;
  decide(repo: string, item: Proposal, action: Decision): Promise<void>;
}
export function checkDecision(
  old: Proposal,
  fresh: Proposal,
  action: Decision,
) {
  if (
    !fresh.open ||
    !fresh.sha ||
    fresh.sha !== old.sha ||
    fresh.target !== old.target ||
    fresh.source !== old.source ||
    fresh.base !== old.base
  )
    throw Error("Request changed. Refresh before continuing.");
  if (action !== "close" && !fresh.ready)
    throw Error(
      "Merge blocked: " + fresh.status + ". Check the provider for details.",
    );
}
type Pull = {
  number: number;
  title: string;
  head: { ref: string; sha: string };
  base: { ref: string; sha: string };
  html_url: string;
  state: string;
  mergeable: boolean | null;
  mergeable_state: string;
  draft: boolean;
};
type Merge = {
  iid: number;
  title: string;
  source_branch: string;
  target_branch: string;
  sha: string;
  web_url: string;
  state: string;
  detailed_merge_status: string;
  has_conflicts: boolean;
  head_pipeline?: { status: string };
  diff_refs?: { base_sha: string };
};
function normalize(p: Pull | Merge): Proposal {
  if ("number" in p)
    return {
      id: p.number,
      title: p.title,
      source: p.head.ref,
      target: p.base.ref,
      sha: p.head.sha,
      base: p.base.sha,
      url: p.html_url,
      open: p.state === "open",
      ready:
        p.mergeable === true &&
        !p.draft &&
        !["blocked", "dirty", "behind"].includes(p.mergeable_state),
      status: p.draft
        ? "Draft"
        : p.mergeable === false
          ? "Conflicts"
          : p.mergeable_state || "Checking",
    };
  return {
    id: p.iid,
    title: p.title,
    source: p.source_branch,
    target: p.target_branch,
    sha: p.sha,
    base: p.diff_refs?.base_sha,
    url: p.web_url,
    open: p.state === "opened",
    ready: !p.has_conflicts && p.detailed_merge_status === "mergeable",
    status: p.has_conflicts
      ? "Conflicts"
      : [p.detailed_merge_status, p.head_pipeline?.status]
          .filter(Boolean)
          .join(" · ") || "Checking",
  };
}
export function collaboration(
  token: string,
  root: (repo: string) => string,
  hub: boolean,
): Collaboration {
  const url = (repo: string) =>
    root(repo) + (hub ? "/pulls" : "/merge_requests");
  const get = <T>(path: string) => request<T>("GET", path, { token });
  return {
    async parents(repo, id) {
      return hub
        ? (
            await get<{ parents: { sha: string }[] }>(
              root(repo) + "/commits/" + encodeURIComponent(id),
            )
          ).parents.map((p) => p.sha)
        : (
            await get<{ parent_ids: string[] }>(
              root(repo) + "/repository/commits/" + encodeURIComponent(id),
            )
          ).parent_ids;
    },
    async createBranch(repo, name, sha) {
      const result = await request<{
        object?: { sha: string };
        commit?: { id: string };
      }>("POST", root(repo) + (hub ? "/git/refs" : "/repository/branches"), {
        token,
        body: hub
          ? { ref: "refs/heads/" + name, sha }
          : { branch: name, ref: sha },
      });
      if ((result.object?.sha ?? result.commit?.id) !== sha)
        throw Error(
          "Cannot verify branch creation. Refresh branches before retrying.",
        );
    },
    async proposals(repo, page) {
      const result = await paged<Pull | Merge>(
        url(repo) +
          `?state=${hub ? "open" : "opened"}&per_page=30&page=${page}`,
        token,
        30,
      );
      return { ...result, entries: result.entries.map(normalize) };
    },
    async proposal(repo, id) {
      const item = normalize(await get<Pull | Merge>(url(repo) + "/" + id));
      if (hub && item.sha) {
        try {
          const checks = await get<{ state: string; total_count: number }>(
            root(repo) + "/commits/" + encodeURIComponent(item.sha) + "/status",
          );
          item.status +=
            " · " + (checks.total_count ? checks.state : "No commit statuses");
        } catch {
          item.status += " · Checks unavailable";
        }
      }
      return item;
    },
    async propose(repo, source, target, title, body) {
      return normalize(
        await request<Pull | Merge>("POST", url(repo), {
          token,
          body: hub
            ? { title, body, head: source, base: target }
            : {
                title,
                description: body,
                source_branch: source,
                target_branch: target,
              },
        }),
      );
    },
    async decide(repo, item, action) {
      const fresh = await this.proposal(repo, item.id);
      checkDecision(item, fresh, action);
      const path = url(repo) + "/" + item.id;
      if (action === "close") {
        await request(hub ? "PATCH" : "PUT", path, {
          token,
          body: hub ? { state: "closed" } : { state_event: "close" },
        });
        return;
      }
      const result = await request<{ merged?: boolean; state?: string }>(
        "PUT",
        path + "/merge",
        {
          token,
          body: hub
            ? { sha: item.sha, merge_method: action }
            : { sha: item.sha, squash: action === "squash" },
        },
      );
      if (hub ? !result.merged : result.state !== "merged")
        throw Error(
          "Merge not confirmed. Refresh the request before continuing.",
        );
    },
  };
}

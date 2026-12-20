import { authorize, client } from "./oauth";
import { SiGithub, SiGitlab } from "react-icons/si";
import { github } from "./github";
import { gitlab } from "./gitlab";
import { demoProvider } from "./demo";
import type { Account } from "../core/types";
export const services = {
  github: {
    name: "GitHub",
    authorize: undefined,
    icon: SiGithub,
    path: "owner/repository",
    placeholder: "github_pat_…",
    scope:
      "Contents: Read and write. Pull requests: Read and write only for PRs. Classic tokens with repo also work.",
    url: "https://github.com/settings/personal-access-tokens/new?name=Gitpush&contents=write",
  },
  gitlab: {
    name: "GitLab",
    authorize: client ? authorize : undefined,
    icon: SiGitlab,
    path: "group/project",
    placeholder: "glpat-…",
    scope: "Choose the api scope on GitLab.com.",
    url: "https://gitlab.com/-/user_settings/personal_access_tokens?name=Gitpush&scopes=api",
  },
};
export const defaultService = "github" as const;
export const service = (kind: Account["kind"]) =>
  services[kind === "demo" ? "github" : kind];
export function getProvider(kind: Account["kind"], token: string) {
  return kind === "demo"
    ? demoProvider()
    : kind === "github"
      ? github(token)
      : gitlab(token);
}

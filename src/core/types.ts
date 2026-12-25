export type FileChange = {
  linked?: string;
  path: string;
  before: string | null;
  after: string | null;
  local?: boolean;
  sha?: string;
  pending?: boolean;
  ref?: string;
};
export type Entry = {
  id: string;
  message: string;
  date: string;
  author: string;
  parents?: string[];
  changes?: FileChange[];
};
export type ChangeSet = {
  expectedHead: string | null;
  title: string;
  body: string;
  upserts: { path: string; base64: string }[];
  deletions: string[];
  bases: Map<string, string>;
};
export type Account = {
  kind: "github" | "gitlab" | "demo";
  repo: string;
  branch: string;
  branches: string[];
  more?: boolean;
  page?: number;
};

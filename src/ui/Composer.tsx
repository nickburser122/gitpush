import { GitBranch, GitCommitHorizontal, ArrowUp } from "lucide-react";

import type { Account } from "@/core/types";
export function Composer({
  acc,
  title,
  body,
  setTitle,
  setBody,
  propose,
  confirm,
}: {
  acc: Account;
  title: string;
  body: string;
  setTitle: (v: string) => void;
  setBody: (v: string) => void;
  propose: () => void;
  confirm: () => void;
}) {
  return (
    <div className="composer">
      <div>
        <GitCommitHorizontal size={19} />
        Commit
        <span className="grow" />
        <span className="target">
          <GitBranch size={13} />
          {acc.branch}
        </span>
      </div>
      <input
        value={title}
        maxLength={150}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Summary (required)"
      />
      <textarea
        maxLength={10000}
        placeholder="Description (optional)"
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <button className="propose" onClick={propose}>
        Propose changes
      </button>
      <button className="primary" onClick={confirm}>
        <ArrowUp size={17} />
        Commit & push<kbd>⌘ ↵</kbd>
      </button>
    </div>
  );
}

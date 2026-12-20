import { GitBranch, ChevronDown, Check } from "lucide-react";

import type { FileChange, Account } from "@/core/types";
export function BranchMenu({
  menu,
  drop,
  acc,
  branchFilter,
  setBranchFilter,
  setMenu,
  expired,
  open,
  dirty,
  live,
  files,
  notify,
  run,
  changeAccount,
  moreBranches,
}: {
  menu: string;
  drop: (v: string) => void;
  acc: Account;
  branchFilter: string;
  setBranchFilter: (v: string) => void;
  setMenu: (v: string) => void;
  expired: boolean;
  open: (v: string) => void;
  dirty: boolean;
  live: boolean;
  files: FileChange[];
  notify: (v: string) => void;
  run: (label: string, fn: () => Promise<void>) => void;
  changeAccount: (a: Account) => Promise<void>;
  moreBranches: () => void;
}) {
  return (
    <div className="relative branch">
      <button className="selector" onClick={() => drop("branch")}>
        <GitBranch />
        <span>{acc.branch}</span>
        <ChevronDown size={14} />
      </button>
      {menu === "branch" && (
        <div className="menu left">
          <button onClick={() => open(expired ? "Sign in" : "New branch")}>
            <GitBranch /> New branch from current head
          </button>
          <button
            onClick={() => open(expired ? "Sign in" : "Compare branches")}
          >
            Compare branches
          </button>
          <small>SWITCH BRANCH</small>
          <input
            placeholder="Filter branches"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
          />
          {acc.branches
            .filter((b) => b.toLowerCase().includes(branchFilter.toLowerCase()))
            .map((b) => (
              <button
                key={b}
                onClick={() => {
                  setMenu("");
                  if (b !== acc.branch) {
                    if (expired) return open("Sign in");
                    if (dirty || (live && files.length))
                      return notify(
                        "Commit or discard changes before switching branches",
                      );
                    run("Switching branch", () =>
                      changeAccount({ ...acc, branch: b }),
                    );
                  }
                }}
              >
                <GitBranch />
                {b}
                {acc.branch === b && <Check />}
              </button>
            ))}
          {!acc.more &&
            !acc.branches.some((b) =>
              b.toLowerCase().includes(branchFilter.toLowerCase()),
            ) && <p>No matching branches</p>}
          {acc.more && (
            <button onClick={moreBranches}>
              {branchFilter ? "Search more branches" : "Load more"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

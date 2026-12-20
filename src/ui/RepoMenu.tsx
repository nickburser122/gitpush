import { ChevronDown, Check, RefreshCw, Link2 } from "lucide-react";

import type { Account } from "@/core/types";
export function RepoMenu({
  menu,
  drop,
  acc,
  repoLabel,
  Provider,
  open,
  live,
}: {
  menu: string;
  drop: (v: string) => void;
  acc: Account;
  repoLabel: string;
  Provider: React.ElementType;
  open: (v: string) => void;
  live: boolean;
}) {
  return (
    <div className="relative repo">
      <button className="selector" onClick={() => drop("repo")}>
        <Provider size={19} />
        <span>{repoLabel}</span>
        <ChevronDown size={14} />
      </button>
      {menu === "repo" && (
        <div className="menu left">
          <small>REPOSITORY</small>
          <div className="info">
            <Provider />
            {acc.repo}
            <Check />
          </div>
          <button onClick={() => open("Sign in")}>
            <Link2 />
            Sign in
          </button>
          <button onClick={() => open(live ? "Disconnect" : "Reset demo")}>
            <RefreshCw />
            {live ? "Disconnect" : "Reset demo"}
          </button>
        </div>
      )}
    </div>
  );
}

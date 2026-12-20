import { Command, Settings, CloudDownload } from "lucide-react";
import { Mark } from "./Mark";
import { RepoMenu } from "./RepoMenu";
import { BranchMenu } from "./BranchMenu";
import type { FileChange, Account } from "@/core/types";
export function Header({
  modal,
  busy,
  menu,
  drop,
  acc,
  repoLabel,
  Provider,
  open,
  live,
  branchFilter,
  setBranchFilter,
  setMenu,
  expired,
  dirty,
  files,
  notify,
  run,
  changeAccount,
  moreBranches,
  refresh,
  palette,
}: {
  modal: string;
  busy: string;
  menu: string;
  drop: (v: string) => void;
  acc: Account;
  repoLabel: string;
  Provider: React.ElementType;
  open: (v: string) => void;
  live: boolean;
  branchFilter: string;
  setBranchFilter: (v: string) => void;
  setMenu: (v: string) => void;
  expired: boolean;
  dirty: boolean;
  files: FileChange[];
  notify: (v: string) => void;
  run: (label: string, fn: () => Promise<void>) => void;
  changeAccount: (a: Account) => Promise<void>;
  moreBranches: () => void;
  refresh: () => void;
  palette: () => void;
}) {
  return (
    <header inert={!!modal || !!busy}>
      <div className="wide top">
        <div className="brand">
          <Mark />
          Gitpush
        </div>
        <div className="divider" />
        <RepoMenu
          menu={menu}
          drop={drop}
          acc={acc}
          repoLabel={repoLabel}
          Provider={Provider}
          open={open}
          live={live}
        />
        <span className="slash">/</span>
        <BranchMenu
          menu={menu}
          drop={drop}
          acc={acc}
          branchFilter={branchFilter}
          setBranchFilter={setBranchFilter}
          setMenu={setMenu}
          expired={expired}
          open={open}
          dirty={dirty}
          live={live}
          files={files}
          notify={notify}
          run={run}
          changeAccount={changeAccount}
          moreBranches={moreBranches}
        />
        <div className="grow" />
        <button className="fetch" title="Fetch origin" onClick={refresh}>
          <CloudDownload size={18} />
          <span>Fetch origin</span>
        </button>
        <div className="divider right" />
        <button
          className="command"
          onClick={palette}
          title="Command palette (Ctrl/⌘ K)"
        >
          <Command size={14} /> K
        </button>
        <button
          className="icon"
          aria-label="Settings"
          onClick={() => open("Settings")}
        >
          <Settings size={19} />
        </button>
        <button
          aria-label="Workspace account"
          className="avatar"
          title={live ? acc.repo : "Demo workspace"}
          onClick={() => drop("repo")}
        />
      </div>
    </header>
  );
}

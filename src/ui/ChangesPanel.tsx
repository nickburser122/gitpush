import { Minus, CloudUpload, Search, Check, X, Upload } from "lucide-react";
import { Icon } from "./Icon";
import type { FileChange } from "@/core/types";
function Checkbox({
  on,
  partial,
  click,
  label,
}: {
  on: boolean;
  partial?: boolean;
  click: () => void;
  label: string;
}) {
  return (
    <button
      role="checkbox"
      aria-label={label}
      aria-checked={partial ? "mixed" : on}
      className={"box " + (on || partial ? "checked" : "")}
      onClick={click}
    >
      {partial ? <Minus /> : on ? <Check /> : null}
    </button>
  );
}
export function ChangesPanel({
  files,
  selected,
  checked,
  select,
  visible,
  search,
  setSearch,
  filter,
  setFilter,
  current,
  setCurrent,
  setMobile,
  bulk,
  trigger,
}: {
  files: FileChange[];
  selected: FileChange[];
  checked: (f: FileChange) => boolean;
  select: (f: FileChange[], on: boolean) => void;
  visible: number[];
  search: boolean;
  setSearch: (v: boolean) => void;
  filter: string;
  setFilter: (v: string) => void;
  current: number;
  setCurrent: (v: number) => void;
  setMobile: (v: boolean) => void;
  bulk: () => void;
  trigger: (v: string) => void;
}) {
  return (
    <>
      {" "}
      <div className="listhead">
        {search ? (
          <>
            <Checkbox
              label="Toggle matching files"
              on={visible.length > 0 && visible.every((i) => checked(files[i]))}
              partial={
                visible.some((i) => checked(files[i])) &&
                visible.some((i) => !checked(files[i]))
              }
              click={bulk}
            />
            <input
              autoFocus
              placeholder="Filter files"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <button
              className="icon"
              onClick={() => {
                setSearch(false);
                setFilter("");
              }}
            >
              <X />
            </button>
          </>
        ) : (
          <>
            <Checkbox
              label="Select all files"
              on={!!files.length && selected.length === files.length}
              partial={selected.length > 0 && selected.length < files.length}
              click={bulk}
            />
            {selected.length} {selected.length === 1 ? "file" : "files"}{" "}
            selected
            <div className="grow" />
            <button
              className="icon"
              aria-label="Filter files"
              onClick={() => setSearch(true)}
            >
              <Search size={17} />
            </button>
          </>
        )}
      </div>
      <div className="list">
        {files.map((f, i) => {
          if (!f.path.toLowerCase().includes(filter.toLowerCase())) return null;
          const name = f.path.split("/").pop()!,
            status = f.before === null ? "A" : f.after === null ? "D" : "M";
          return (
            <div
              key={f.path}
              className={"row " + (i === current ? "focus" : "")}
            >
              <Checkbox
                label={"Select " + f.path}
                on={checked(f)}
                click={() => select([f], !checked(f))}
              />
              <button
                title={f.path}
                onClick={() => {
                  setCurrent(i);
                  setMobile(true);
                }}
              >
                <Icon path={f.path} />
                <span>
                  {name}
                  <small>{f.path.slice(0, -name.length - 1)}</small>
                </span>
                <b className={status}>{status}</b>
              </button>
            </div>
          );
        })}
        {!files.some((f) =>
          f.path.toLowerCase().includes(filter.toLowerCase()),
        ) && <p>{files.length ? "No matching files" : "No changed files"}</p>}
      </div>
      <button className="dropzone" onClick={() => trigger("Upload files")}>
        <CloudUpload size={22} />
        <div>
          Drop files or folders
          <br />
          <span>or browse files</span>
        </div>
      </button>
    </>
  );
}

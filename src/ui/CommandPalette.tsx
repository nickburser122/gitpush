import { ArrowUp } from "lucide-react";

export function CommandPalette({
  query,
  setQuery,
  cursor,
  setCursor,
  matches,
  execute,
}: {
  query: string;
  setQuery: (v: string) => void;
  cursor: number;
  setCursor: (v: number) => void;
  matches: [string, string, () => void][];
  execute: (v: number) => void;
}) {
  return (
    <>
      <input
        autoFocus
        placeholder="Find commands or jump to a file…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setCursor(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") execute(cursor);
          if (matches.length && ["ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            setCursor(
              (cursor + (e.key === "ArrowUp" ? -1 : 1) + matches.length) %
                matches.length,
            );
          }
        }}
      />
      <div className="palette">
        {matches.map(([label, key], i) => (
          <button
            className={i === cursor ? "highlight" : ""}
            key={i}
            onClick={() => execute(i)}
          >
            {label}
            <kbd>{key}</kbd>
          </button>
        ))}
        {!matches.length && <p>No matching commands or files</p>}
      </div>
    </>
  );
}

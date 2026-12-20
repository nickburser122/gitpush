import { Command } from "lucide-react";

export function Shortcuts({
  commands,
}: {
  commands: [string, string, () => void][];
}) {
  return (
    <>
      <div className="palette help">
        {[
          ["Command palette", "Ctrl/⌘ K"],
          ["Navigate list", "J / K or ↓ / ↑"],
          ["Close dialog or filter", "Esc"],
          ...commands,
        ].map(([label, key]) => (
          <div key={String(label)}>
            {String(label)}
            <kbd>{String(key)}</kbd>
          </div>
        ))}
      </div>
    </>
  );
}

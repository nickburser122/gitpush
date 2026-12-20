import { Choice } from "../Choice";
import { useSyncExternalStore } from "react";
function subscribe(fn: () => void) {
  window.addEventListener("gitpush-appearance", fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener("gitpush-appearance", fn);
    window.removeEventListener("storage", fn);
  };
}
import { Keyboard, Link2, PanelLeft } from "lucide-react";

export function SettingsDialog({
  font,
  setFont,
  wrap,
  setWrap,
  open,
}: {
  font: number;
  setFont: (v: number) => void;
  wrap: boolean;
  setWrap: (v: boolean) => void;
  open: (v: string) => void;
}) {
  const mode = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.preference ?? "system",
    () => "system",
  );
  return (
    <>
      <label>
        Appearance
        <Choice
          label="Appearance"
          value={mode}
          options={[["system", "System default"], ["dark", "Dark"], ["light", "Light"]]}
          change={(detail) => window.dispatchEvent(new CustomEvent("gitpush-appearance", { detail }))}
        />
      </label>
      <label>
        Code size · {font}px
        <input
          type="range"
          min="11"
          max="18"
          value={font}
          onChange={(e) => setFont(+e.target.value)}
        />
      </label>
      <button onClick={() => setWrap(!wrap)}>
        <PanelLeft />
        Wrap long lines: {wrap ? "On" : "Off"}
      </button>
      <button onClick={() => open("Sign in")}>
        <Link2 />
        Sign in
      </button>
      <button onClick={() => open("Keyboard shortcuts")}>
        <Keyboard />
        Keyboard shortcuts
      </button>
    </>
  );
}

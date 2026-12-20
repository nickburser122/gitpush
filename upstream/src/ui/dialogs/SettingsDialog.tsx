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
  return (
    <>
      <label>
        Appearance
        <select
          defaultValue={document.documentElement.dataset.preference ?? "system"}
          onChange={(event) => window.dispatchEvent(new CustomEvent("gitpush-appearance", { detail: event.target.value }))}
        >
          <option value="system">System default</option>
          <option value="dark">Dark</option>
          <option value="light">Light</option>
        </select>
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

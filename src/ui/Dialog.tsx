import { useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
export function Dialog({
  title,
  close,
  busy,
  children,
}: {
  title: string;
  close: () => void;
  busy: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const panel = ref.current!;
    const selector =
      "input:not(:disabled),textarea:not(:disabled),button:not(:disabled),select,a[href],[contenteditable=true]";
    (
      panel.querySelector<HTMLElement>(
        "input:not(:disabled),textarea:not(:disabled),button.primary",
      ) ?? panel.querySelector<HTMLElement>(selector)
    )?.focus();
    function trap(e: KeyboardEvent) {
      if (e.key !== "Tab") return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(selector));
      const first = items[0],
        last = items.at(-1);
      if (
        !panel.contains(document.activeElement) ||
        document.activeElement === (e.shiftKey ? first : last)
      ) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    }
    document.addEventListener("keydown", trap);
    return () => document.removeEventListener("keydown", trap);
  }, [title, busy]);
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <section
        inert={busy}
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="dialog panel"
      >
        <div className="heading">
          {title}
          <button aria-label="Close dialog" className="icon" onClick={close}>
            <X size={19} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

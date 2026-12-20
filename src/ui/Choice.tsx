import { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import "./choice.css";

export function Choice({ label, value, options, change, editable = false }: {
  label: string;
  value: string;
  options: [string, string][];
  change: (value: string) => void;
  editable?: boolean;
}) {
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [active, setActive] = useState(0);
  const rows = options.filter(([, text]) => text.toLowerCase().includes(filter.toLowerCase()));
  const chosen = options.findIndex(([key]) => key === value);
  const visible = open && rows.length > 0;
  function show() {
    setFilter("");
    setActive(Math.max(0, chosen));
    setOpen(true);
  }
  function pick(key: string) {
    if (key !== value) change(key);
    setOpen(false);
  }
  useLayoutEffect(() => {
    if (!visible) return;
    const list = menu.current!;
    function place() {
      const r = box.current!.getBoundingClientRect();
      const below = innerHeight - r.bottom;
      const above = below < Math.min(244, list.scrollHeight + 12) && r.top > below;
      Object.assign(list.style, {
        left: `${r.left}px`, width: `${r.width}px`,
        maxHeight: `${Math.min(240, (above ? r.top : below) - 12)}px`,
        top: above ? "auto" : `${r.bottom + 5}px`,
        bottom: above ? `${innerHeight - r.top + 5}px` : "auto",
      });
    }
    function outside(e: PointerEvent) {
      if (!list.contains(e.target as Node) && !box.current?.contains(e.target as Node)) setOpen(false);
    }
    place();
    window.addEventListener("resize", place);
    document.addEventListener("scroll", place, true);
    document.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", place, true);
      document.removeEventListener("pointerdown", outside);
    };
  }, [visible, rows.length]);
  useLayoutEffect(() => {
    if (visible) menu.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [visible, active]);
  const props = {
    role: "combobox",
    "aria-label": label,
    "aria-expanded": visible,
    "aria-controls": visible ? id : undefined,
    "aria-activedescendant": visible ? `${id}-${active}` : undefined,
    onBlur: () => setOpen(false),
  };
  return <span ref={box} className="gp-choice" onKeyDown={(e) => {
    if (e.key === "Escape" && open) {
      e.stopPropagation();
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      if (!visible) show();
      else setActive((active + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length);
    } else if (visible && (e.key === "Enter" || (!editable && e.key === " "))) {
      e.preventDefault();
      e.stopPropagation();
      pick(rows[active][0]);
    } else if (!editable && visible && ["Home", "End"].includes(e.key)) {
      e.preventDefault();
      setActive(e.key === "Home" ? 0 : rows.length - 1);
    }
  }}>
    {editable ? <input {...props} autoComplete="off" aria-autocomplete="list" value={value}
      onClick={() => visible ? setOpen(false) : show()}
      onChange={(e) => {
        change(e.target.value);
        setFilter(e.target.value);
        setActive(0);
        setOpen(true);
      }} /> : <button {...props} type="button" onClick={() => open ? setOpen(false) : show()}>
        <span>{options[chosen]?.[1]}</span>
      </button>}
    <ChevronDown size={16} />
    {visible && createPortal(<div role="listbox" aria-label={label} className="gp-options" ref={menu} id={id}
      onMouseDown={e => e.preventDefault()} onClick={e => { e.preventDefault(); e.stopPropagation(); }}>
      {rows.map(([key, text], i) => <div key={key} id={`${id}-${i}`} role="option" aria-selected={key === value}
        className={active === i ? "highlighted" : ""} onMouseMove={() => setActive(i)} onClick={() => pick(key)}>
        <span>{text}</span>{key === value && <Check size={16} />}
      </div>)}
    </div>, document.body)}
  </span>;
}

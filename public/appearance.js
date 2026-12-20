(() => {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const root = document.documentElement;
  const key = "gitpush.theme";
  let mode = "system";
  function apply(value) {
    mode = ["light", "dark"].includes(value) ? value : "system";
    root.dataset.preference = mode;
    root.dataset.theme =
      mode === "system" ? (media.matches ? "dark" : "light") : mode;
    let icon = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
    if (!icon) {
      icon = document.createElement("link");
      icon.rel = "icon";
      icon.type = "image/svg+xml";
      icon.setAttribute("sizes", "any");
      document.head.append(icon);
    }
    icon.href = `/mark-${root.dataset.theme}.svg`;
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.append(meta);
    }
    meta.content = root.dataset.theme === "light" ? "#f6f8fa" : "#0a0d11";
  }
  try {
    mode = localStorage.getItem(key) || mode;
  } catch {
    mode = "system";
  }
  apply(mode);
  media.addEventListener("change", () => apply(mode));
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
  window.addEventListener("gitpush-appearance", (event) => {
    apply(event.detail);
    try {
      localStorage.setItem(key, mode);
    } catch {
      return;
    }
  });
})();

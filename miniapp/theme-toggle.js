// Apply the stored theme before first paint. The view still works without storage.
(() => {
  const root = document.documentElement;
  const key = "kleos_theme";
  function apply(dark) {
    root.dataset.theme = dark ? "dark" : "light";
    const color = dark ? "#070c17" : "#edf0fa";
    document.querySelector('meta[name="theme-color"]').content = color;
    document.querySelector('meta[name="color-scheme"]').content = root.dataset.theme;
    const button = document.getElementById("theme-toggle");
    if (!button) return;
    button.setAttribute("aria-pressed", String(dark));
    button.title = dark ? "Включить светлую тему" : "Включить тёмную тему";
    button.setAttribute("aria-label", button.title);
    for (const method of ["setHeaderColor", "setBackgroundColor", "setBottomBarColor"]) {
      try { window.Telegram?.WebApp?.[method]?.(color); } catch (_) {}
    }
  }
  let dark = false;
  try { dark = localStorage.getItem(key) === "dark"; } catch (_) {}
  apply(dark);
  document.addEventListener("DOMContentLoaded", () => {
    apply(dark);
    document.getElementById("theme-toggle").addEventListener("click", () => {
      apply(root.dataset.theme !== "dark");
      try { localStorage.setItem(key, root.dataset.theme); } catch (_) {}
    });
    window.addEventListener("storage", event => {
      if (event.key === key || event.key === null) apply(event.newValue === "dark");
    });
  });
})();

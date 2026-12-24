(function () {
  "use strict";

  const root = document.documentElement;
  const key = "site_theme";
  const configured = document.currentScript.dataset.defaultTheme;
  const defaultTheme = ["light", "dark"].includes(configured) ? configured : "system";
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  let preference = null;
  let button;
  const labels = {
    en: ["Dark mode", "Switch to dark mode", "Switch to light mode"],
    jp: ["夜間モード", "夜間モードに切り替え", "ライトモードに切り替え"],
    zh: ["夜间模式", "切换到夜间模式", "切换到日间模式"]
  };

  function readPreference() {
    try {
      const saved = localStorage.getItem(key);
      return ["light", "dark"].includes(saved) ? saved : null;
    } catch (error) {
      return null;
    }
  }

  function updateButton() {
    if (!button) return;
    const activeLanguage = document.querySelector(".lang-link.active");
    const language = activeLanguage ? activeLanguage.dataset.lang : "en";
    const text = labels[language] || labels.en;
    const dark = root.dataset.theme === "dark";
    button.setAttribute("aria-label", text[0]);
    button.setAttribute("aria-pressed", String(dark));
    button.title = text[dark ? 2 : 1];
  }

  function applyTheme() {
    root.dataset.theme = preference || (defaultTheme === "system"
      ? (system.matches ? "dark" : "light") : defaultTheme);
    updateButton();
  }

  preference = readPreference();
  applyTheme();
  system.addEventListener("change", applyTheme);
  window.addEventListener("storage", event => {
    if (event.key !== key && event.key !== null) return;
    preference = readPreference();
    applyTheme();
  });

  document.addEventListener("DOMContentLoaded", () => {
    button = document.getElementById("theme-toggle");
    if (!button) return;
    button.hidden = false;
    updateButton();
    button.addEventListener("click", () => {
      preference = root.dataset.theme === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(key, preference);
      } catch (error) {
        // Switching still works when browser storage is unavailable.
      }
      applyTheme();
    });
    document.querySelectorAll(".lang-link").forEach(link => {
      new MutationObserver(updateButton).observe(link, {
        attributes: true, attributeFilter: ["class"]
      });
    });
  });
})();

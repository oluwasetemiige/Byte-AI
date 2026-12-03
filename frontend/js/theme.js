const KEY = "byte-theme";
export function applyTheme(theme = localStorage.getItem(KEY) || "dark") {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(KEY, theme);
}
export function toggleTheme() {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
}
applyTheme();

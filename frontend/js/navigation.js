import { logout } from "./auth.js";
import { toggleTheme } from "./theme.js";

document.querySelectorAll("[data-logout]").forEach(button =>
  button.addEventListener("click", async () => {
    button.disabled = true;
    try { await logout(); }
    catch (error) { alert(error.message); button.disabled = false; }
  })
);

document.querySelectorAll("[data-theme-toggle]").forEach(button =>
  button.addEventListener("click", toggleTheme)
);

const menuButton = document.querySelector("[data-menu-toggle]");
const sidebar = document.querySelector("[data-sidebar]");
menuButton?.addEventListener("click", () => {
  const open = sidebar.classList.toggle("is-open");
  menuButton.setAttribute("aria-expanded", String(open));
});

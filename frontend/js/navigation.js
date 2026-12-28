import { logout } from "./auth.js";
import { toggleTheme } from "./theme.js";

const logoutButtons = document.querySelectorAll("[data-logout]");
const themeButtons = document.querySelectorAll("[data-theme-toggle]");

const menuButton = document.querySelector("[data-menu-toggle]");
const sidebar = document.querySelector("[data-sidebar]");
const backdrop = document.querySelector("[data-sidebar-backdrop]");

// THEME
themeButtons.forEach(button => {
  button.addEventListener("click", toggleTheme);
});

// LOGOUT
logoutButtons.forEach(button => {
  button.addEventListener("click", async () => {
    button.disabled = true;

    try {
      await logout();
    } catch (error) {
      alert(error.message);
      button.disabled = false;
    }
  });
});

// MOBILE SIDEBAR
function closeSidebar() {
  sidebar?.classList.remove("is-open");
  backdrop?.classList.remove("is-visible");

  menuButton?.setAttribute("aria-expanded", "false");
  menuButton?.setAttribute("aria-label", "Open navigation");
}

function openSidebar() {
  sidebar?.classList.add("is-open");
  backdrop?.classList.add("is-visible");

  menuButton?.setAttribute("aria-expanded", "true");
  menuButton?.setAttribute("aria-label", "Close navigation");
}

menuButton?.addEventListener("click", () => {
  const isOpen = sidebar?.classList.contains("is-open");

  if (isOpen) {
    closeSidebar();
  } else {
    openSidebar();
  }
});

backdrop?.addEventListener("click", closeSidebar);

sidebar?.querySelectorAll("a").forEach(link => {
  link.addEventListener("click", closeSidebar);
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeSidebar();
  }
});
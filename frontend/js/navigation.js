
import { logout } from "./auth.js";
import { toggleTheme } from "./theme.js";
import { supabase } from "./supabase.js";
import { apiRequest } from "./api.js";

// Theme
document.querySelectorAll("[data-theme-toggle]").forEach(button => {
  button.addEventListener("click", toggleTheme);
});

// Logout
async function signOut(button) {
  if (button) button.disabled = true;

  try {
    await logout();
  } catch (error) {
    alert(error.message);
    if (button) button.disabled = false;
  }
}

document.querySelectorAll("[data-logout]").forEach(button => {
  button.addEventListener("click", () => signOut(button));
});

// Mobile sidebar
const menuButton = document.querySelector("[data-menu-toggle]");
const sidebar = document.querySelector("[data-sidebar]");
const backdrop = document.querySelector("[data-sidebar-backdrop]");

function closeSidebar() {
  sidebar?.classList.remove("is-open");
  backdrop?.classList.remove("is-visible");
  menuButton?.setAttribute("aria-expanded", "false");
}

menuButton?.addEventListener("click", () => {
  const open = sidebar?.classList.toggle("is-open");
  backdrop?.classList.toggle("is-visible", Boolean(open));
  menuButton.setAttribute("aria-expanded", String(Boolean(open)));
});

backdrop?.addEventListener("click", closeSidebar);

sidebar?.querySelectorAll("a").forEach(link => {
  link.addEventListener("click", closeSidebar);
});

// Profile menu
function getInitials(name, email) {
  if (name?.trim()) {
    return name.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part[0])
      .join("")
      .toUpperCase();
  }

  return (email || "B")[0].toUpperCase();
}

function createProfileMenu() {
  const topbar = document.querySelector(".topbar-right, .top-actions");

  if (!topbar || document.querySelector("[data-profile-menu]")) return null;

  const wrapper = document.createElement("div");
  wrapper.className = "byte-profile";
  wrapper.dataset.profileMenu = "";

  wrapper.innerHTML = `
    <button
      type="button"
      class="byte-profile-trigger"
      aria-haspopup="true"
      aria-expanded="false"
      aria-label="Open account menu"
      data-profile-trigger
    >
      <span class="byte-avatar" data-avatar>B</span>

      <span class="byte-profile-trigger-copy">
        <strong data-trigger-name>Account</strong>
        <small data-trigger-plan>Free plan</small>
      </span>

      <span class="byte-profile-chevron">⌄</span>
    </button>

    <div class="byte-profile-menu" data-profile-dropdown hidden>
      <div class="byte-profile-summary">
        <span class="byte-avatar byte-avatar-large" data-menu-avatar>B</span>

        <div class="byte-profile-identity">
          <strong data-profile-name>Account</strong>
          <span data-profile-email></span>
        </div>
      </div>

      <div class="byte-profile-plan">
        <span class="byte-profile-plan-label">CURRENT PLAN</span>
        <strong data-plan-name>Free</strong>
        <span data-plan-description>Core learning tools</span>
        <a href="premium.html" class="byte-profile-upgrade">
    Upgrade to BYTE Premium
</a>
      </div>

      <a href="premium.html" class="byte-profile-upgrade">
    Upgrade to BYTE Premium
</a>

      <button
        type="button"
        class="byte-profile-link byte-profile-signout"
        data-profile-signout
      >
        Sign out
      </button>
    </div>
  `;

  topbar.appendChild(wrapper);

  const trigger = wrapper.querySelector("[data-profile-trigger]");
  const dropdown = wrapper.querySelector("[data-profile-dropdown]");

  function setOpen(open) {
    dropdown.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
    wrapper.classList.toggle("is-open", open);
  }

  trigger.addEventListener("click", () => {
    setOpen(dropdown.hidden);
  });

  document.addEventListener("click", event => {
    if (!wrapper.contains(event.target)) setOpen(false);
  });

  wrapper.querySelector("[data-profile-signout]")
    .addEventListener("click", event => signOut(event.currentTarget));

  wrapper.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => setOpen(false));
  });

  return {
    update({ name, email, avatar, plan }) {
      const displayName = name || email?.split("@")[0] || "Learner";
      const premium = plan === "premium";
      const initials = getInitials(displayName, email);

      wrapper.querySelector("[data-trigger-name]").textContent = displayName;
      wrapper.querySelector("[data-trigger-plan]").textContent =
        premium ? "BYTE Premium" : "Free plan";

      wrapper.querySelector("[data-profile-name]").textContent = displayName;
      wrapper.querySelector("[data-profile-email]").textContent = email || "";

      wrapper.querySelector("[data-plan-name]").textContent =
        premium ? "BYTE Premium" : "Free";

      wrapper.querySelector("[data-plan-description]").textContent =
        premium ? "Premium learning features" : "Core learning tools";

      ["[data-avatar]", "[data-menu-avatar]"].forEach(selector => {
        const element = wrapper.querySelector(selector);
        element.replaceChildren();

        if (avatar) {
          const image = document.createElement("img");
          image.src = avatar;
          image.alt = "";
          image.onerror = () => {
            element.textContent = initials;
          };
          element.appendChild(image);
        } else {
          element.textContent = initials;
        }
      });
    }
  };
}

async function loadProfile() {
  const menu = createProfileMenu();
  if (!menu) return;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  let profile = {};

  try {
    const response = await apiRequest("/profile");
    profile = response.profile || {};
  } catch (error) {
    console.warn("Profile details could not be loaded:", error.message);
  }

  const currentPlan = String(
    profile.plan ||
    profile.subscription_plan ||
    profile.current_plan ||
    "free"
  ).toLowerCase();

  menu.update({
    name: profile.full_name || user.user_metadata?.full_name,
    email: user.email,
    avatar:
      profile.avatar_url ||
      user.user_metadata?.avatar_url ||
      user.user_metadata?.picture,
    plan: currentPlan.includes("premium") ? "premium" : "free"
  });
}

loadProfile().catch(console.error);

// Keyboard accessibility
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeSidebar();

    const trigger = document.querySelector("[data-profile-trigger]");
    const dropdown = document.querySelector("[data-profile-dropdown]");

    if (trigger && dropdown && !dropdown.hidden) {
      dropdown.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      trigger.focus();
    }
  }
});

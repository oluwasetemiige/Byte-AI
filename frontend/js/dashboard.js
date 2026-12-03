import { requireSession } from "./auth.js";
import { apiRequest } from "./api.js";

const session = await requireSession();
if (session) {
  const name = session.user.user_metadata?.full_name || session.user.email?.split("@")[0] || "Learner";
  document.querySelector("[data-welcome]").textContent = `Welcome back, ${name}`;
  document.querySelector("[data-email]").textContent = session.user.email || "";

  try {
    const [profileData, folders] = await Promise.all([
      apiRequest("/profile"),
      apiRequest("/folders")
    ]);
    const profileName = profileData.profile?.full_name;
    if (profileName) document.querySelector("[data-welcome]").textContent = `Welcome back, ${profileName}`;
    renderFolders(folders);
  } catch (error) {
    document.querySelector("[data-dashboard-error]").textContent = error.message;
  }
}

function renderFolders(folders) {
  const list = document.querySelector("[data-folder-list]");
  list.replaceChildren();
  if (!folders.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "Your library is ready. Create your first folder to organize learning materials.";
    list.append(empty);
    return;
  }
  folders.forEach(folder => {
    const item = document.createElement("div");
    item.className = "folder-row";
    const title = document.createElement("span");
    title.textContent = folder.name;
    const date = document.createElement("small");
    date.textContent = new Date(folder.created_at).toLocaleDateString();
    item.append(title, date);
    list.append(item);
  });
}

document.querySelector("[data-folder-form]")?.addEventListener("submit", async event => {
  event.preventDefault();
  const input = event.currentTarget.elements.folderName;
  const button = event.currentTarget.querySelector("button");
  const status = document.querySelector("[data-folder-status]");
  const name = input.value.trim();
  if (!name) return;
  button.disabled = true;
  try {
    await apiRequest("/folders", { method: "POST", body: JSON.stringify({ name }) });
    input.value = "";
    status.textContent = "Folder created.";
    renderFolders(await apiRequest("/folders"));
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

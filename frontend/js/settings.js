import { requireSession } from "./auth.js";
import { apiRequest } from "./api.js";
import { logout } from "./auth.js";
const session = await requireSession();
const form = document.querySelector("[data-settings-form]");
const message = document.querySelector("[data-message]");
if (session) {
  try {
    const data = await apiRequest("/profile");
    form.elements.full_name.value = data.profile?.full_name || session.user.user_metadata?.full_name || "";
    form.elements.learning_interests.value = (data.preferences?.learning_interests || []).join(", ");
    form.elements.preferred_learning_style.value = data.preferences?.preferred_learning_style || "balanced";
  } catch (error) { message.textContent = error.message; message.dataset.type = "error"; }
}
form.addEventListener("submit", async event => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  try {
    await apiRequest("/profile", { method: "PATCH", body: JSON.stringify({ full_name: values.full_name, learning_interests: values.learning_interests.split(",").map(x => x.trim()).filter(Boolean), preferred_learning_style: values.preferred_learning_style }) });
    message.textContent = "Profile updated successfully."; message.dataset.type = "success";
  } catch (error) { message.textContent = error.message; message.dataset.type = "error"; }
});
document.querySelector("[data-logout]").addEventListener("click", logout);

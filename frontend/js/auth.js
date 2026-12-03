import { supabase } from "./supabase.js";

const form = document.querySelector("[data-auth-form]");
const message = document.querySelector("[data-message]");
const submit = document.querySelector("[data-submit]");

function showMessage(text, isError = false) {
  if (!message) return;
  message.textContent = text;
  message.dataset.type = isError ? "error" : "success";
}

if (form) {
  const mode = form.dataset.authForm;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    submit.disabled = true;
    showMessage("Please wait…");
    try {
      const values = Object.fromEntries(new FormData(form));
      let result;
      if (mode === "register") {
        result = await supabase.auth.signUp({
          email: values.email,
          password: values.password,
          options: { data: { full_name: values.full_name, learning_interests: (values.learning_interests || "").split(",").map(item => item.trim()).filter(Boolean), preferred_learning_style: values.preferred_learning_style || "balanced" } }
        });
        if (result.error) throw result.error;
        showMessage(result.data.session
          ? "Account created. Opening your dashboard…"
          : "Account created. Check your email to verify your address, then sign in.");
        if (result.data.session) location.href = "./dashboard.html";
      } else if (mode === "login") {
        result = await supabase.auth.signInWithPassword({ email: values.email, password: values.password });
        if (result.error) throw result.error;
        location.href = "./dashboard.html";
      } else if (mode === "reset") {
        result = await supabase.auth.resetPasswordForEmail(values.email, {
          redirectTo: `${location.origin}${location.pathname.replace(/[^/]+$/, "reset-password.html")}`
        });
        if (result.error) throw result.error;
        showMessage("If the address is registered, a password-reset email has been sent.");
      }
    } catch (error) {
      showMessage(error.message || "Something went wrong.", true);
    } finally {
      submit.disabled = false;
    }
  });
}

export async function requireSession() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session) {
    location.replace("./login.html");
    return null;
  }
  return session;
}

export async function logout() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
  location.replace("./login.html");
}

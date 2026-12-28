
import { requireSession, logout } from "./auth.js";
import { apiRequest } from "./api.js";

const session = await requireSession();

const form = document.querySelector("[data-feedback-form]");
const message = document.querySelector("[data-feedback-message]");
const history = document.querySelector("[data-feedback-history]");
const submitButton = document.querySelector("[data-submit]");

if (session) {
  loadFeedback();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const values = Object.fromEntries(new FormData(form));

  submitButton.disabled = true;
  submitButton.textContent = "Submitting...";
  message.textContent = "";

  try {
    await apiRequest("/feedback", {
      method: "POST",
      body: JSON.stringify({
        category: values.category,
        subject: values.subject.trim(),
        message: values.message.trim()
      })
    });

    message.textContent = "Your feedback has been submitted successfully!";
    message.dataset.type = "success";

    form.reset();

    await loadFeedback();

  } catch (error) {
    message.textContent = error.message || "Unable to submit feedback.";
    message.dataset.type = "error";

  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Submit feedback";
  }
});

async function loadFeedback() {
  history.innerHTML = '<p class="muted small">Loading...</p>';

  try {
    const data = await apiRequest("/feedback");
    const submissions = data.feedback || [];

    if (!submissions.length) {
      history.innerHTML = `
        <p class="muted small">
          You haven't submitted any feedback yet.
        </p>
      `;
      return;
    }

    history.replaceChildren();

    submissions.forEach((item) => {
      const article = document.createElement("article");
      article.className = "feedback-item";

      const heading = document.createElement("strong");
      heading.textContent = item.subject;

      const status = document.createElement("span");
      status.className = "feedback-status";
      status.textContent = (item.status || "received").replaceAll("_", " ");

      const category = document.createElement("p");
      category.className = "muted small";
      category.textContent = item.category;

      const body = document.createElement("p");
      body.className = "feedback-message";
      body.textContent = item.message;

      const date = document.createElement("p");
      date.className = "muted small";
      date.textContent = item.created_at
        ? new Date(item.created_at).toLocaleString()
        : "";

      article.append(heading, status, category, body, date);
      history.appendChild(article);
    });

  } catch (error) {
    history.textContent = error.message || "Could not load your feedback.";
  }
}

document.querySelector("[data-logout]")?.addEventListener("click", logout);

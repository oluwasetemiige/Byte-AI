import { apiRequest } from "./api.js";
import { requireSession } from "./auth.js";

const chatForm = document.querySelector("[data-tutor-form]");
const promptInput = document.querySelector("[data-tutor-input]");
const messagesContainer = document.querySelector("[data-tutor-messages]");
const sendButton = document.querySelector("[data-tutor-send]");
const statusMessage = document.querySelector("[data-tutor-status]");
const newChatButton = document.querySelector("[data-new-chat]");

const conversation = [];

let isSending = false;

// Safely render Markdown responses.
function renderMarkdown(content) {
  const source = String(content ?? "");

  if (window.marked && window.DOMPurify) {
    const html = window.marked.parse(source, {
      breaks: true,
      gfm: true
    });

    return window.DOMPurify.sanitize(html);
  }

  return source
    .replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character])
    .replace(/\n/g, "<br>");
}

function scrollToLatest() {
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function setStatus(message) {
  if (statusMessage) {
    statusMessage.textContent = message;
  }
}

function resizeInput() {
  promptInput.style.height = "auto";

  promptInput.style.height =
    `${Math.min(promptInput.scrollHeight, 180)}px`;
}

// Add a message to the conversation.
function addMessage(role, content, loading = false) {
  document.querySelector("[data-tutor-empty]")?.remove();

  const message = document.createElement("article");
  message.className = `tutor-message ${role}`;

  if (role === "assistant") {
    const avatar = document.createElement("div");

    avatar.className = "tutor-avatar";
    avatar.textContent = "✳";
    avatar.setAttribute("aria-hidden", "true");

    message.appendChild(avatar);
  }

  const body = document.createElement("div");
  body.className = "tutor-message-body";

  const label = document.createElement("div");
  label.className = "tutor-message-label";

  label.textContent =
    role === "user" ? "You" : "BYTE AI";

  const contentElement = document.createElement("div");
  contentElement.className = "tutor-message-content";

  if (loading) {
    contentElement.classList.add("is-loading");
    contentElement.textContent = content;
  } else {
    contentElement.innerHTML = renderMarkdown(content);
  }

  body.append(label, contentElement);
  message.appendChild(body);

  messagesContainer.appendChild(message);

  scrollToLatest();

  return contentElement;
}

// Send a question to the backend.
async function sendMessage(event) {
  event?.preventDefault();

  if (isSending) return;

  const prompt = promptInput.value.trim();

  if (!prompt) return;

  isSending = true;

  conversation.push({
    role: "user",
    content: prompt
  });

  addMessage("user", prompt);

  promptInput.value = "";
  resizeInput();

  sendButton.disabled = true;

  setStatus("BYTE AI is thinking...");

  const responseElement = addMessage(
    "assistant",
    "Thinking...",
    true
  );

  try {
    const previousMessages = conversation
      .slice(0, -1)
      .slice(-12);

    const context = previousMessages
      .map(message => {
        const speaker =
          message.role === "user" ? "Student" : "BYTE AI";

        return `${speaker}: ${message.content}`;
      })
      .join("\n\n");

    const systemPrompt = `
You are BYTE AI, an intelligent, patient and friendly learning assistant.

Your purpose is to help students understand concepts deeply.

Explain clearly and use examples where helpful.

Organize longer answers using Markdown headings, bullet points,
numbered steps and properly formatted equations.

Maintain the conversation context and answer the student's latest question.

Previous conversation:

${context || "This is the beginning of the conversation."}
`;

    const result = await apiRequest("/ai/generate", {
      method: "POST",

      body: JSON.stringify({
        prompt,
        task: "tutoring",
        system_prompt: systemPrompt,
        temperature: 0.7,
        max_tokens: 2048
      })
    });

    const answer =
      result.text ||
      "I couldn't produce an answer this time. Please try again.";

    responseElement.classList.remove("is-loading");

    responseElement.innerHTML = renderMarkdown(answer);

    conversation.push({
      role: "assistant",
      content: answer
    });

    setStatus("BYTE AI is here to help you learn.");

  } catch (error) {
    console.error("BYTE AI Tutor error:", error);

    responseElement.classList.remove("is-loading");

    responseElement.textContent =
      "I couldn't generate a response. " + error.message;

    conversation.pop();

    setStatus("Something went wrong. Please try again.");

  } finally {
    isSending = false;

    sendButton.disabled = false;

    promptInput.focus();

    scrollToLatest();
  }
}

// Start a fresh conversation.
function startNewChat() {
  if (isSending) return;

  conversation.length = 0;

  messagesContainer.innerHTML = `
    <div class="tutor-empty-state" data-tutor-empty>

      <div class="tutor-mark" aria-hidden="true">
        <span>✳</span>
      </div>

      <h2>What would you like to learn today?</h2>

      <p>
        From a quick explanation to a deep dive,
        let's work through it together.
      </p>

      <div class="tutor-suggestions">

        <button
          type="button"
          data-suggestion="Explain a difficult concept to me in simple terms.">
          Explain a concept <span>↗</span>
        </button>

        <button
          type="button"
          data-suggestion="Help me prepare for an upcoming exam with a study plan.">
          Prepare for an exam <span>↗</span>
        </button>

        <button
          type="button"
          data-suggestion="Give me a step-by-step example of how to solve a problem.">
          Work through a problem <span>↗</span>
        </button>

        <button
          type="button"
          data-suggestion="Quiz me on a topic and explain my mistakes.">
          Test my knowledge <span>↗</span>
        </button>

      </div>
    </div>
  `;

  promptInput.value = "";

  resizeInput();

  setStatus("BYTE AI is ready when you are.");
}

// Initialize the tutor.
async function initializeTutor() {
  const session = await requireSession();

  if (!session) return;

  chatForm?.addEventListener("submit", sendMessage);

  promptInput?.addEventListener("input", resizeInput);

  promptInput?.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      chatForm.requestSubmit();
    }
  });

  messagesContainer?.addEventListener("click", event => {
    const suggestion = event.target.closest("[data-suggestion]");

    if (!suggestion || isSending) return;

    promptInput.value = suggestion.dataset.suggestion;

    resizeInput();

    chatForm.requestSubmit();
  });

  newChatButton?.addEventListener("click", startNewChat);
}

initializeTutor();
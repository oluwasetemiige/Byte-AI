
import { apiRequest } from "./api.js";
import { requireSession } from "./auth.js";

const chatForm = document.querySelector("[data-tutor-form]");
const promptInput = document.querySelector("[data-tutor-input]");
const messagesContainer = document.querySelector("[data-tutor-messages]");
const sendButton = document.querySelector("[data-tutor-send]");
const statusMessage = document.querySelector("[data-tutor-status]");

const conversation = [];

function addMessage(role, content) {
  const message = document.createElement("div");
  message.className = `tutor-message ${role}`;

  const label = document.createElement("span");
  label.className = "tutor-message-label";
  label.textContent = role === "user" ? "You" : "BYTE AI";

  const text = document.createElement("p");
  text.textContent = content;

  message.append(label, text);
  messagesContainer.appendChild(message);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;

  return message;
}

function setStatus(message) {
  if (statusMessage) statusMessage.textContent = message;
}

async function sendMessage(event) {
  event.preventDefault();

  const prompt = promptInput.value.trim();

  if (!prompt || sendButton.disabled) return;

  addMessage("user", prompt);
  conversation.push({ role: "user", content: prompt });

  promptInput.value = "";
  sendButton.disabled = true;
  setStatus("BYTE is thinking...");

  const loadingMessage = addMessage("assistant", "Thinking...");

  try {
    const context = conversation
      .slice(-12, -1)
      .map(message => `${message.role === "user" ? "Student" : "BYTE AI"}: ${message.content}`)
      .join("\n\n");

    const systemPrompt = `
You are BYTE AI, an intelligent and friendly learning assistant.
Your goal is to help students understand concepts deeply.

Explain clearly, use examples where helpful, and organize longer
answers with headings and bullet points.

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

    loadingMessage.querySelector("p").textContent = result.text;
    conversation.push({ role: "assistant", content: result.text });

    setStatus(`Powered by ${result.provider}`);
  } catch (error) {
    loadingMessage.querySelector("p").textContent =
      "I couldn't generate a response. " + error.message;

    conversation.pop();
    setStatus("Something went wrong. Please try again.");
  } finally {
    sendButton.disabled = false;
    promptInput.focus();
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  }
}

async function initializeTutor() {
  const session = await requireSession();
  if (!session) return;

  addMessage(
    "assistant",
    "Hey! I'm BYTE, your AI learning assistant. What would you like to understand today?"
  );

  chatForm?.addEventListener("submit", sendMessage);
}

initializeTutor();

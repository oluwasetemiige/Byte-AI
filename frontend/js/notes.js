
import { requireSession } from "./auth.js";
import { apiRequest } from "./api.js";

const session = await requireSession();
if (!session) throw new Error("Authentication required.");

const $ = (selector) => document.querySelector(selector);

const form = $("[data-notes-form]");
const topicInput = $("#notes-topic");
const sourceInput = $("#notes-source");
const generateButton = $("[data-generate]");
const generateStatus = $("[data-notes-status]");

const titleInput = $("[data-editor-title]");
const contentInput = $("[data-editor-content]");
const listElement = $("[data-notes-list]");
const searchInput = $("[data-notes-search]");
const countElement = $("[data-notes-count]");
const saveIndicator = $("[data-save-indicator]");
const editorStatus = $("[data-editor-status]");

const storageKey = `byte-notes-${session.user.id}`;

let notes = [];
let activeNoteId = null;

function setMessage(element, message, error = false) {
  element.textContent = message;
  element.dataset.type = error ? "error" : "success";
}

function persistNotes() {
  localStorage.setItem(storageKey, JSON.stringify(notes));
}

function loadNotes() {
  try {
    notes = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (!Array.isArray(notes)) notes = [];
  } catch {
    notes = [];
  }
  renderNotes();
}

function renderNotes() {
  const query = searchInput.value.trim().toLowerCase();

  const filtered = notes.filter(note =>
    note.title.toLowerCase().includes(query) ||
    note.content.toLowerCase().includes(query)
  );

  countElement.textContent = notes.length;

  if (!filtered.length) {
    listElement.innerHTML = `
      <div class="notes-list-empty">
        <span>✎</span>
        <p>${query ? "No matching notes found." : "Your saved notes will appear here."}</p>
      </div>`;
    return;
  }

  listElement.replaceChildren();

  filtered.forEach(note => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "notes-list-item";
    button.classList.toggle("active", note.id === activeNoteId);

    const title = document.createElement("strong");
    title.textContent = note.title;

    const preview = document.createElement("span");
    preview.textContent = note.content.slice(0, 100);

    const date = document.createElement("small");
    date.textContent = new Date(note.updatedAt).toLocaleDateString();

    button.append(title, preview, date);
    button.addEventListener("click", () => openNote(note.id));
    listElement.append(button);
  });
}

function newNote() {
  activeNoteId = null;
  titleInput.value = "";
  contentInput.value = "";
  saveIndicator.textContent = "New note";
  editorStatus.textContent = "";
  renderNotes();
}

function openNote(id) {
  const note = notes.find(item => item.id === id);
  if (!note) return;

  activeNoteId = id;
  titleInput.value = note.title;
  contentInput.value = note.content;
  saveIndicator.textContent = "Saved";
  editorStatus.textContent = "";
  renderNotes();
}

function saveNote() {
  const title = titleInput.value.trim();
  const content = contentInput.value.trim();

  if (!title || !content) {
    setMessage(editorStatus, "Add a title and some content before saving.", true);
    return;
  }

  const now = new Date().toISOString();

  if (activeNoteId) {
    const note = notes.find(item => item.id === activeNoteId);
    if (note) {
      note.title = title;
      note.content = content;
      note.updatedAt = now;
    }
  } else {
    activeNoteId = crypto.randomUUID();
    notes.unshift({
      id: activeNoteId,
      title,
      content,
      createdAt: now,
      updatedAt: now
    });
  }

  persistNotes();
  renderNotes();
  saveIndicator.textContent = "Saved";
  setMessage(editorStatus, "Your note has been saved on this device.");
}

function exportNote() {
  const title = titleInput.value.trim();
  const content = contentInput.value.trim();

  if (!title || !content) {
    setMessage(editorStatus, "Select or create a note before exporting.", true);
    return;
  }

  const file = new Blob([`${title}\n${"=".repeat(title.length)}\n\n${content}`], {
    type: "text/plain;charset=utf-8"
  });

  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${title.replace(/[^\w -]/g, "").trim() || "BYTE-note"}.txt`;
  link.click();
  URL.revokeObjectURL(url);
}

form.addEventListener("submit", async event => {
  event.preventDefault();

  const topic = topicInput.value.trim();
  const source = sourceInput.value.trim();

  if (!topic || !source) return;

  generateButton.disabled = true;
  generateButton.textContent = "Generating...";
  setMessage(generateStatus, "BYTE AI is organising your study material...");

  try {
    const result = await apiRequest("/ai/generate", {
      method: "POST",
      body: JSON.stringify({
        task: "notes",
        prompt: `Create clear, detailed, well-organised study notes about: ${topic}.

Use the following study material as your main source:
${source}

Structure the notes with:
1. A clear title
2. Introduction and learning objectives
3. Main topics and subtopics
4. Important definitions and explanations
5. Examples where useful
6. Key points to remember
7. A short revision summary

Use plain text headings and readable formatting. Do not invent facts. If the supplied material is incomplete, clearly identify gaps.`,
        system_prompt: "You are BYTE AI, an educational study assistant. Create accurate, understandable and well-structured study notes. Explain technical ideas clearly without unnecessarily oversimplifying them.",
        temperature: 0.5,
        max_tokens: 4096
      })
    });

    if (!result.text) {
      throw new Error("BYTE AI returned an empty response.");
    }

    titleInput.value = topic;
    contentInput.value = result.text;
    activeNoteId = null;
    saveIndicator.textContent = "Not saved";

    setMessage(generateStatus, "Your notes are ready. Review and save them when you're happy.");
    renderNotes();

  } catch (error) {
    setMessage(generateStatus, error.message || "Could not generate notes.", true);
  } finally {
    generateButton.disabled = false;
    generateButton.innerHTML = 'Generate notes <span>↗</span>';
  }
});

searchInput.addEventListener("input", renderNotes);
$("[data-new-note]").addEventListener("click", newNote);
$("[data-save-note]").addEventListener("click", saveNote);
$("[data-export-note]").addEventListener("click", exportNote);

titleInput.addEventListener("input", () => {
  saveIndicator.textContent = "Unsaved changes";
});

contentInput.addEventListener("input", () => {
  saveIndicator.textContent = "Unsaved changes";
});

loadNotes();

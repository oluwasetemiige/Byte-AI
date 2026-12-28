
import { requireSession } from "./auth.js";
import { apiRequest } from "./api.js";

// ========================================
// BYTE AI — NOTES
// ========================================

const session = await requireSession();

if (!session?.user) {
  throw new Error("Authentication required.");
}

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

const newNoteButton = $("[data-new-note]");
const saveButton = $("[data-save-note]");
const exportButton = $("[data-export-note]");

const storageKey = `byte-notes-${session.user.id}`;

let notes = [];
let activeNoteId = null;
let isGenerating = false;
let isPremium = false;

// ========================================
// MESSAGES
// ========================================

function setMessage(element, message, error = false) {
  if (!element) return;

  element.textContent = message;
  element.dataset.type = error ? "error" : "success";
}

// ========================================
// PLAN CHECK
// ========================================

async function checkPlan() {
  try {
    const response = await apiRequest("/profile");
    const profile = response?.profile || {};

    const plan = String(
      profile.plan ||
      profile.subscription_plan ||
      profile.current_plan ||
      "free"
    ).toLowerCase();

    isPremium = plan.includes("premium");

  } catch (error) {
    console.warn("Could not verify BYTE plan:", error);
    isPremium = false;
  }

  updatePremiumInterface();
}

function updatePremiumInterface() {
  if (!generateButton) return;

  if (!isPremium) {
    generateButton.disabled = true;
    generateButton.textContent = "Upgrade to BYTE Premium";

    setMessage(
      generateStatus,
      "AI-generated notes and document analysis require BYTE Premium."
    );

    return;
  }

  generateButton.disabled = false;
  generateButton.innerHTML = "Generate study notes →";

  setMessage(
    generateStatus,
    "Your learning workspace is ready."
  );
}

// ========================================
// STORAGE
// ========================================

function persistNotes() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(notes));
    return true;
  } catch (error) {
    console.error("Could not save notes:", error);

    setMessage(
      editorStatus,
      "Could not save notes on this device.",
      true
    );

    return false;
  }
}

function createId() {
  return crypto.randomUUID();
}

function loadNotes() {
  try {
    const saved = localStorage.getItem(storageKey);
    notes = saved ? JSON.parse(saved) : [];

    if (!Array.isArray(notes)) {
      notes = [];
    }

  } catch (error) {
    console.error("Could not load notes:", error);
    notes = [];
  }

  renderNotes();
}

// ========================================
// RENDER NOTES
// ========================================

function renderNotes() {
  if (!listElement) return;

  const query = searchInput?.value.trim().toLowerCase() || "";

  const filtered = notes.filter((note) => {
    const title = (note.title || "").toLowerCase();
    const content = (note.content || "").toLowerCase();

    return title.includes(query) || content.includes(query);
  });

  if (countElement) {
    countElement.textContent = notes.length;
  }

  listElement.replaceChildren();

  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "notes-list-empty";

    const heading = document.createElement("h3");
    heading.textContent = query ? "No matching notes" : "No notes yet";

    const description = document.createElement("p");
    description.textContent = query
      ? "Try another search."
      : "Your saved notes will appear here.";

    empty.append(heading, description);
    listElement.append(empty);

    return;
  }

  filtered.forEach((note) => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "notes-list-item";
    button.classList.toggle("active", note.id === activeNoteId);

    const title = document.createElement("strong");
    title.textContent = note.title || "Untitled note";

    const preview = document.createElement("span");
    preview.textContent = (note.content || "").slice(0, 100);

    const date = document.createElement("small");
    date.textContent = note.updatedAt
      ? new Date(note.updatedAt).toLocaleDateString()
      : "";

    button.append(title, preview, date);

    button.addEventListener("click", () => openNote(note.id));

    listElement.append(button);
  });
}

// ========================================
// NEW NOTE
// ========================================

function newNote() {
  activeNoteId = null;

  titleInput.value = "";
  contentInput.value = "";

  if (saveIndicator) {
    saveIndicator.textContent = "New note";
  }

  if (editorStatus) {
    editorStatus.textContent = "";
  }

  renderNotes();
  titleInput.focus();
}

// ========================================
// OPEN NOTE
// ========================================

function openNote(id) {
  const note = notes.find((item) => item.id === id);

  if (!note) return;

  activeNoteId = id;

  titleInput.value = note.title || "";
  contentInput.value = note.content || "";

  if (saveIndicator) {
    saveIndicator.textContent = "Saved";
  }

  if (editorStatus) {
    editorStatus.textContent = "";
  }

  renderNotes();
}

// ========================================
// SAVE NOTE
// ========================================

function saveNote() {
  const title = titleInput.value.trim();
  const content = contentInput.value.trim();

  if (!title || !content) {
    setMessage(
      editorStatus,
      "Add a title and some content before saving.",
      true
    );
    return;
  }

  const now = new Date().toISOString();

  if (activeNoteId) {
    const existingNote = notes.find(
      (note) => note.id === activeNoteId
    );

    if (!existingNote) {
      activeNoteId = null;
    }
  }

  if (activeNoteId) {
    const existingNote = notes.find(
      (note) => note.id === activeNoteId
    );

    existingNote.title = title;
    existingNote.content = content;
    existingNote.updatedAt = now;

  } else {
    activeNoteId = createId();

    notes.unshift({
      id: activeNoteId,
      title,
      content,
      createdAt: now,
      updatedAt: now
    });
  }

  if (!persistNotes()) return;

  renderNotes();

  if (saveIndicator) {
    saveIndicator.textContent = "Saved";
  }

  setMessage(editorStatus, "Your note has been saved.");
}

// ========================================
// EXPORT NOTE
// ========================================

function exportNote() {
  const title = titleInput.value.trim();
  const content = contentInput.value.trim();

  if (!title || !content) {
    setMessage(
      editorStatus,
      "Select or create a note before exporting.",
      true
    );
    return;
  }

  const text = `${title}\n${"=".repeat(title.length)}\n\n${content}`;

  const blob = new Blob([text], {
    type: "text/plain;charset=utf-8"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download =
    `${title.replace(/[^\w -]/g, "").trim() || "BYTE-note"}.txt`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);

  setMessage(editorStatus, "Your note has been exported.");
}

// ========================================
// AI NOTE GENERATION
// ========================================

async function generateNotes(event) {
  event.preventDefault();

  if (isGenerating) return;

  if (!isPremium) {
    setMessage(
      generateStatus,
      "AI Notes is a BYTE Premium feature. Upgrade to unlock it.",
      true
    );
    return;
  }

  const topic = topicInput.value.trim();
  const source = sourceInput.value.trim();

  if (!topic || !source) {
    setMessage(
      generateStatus,
      "Enter a topic and provide some study material.",
      true
    );
    return;
  }

  isGenerating = true;

  generateButton.disabled = true;
  generateButton.textContent = "Generating...";

  setMessage(
    generateStatus,
    "BYTE is analysing your study material..."
  );

  try {
    const result = await apiRequest("/ai/generate", {
      method: "POST",

      body: JSON.stringify({
        task: "notes",

        prompt: `Create clear, detailed and well-organised study notes about: ${topic}.

Use the following study material as your main source:

${source}

Organise the notes using:

1. A clear title
2. Introduction and learning objectives
3. Main topics and subtopics
4. Important definitions and explanations
5. Examples where useful
6. Important formulas or equations where relevant
7. Key points to remember
8. A short revision summary

Use readable headings and structured formatting.

Explain difficult concepts clearly.
Do not invent facts.
If the material contains missing information, identify it.`,

        system_prompt:
          "You are BYTE AI, an educational study assistant. Help learners understand and organise academic material accurately. Produce detailed, understandable and well-structured notes.",

        temperature: 0.5,
        max_tokens: 4096
      })
    });

    if (!result?.text) {
      throw new Error("BYTE AI returned an empty response.");
    }

    titleInput.value = topic;
    contentInput.value = result.text;

    activeNoteId = null;

    if (saveIndicator) {
      saveIndicator.textContent = "Not saved";
    }

    setMessage(
      generateStatus,
      "Your study notes are ready. Review and save them."
    );

    setMessage(
      editorStatus,
      "Generated successfully. Not saved yet."
    );

    renderNotes();

  } catch (error) {
    console.error("Notes generation failed:", error);

    setMessage(
      generateStatus,
      error.message || "Could not generate your notes.",
      true
    );

  } finally {
    isGenerating = false;

    generateButton.disabled = !isPremium;

    generateButton.innerHTML = isPremium
      ? "Generate study notes →"
      : "Upgrade to BYTE Premium";
  }
}

// ========================================
// EDITOR CHANGE TRACKING
// ========================================

function markUnsaved() {
  if (saveIndicator) {
    saveIndicator.textContent = "Unsaved changes";
  }

  if (editorStatus) {
    editorStatus.textContent = "Unsaved";
  }
}

titleInput?.addEventListener("input", markUnsaved);
contentInput?.addEventListener("input", markUnsaved);

// ========================================
// EVENT LISTENERS
// ========================================

form?.addEventListener("submit", generateNotes);

searchInput?.addEventListener("input", renderNotes);

newNoteButton?.addEventListener("click", newNote);
saveButton?.addEventListener("click", saveNote);
exportButton?.addEventListener("click", exportNote);

// ========================================
// INITIALISE
// ========================================

loadNotes();
await checkPlan();

console.log("BYTE AI Notes initialised successfully.");

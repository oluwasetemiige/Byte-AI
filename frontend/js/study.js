
import { requireSession } from "./auth.js";
import { apiRequest } from "./api.js";

const session = await requireSession();

if (!session) {
  throw new Error("Authentication required.");
}

const params = new URLSearchParams(window.location.search);
const primaryDocumentId = params.get("document");

const ui = {
  email: document.querySelector("[data-email]"),
  title: document.querySelector("[data-course-title]"),
  subtitle: document.querySelector("[data-course-subtitle]"),
  selected: document.querySelector("#selected-sources"),
  available: document.querySelector("#available-sources"),
  addButton: document.querySelector("#add-sources-button"),
  status: document.querySelector("#source-status"),
  count: document.querySelector("#source-count")
};

ui.email.textContent = session.user?.email || "";

let documents = [];
let selectedSourceIds = new Set();

await initializeStudio();

async function initializeStudio() {
  try {
    if (!primaryDocumentId) {
      throw new Error("No course document was selected.");
    }

    const result = await apiRequest("/documents");

    if (!Array.isArray(result)) {
      throw new Error("Could not retrieve your documents.");
    }

    documents = result;

    const primaryDocument = documents.find(
      doc => String(doc.id) === String(primaryDocumentId)
    );

    if (!primaryDocument) {
      throw new Error("The selected document was not found.");
    }

    if (primaryDocument.processing_status !== "completed") {
      throw new Error("This document has not finished processing yet.");
    }

    selectedSourceIds.add(String(primaryDocument.id));

    ui.title.textContent =
      primaryDocument.title ||
      primaryDocument.original_filename ||
      "My Learning Course";

    ui.subtitle.textContent =
      "Your personalized learning workspace.";

    renderSelectedSources();
    renderAvailableSources();

  } catch (error) {
    console.error("Course Studio error:", error);

    ui.title.textContent = "Unable to open Course Studio";

    ui.selected.textContent = error.message;
    ui.available.replaceChildren();
  }
}

function renderSelectedSources() {
  ui.selected.replaceChildren();

  const selectedDocuments = documents.filter(
    doc => selectedSourceIds.has(String(doc.id))
  );

  if (!selectedDocuments.length) {
    ui.selected.textContent = "No source documents selected.";
    return;
  }

  selectedDocuments.forEach(doc => {
    const row = document.createElement("div");
    row.className = "studio-source";

    const icon = document.createElement("div");
    icon.className = "source-icon";
    icon.textContent = getFileLabel(doc.file_type);

    const info = document.createElement("div");
    info.className = "source-info";

    const name = document.createElement("strong");
    name.textContent =
      doc.original_filename || doc.title || "Untitled document";

    const metadata = document.createElement("small");
    metadata.textContent = "Included as a learning source";

    info.append(name, metadata);
    row.append(icon, info);

    ui.selected.append(row);
  });

  ui.count.textContent = selectedDocuments.length;
}

function renderAvailableSources() {
  ui.available.replaceChildren();

  const availableDocuments = documents.filter(
    doc =>
      doc.processing_status === "completed" &&
      !selectedSourceIds.has(String(doc.id))
  );

  if (!availableDocuments.length) {
    const empty = document.createElement("p");
    empty.className = "muted small";
    empty.textContent =
      "No additional processed documents available.";

    ui.available.append(empty);
    return;
  }

  availableDocuments.forEach(doc => {
    const label = document.createElement("label");
    label.className = "source-option";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = String(doc.id);

    const name = document.createElement("span");
    name.textContent =
      doc.original_filename || doc.title || "Untitled document";

    label.append(checkbox, name);
    ui.available.append(label);
  });
}

ui.addButton.addEventListener("click", () => {
  const checked = ui.available.querySelectorAll(
    'input[type="checkbox"]:checked'
  );

  if (!checked.length) {
    ui.status.textContent = "Select at least one document first.";
    return;
  }

  checked.forEach(input => {
    selectedSourceIds.add(String(input.value));
  });

  renderSelectedSources();
  renderAvailableSources();

  ui.status.textContent =
    "Supporting sources added to this workspace.";
});

function getFileLabel(type) {
  const labels = {
    pdf: "PDF",
    docx: "DOC",
    txt: "TXT",
    pptx: "PPT"
  };

  return labels[String(type || "").toLowerCase()] || "FILE";
}


import { requireSession } from "./auth.js";
import { apiRequest } from "./api.js";

const ui = {
  email: document.querySelector("[data-email]"),
  list: document.querySelector("[data-document-list]"),
  status: document.querySelector("[data-library-status]"),
  error: document.querySelector("[data-library-error]"),
  total: document.querySelector("[data-total-documents]"),
  processed: document.querySelector("[data-processed-documents]"),
  pending: document.querySelector("[data-pending-documents]"),
  uploadInput: document.querySelector("#library-document-upload"),
  uploadButton: document.querySelector("[data-library-upload-trigger]")
};

const session = await requireSession();

if (session) {
  if (ui.email) {
    ui.email.textContent = session.user?.email || "";
  }

  ui.uploadButton?.addEventListener("click", () => {
    ui.uploadInput?.click();
  });

  ui.uploadInput?.addEventListener("change", handleUpload);

  await loadLibrary();
}

// ========================================
// DIRECT LIBRARY UPLOAD
// ========================================

async function handleUpload() {
  const file = ui.uploadInput?.files?.[0];

  if (!file) return;

  const allowedExtensions = [".pdf", ".docx", ".txt", ".pptx"];
  const extension = file.name
    .slice(file.name.lastIndexOf("."))
    .toLowerCase();

  if (!allowedExtensions.includes(extension)) {
    showError("Unsupported file type. Choose PDF, DOCX, TXT or PPTX.");
    ui.uploadInput.value = "";
    return;
  }

  if (file.size > 25 * 1024 * 1024) {
    showError("The maximum file size is 25 MB.");
    ui.uploadInput.value = "";
    return;
  }

  const formData = new FormData();
  formData.append("file", file);

  setUploadBusy(true);
  showError("");
  showStatus(`Uploading ${file.name}...`);

  try {
    // Upload document to Supabase through BYTE AI API
    const result = await apiRequest("/documents/upload", {
      method: "POST",
      body: formData
    });

    const documentId = result.document?.id;

    if (!documentId) {
      throw new Error("The server did not return a document ID.");
    }

    showStatus(`${file.name} uploaded. Processing document...`);

    // Automatically process uploaded document
    await apiRequest(
      `/documents/${encodeURIComponent(documentId)}/process`,
      {
        method: "POST"
      }
    );

    await loadLibrary();

    showStatus(`${file.name} uploaded and processed successfully.`);

  } catch (error) {
    console.error("Library upload error:", error);

    showError(`Could not upload ${file.name}: ${error.message}`);

    await loadLibrary();

  } finally {
    setUploadBusy(false);

    if (ui.uploadInput) {
      ui.uploadInput.value = "";
    }
  }
}

// ========================================
// UPLOAD BUTTON STATE
// ========================================

function setUploadBusy(busy) {
  if (!ui.uploadButton) return;

  ui.uploadButton.disabled = busy;

  ui.uploadButton.textContent = busy
    ? "Uploading..."
    : "+ Upload Document";
}

// ========================================
// LOAD LIBRARY
// ========================================

async function loadLibrary() {
  if (!ui.list) return;

  showError("");
  showStatus("Loading your documents...");

  try {
    const [documents, folders] = await Promise.all([
      apiRequest("/documents"),
      apiRequest("/folders")
    ]);

    if (!Array.isArray(documents)) {
      throw new Error("Unexpected documents response.");
    }

    updateSummary(documents);

    const folderNames = new Map(
      (Array.isArray(folders) ? folders : []).map(folder => [
        String(folder.id),
        folder.name
      ])
    );

    renderDocuments(documents, folderNames);

    showStatus(
      `Showing ${documents.length} ${
        documents.length === 1 ? "document" : "documents"
      }.`
    );

  } catch (error) {
    console.error("Library error:", error);

    showError(error.message || "Unable to load documents.");

    ui.list.replaceChildren(
      createMessage("We couldn't load your documents. Please try again.")
    );

    showStatus("");
  }
}

// ========================================
// LIBRARY STATISTICS
// ========================================

function updateSummary(documents) {
  const completed = documents.filter(
    doc => doc.processing_status === "completed"
  ).length;

  const pending = documents.filter(
    doc => ["pending", "processing"].includes(doc.processing_status)
  ).length;

  if (ui.total) {
    ui.total.textContent = documents.length;
  }

  if (ui.processed) {
    ui.processed.textContent = completed;
  }

  if (ui.pending) {
    ui.pending.textContent = pending;
  }
}

// ========================================
// RENDER DOCUMENTS
// ========================================

function renderDocuments(documents, folderNames) {
  ui.list.replaceChildren();

  if (!documents.length) {
    ui.list.append(
      createMessage(
        "Your library is empty. Upload your first learning document here."
      )
    );

    return;
  }

  const container = document.createElement("div");
  container.className = "library-document-list";

  documents.forEach(doc => {
    const card = document.createElement("article");
    card.className = "library-document";

    const icon = document.createElement("div");
    icon.className = "library-document-icon";
    icon.textContent = getFileLabel(doc.file_type);

    const details = document.createElement("div");
    details.className = "library-document-details";

    const title = document.createElement("h3");
    title.className = "library-document-title";

    title.textContent =
      doc.original_filename ||
      doc.title ||
      "Untitled document";

    const metadata = document.createElement("p");
    metadata.className = "library-document-meta";

    const folder = doc.folder_id
      ? folderNames.get(String(doc.folder_id))
      : null;

    metadata.textContent = [
      String(doc.file_type || "FILE").toUpperCase(),
      formatSize(doc.file_size),
      formatDate(doc.created_at),
      folder
    ].filter(Boolean).join(" · ");

    details.append(title, metadata);

    const actions = document.createElement("div");
    actions.className = "library-document-actions";

    const status = document.createElement("span");

    status.className =
      `library-document-status ${statusClass(doc.processing_status)}`;

    status.textContent = statusLabel(doc.processing_status);

    actions.append(status);

    // Open Course Studio only when processing succeeds
    if (doc.processing_status === "completed") {
      const openButton = document.createElement("a");

      openButton.className =
        "btn secondary library-open-course";

      openButton.href =
        `./study.html?document=${encodeURIComponent(doc.id)}`;

      openButton.textContent = "Open Course Studio";

      actions.append(openButton);
    }

    card.append(icon, details, actions);

    container.append(card);
  });

  ui.list.append(container);
}

// ========================================
// HELPERS
// ========================================

function createMessage(message) {
  const element = document.createElement("p");

  element.className = "muted library-empty";
  element.textContent = message;

  return element;
}

function getFileLabel(type) {
  const labels = {
    pdf: "PDF",
    docx: "DOC",
    txt: "TXT",
    pptx: "PPT"
  };

  return labels[String(type || "").toLowerCase()] || "FILE";
}

function statusClass(status) {
  const values = {
    completed: "is-completed",
    processing: "is-processing",
    pending: "is-pending",
    failed: "is-failed"
  };

  return values[String(status || "").toLowerCase()] || "is-unknown";
}

function statusLabel(status) {
  const values = {
    completed: "Ready",
    processing: "Processing",
    pending: "Waiting",
    failed: "Failed"
  };

  return values[String(status || "").toLowerCase()] || "Unknown";
}

function formatSize(bytes) {
  const size = Number(bytes);

  if (!Number.isFinite(size) || size < 0) return "";

  if (size < 1024) return `${size} B`;

  if (size < 1048576) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / 1048576).toFixed(1)} MB`;
}

function formatDate(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function showStatus(message) {
  if (ui.status) {
    ui.status.textContent = message;
  }
}

function showError(message) {
  if (ui.error) {
    ui.error.textContent = message;
  }
}

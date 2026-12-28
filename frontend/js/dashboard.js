
import { requireSession } from "./auth.js";
import { apiRequest } from "./api.js";

const session = await requireSession();

if (session) {
  const name =
    session.user.user_metadata?.full_name ||
    session.user.email?.split("@")[0] ||
    "Learner";

  document.querySelector("[data-welcome]").textContent =
    `Welcome back, ${name}`;

  document.querySelector("[data-email]").textContent =
    session.user.email || "";

  try {
    const [profileData, folders] = await Promise.all([
      apiRequest("/profile"),
      apiRequest("/folders")
    ]);

    const profileName = profileData.profile?.full_name;

    if (profileName) {
      document.querySelector("[data-welcome]").textContent =
        `Welcome back, ${profileName}`;
    }

    renderFolders(folders);

  } catch (error) {
    document.querySelector("[data-dashboard-error]").textContent =
      error.message;
  }
}

// RENDER FOLDERS
function renderFolders(folders) {
  const list = document.querySelector("[data-folder-list]");

  list.replaceChildren();

  if (!folders.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent =
      "Your library is ready. Create your first folder to organize learning materials.";

    list.append(empty);
    return;
  }

  folders.forEach(folder => {
    const item = document.createElement("div");
    item.className = "folder-row";

    const title = document.createElement("span");
    title.textContent = folder.name;

    const date = document.createElement("small");
    date.textContent =
      new Date(folder.created_at).toLocaleDateString();

    item.append(title, date);
    list.append(item);
  });
}

// CREATE FOLDER
document.querySelector("[data-folder-form]")?.addEventListener(
  "submit",
  async event => {
    event.preventDefault();

    const input = event.currentTarget.elements.folderName;
    const button = event.currentTarget.querySelector("button");
    const status = document.querySelector("[data-folder-status]");

    const name = input.value.trim();

    if (!name) return;

    button.disabled = true;
    status.textContent = "Creating folder...";

    try {
      await apiRequest("/folders", {
        method: "POST",
        body: JSON.stringify({ name })
      });

      input.value = "";
      status.textContent = "Folder created successfully.";

      renderFolders(await apiRequest("/folders"));

    } catch (error) {
      status.textContent = error.message;

    } finally {
      button.disabled = false;
    }
  }
);

// DOCUMENT UPLOAD
const uploadInput = document.querySelector("#document-upload");
const uploadButton = document.querySelector("[data-upload-trigger]");
const uploadStatus = document.querySelector("[data-upload-status]");

uploadButton?.addEventListener("click", () => {
  uploadInput?.click();
});

uploadInput?.addEventListener("change", async () => {
  const file = uploadInput.files?.[0];

  if (!file) return;

  const allowedExtensions = [".pdf", ".docx", ".txt", ".pptx"];

  const extension = file.name
    .slice(file.name.lastIndexOf("."))
    .toLowerCase();

  if (!allowedExtensions.includes(extension)) {
    uploadStatus.textContent =
      "Unsupported file type. Upload PDF, DOCX, TXT or PPTX.";

    uploadInput.value = "";
    return;
  }

  const maxSize = 25 * 1024 * 1024;

  if (file.size > maxSize) {
    uploadStatus.textContent =
      "File is too large. Maximum upload size is 25 MB.";

    uploadInput.value = "";
    return;
  }

  const formData = new FormData();
  formData.append("file", file);

  uploadButton.disabled = true;
  uploadStatus.textContent = `Uploading ${file.name}...`;

  let uploadedDocument;

  try {
    // UPLOAD DOCUMENT
    const result = await apiRequest("/documents/upload", {
      method: "POST",
      body: formData
    });

    uploadedDocument = result.document;

    if (!uploadedDocument?.id) {
      throw new Error(
        "Upload succeeded, but the document ID was not returned."
      );
    }

    uploadStatus.textContent =
      `${file.name} uploaded. Preparing document processing...`;

  } catch (error) {
    uploadStatus.textContent =
      `Upload failed: ${error.message}`;

    console.error("Document upload error:", error);

    uploadButton.disabled = false;
    uploadInput.value = "";
    return;
  }

  try {
    // PROCESS DOCUMENT
    uploadStatus.textContent =
      `Reading ${file.name}...`;

    await apiRequest(
      `/documents/${encodeURIComponent(uploadedDocument.id)}/process`,
      {
        method: "POST"
      }
    );

    // CLEAN SUCCESS MESSAGE
    uploadStatus.textContent =
      `${file.name} uploaded and processed successfully.`;

  } catch (error) {
    uploadStatus.textContent =
      `${file.name} was uploaded, but processing failed: ${error.message}`;

    console.error("Document processing error:", error);

  } finally {
    uploadButton.disabled = false;
    uploadInput.value = "";
  }
});

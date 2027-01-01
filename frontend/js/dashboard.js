import { requireSession } from "./auth.js";
import { apiRequest } from "./api.js";

const session = await requireSession();

if (!session) {
  // requireSession redirects unauthenticated users.
  throw new Error("Authentication required.");
}

const welcomeElement = document.querySelector("[data-welcome]");
const emailElement = document.querySelector("[data-email]");
const errorElement = document.querySelector("[data-dashboard-error]");

const uploadInput = document.querySelector("#document-upload");
const uploadButton = document.querySelector("[data-upload-trigger]");
const uploadStatus = document.querySelector("[data-upload-status]");

const folderForm = document.querySelector("[data-folder-form]");
const folderStatus = document.querySelector("[data-folder-status]");
const folderList = document.querySelector("[data-folder-list]");

// USER INFORMATION
const displayName =
  session.user.user_metadata?.full_name ||
  session.user.email?.split("@")[0] ||
  "Learner";

welcomeElement.textContent = `Welcome back, ${displayName}`;
emailElement.textContent = session.user.email || "";

// LOAD DASHBOARD DATA
async function loadDashboard() {
  try {
    const [profileData, folders] = await Promise.all([
      apiRequest("/profile"),
      apiRequest("/folders")
    ]);

    const profileName = profileData.profile?.full_name;

    if (profileName) {
      welcomeElement.textContent = `Welcome back, ${profileName}`;
    }

    renderFolders(folders);

  } catch (error) {
    errorElement.textContent =
      `Unable to load your dashboard: ${error.message}`;
  }
}

// DISPLAY FOLDERS
function renderFolders(folders) {
  folderList.replaceChildren();

  if (!Array.isArray(folders) || folders.length === 0) {
    const emptyMessage = document.createElement("p");

    emptyMessage.className = "muted";
    emptyMessage.textContent =
      "You haven't created any folders yet. Create one to organize your learning materials.";

    folderList.appendChild(emptyMessage);
    return;
  }

  folders.forEach(folder => {
    const item = document.createElement("div");
    item.className = "folder-row";

    const name = document.createElement("span");
    name.textContent = folder.name;

    const date = document.createElement("small");
    date.textContent = folder.created_at
      ? new Date(folder.created_at).toLocaleDateString()
      : "";

    item.append(name, date);
    folderList.appendChild(item);
  });
}

// CREATE FOLDER
folderForm?.addEventListener("submit", async event => {
  event.preventDefault();

  const input = folderForm.elements.folderName;
  const button = folderForm.querySelector("button");
  const name = input.value.trim();

  if (!name) return;

  button.disabled = true;
  folderStatus.textContent = "Creating folder...";
  errorElement.textContent = "";

  try {
    await apiRequest("/folders", {
      method: "POST",
      body: JSON.stringify({ name })
    });

    input.value = "";
    folderStatus.textContent = "Folder created successfully.";

    const folders = await apiRequest("/folders");
    renderFolders(folders);

  } catch (error) {
    folderStatus.textContent = "";
    errorElement.textContent =
      `Could not create folder: ${error.message}`;

  } finally {
    button.disabled = false;
  }
});

// OPEN FILE PICKER
uploadButton?.addEventListener("click", () => {
  uploadInput.click();
});

// UPLOAD AND PROCESS DOCUMENT AUTOMATICALLY
uploadInput?.addEventListener("change", async () => {
  const file = uploadInput.files?.[0];

  if (!file) return;

  const allowedExtensions = [
    ".pdf",
    ".docx",
    ".txt",
    ".pptx"
  ];

  const extension = file.name
    .slice(file.name.lastIndexOf("."))
    .toLowerCase();

  if (!allowedExtensions.includes(extension)) {
    uploadStatus.textContent =
      "Unsupported file type. Please select PDF, DOCX, TXT or PPTX.";

    uploadInput.value = "";
    return;
  }

  const maxSize = 25 * 1024 * 1024;

  if (file.size > maxSize) {
    uploadStatus.textContent =
      "This file is too large. The maximum size is 25 MB.";

    uploadInput.value = "";
    return;
  }

  const formData = new FormData();
  formData.append("file", file);

  uploadButton.disabled = true;
  uploadButton.textContent = "Uploading...";
  uploadStatus.textContent = `Uploading ${file.name}...`;

  errorElement.textContent = "";

  try {
    // STEP 1: UPLOAD
    const result = await apiRequest("/documents/upload", {
      method: "POST",
      body: formData
    });

    const document = result.document;

    if (!document?.id) {
      throw new Error(
        "The server did not return the uploaded document ID."
      );
    }

    // STEP 2: PROCESS
    uploadStatus.textContent =
      `${file.name} uploaded. Preparing it for learning...`;

    await apiRequest(
      `/documents/${encodeURIComponent(document.id)}/process`,
      { method: "POST" }
    );

   uploadStatus.textContent =
  `${file.name} has been uploaded and processed successfully.`;

window.location.href =
  `./study.html?document=${encodeURIComponent(document.id)}`;

  } catch (error) {
    uploadStatus.textContent =
      `Could not complete ${file.name}: ${error.message}`;

    console.error("Document upload or processing error:", error);

  } finally {
    uploadButton.disabled = false;
    uploadButton.textContent = "Upload document";
    uploadInput.value = "";
  }
});


loadDashboard();

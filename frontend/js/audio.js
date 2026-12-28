
import { requireSession } from "./auth.js";

const session = await requireSession();
if (!session?.user) throw new Error("Authentication required.");

const $ = (selector) => document.querySelector(selector);

const titleInput = $("#audio-title");
const textInput = $("#audio-text");
const voiceSelect = $("#audio-voice");
const speedSelect = $("#audio-speed");

const playButton = $("[data-audio-play]");
const pauseButton = $("[data-audio-pause]");
const stopButton = $("[data-audio-stop]");

const progressBar = $("[data-audio-progress]");
const positionLabel = $("[data-audio-position]");
const durationLabel = $("[data-audio-duration]");
const trackTitle = $("[data-track-title]");
const trackSubtitle = $("[data-track-subtitle]");
const statusElement = $("[data-audio-status]");
const characterCount = $("[data-character-count]");
const historyElement = $("[data-audio-history]");

const storageKey = `byte-audio-history-${session.user.id}`;

const speech = window.speechSynthesis;

let voices = [];
let chunks = [];
let currentChunk = 0;
let currentUtterance = null;
let isPlaying = false;
let isPaused = false;
let hasStarted = false;
let currentTitle = "";

function setStatus(message, type = "") {
  statusElement.textContent = message;
  statusElement.dataset.type = type;
}

function updateProgress(percent) {
  const value = Math.max(0, Math.min(100, percent));
  progressBar.style.width = `${value}%`;
  positionLabel.textContent = `${Math.round(value)}%`;
}

function loadVoices() {
  if (!("speechSynthesis" in window)) {
    voiceSelect.innerHTML = "<option value=''>Not supported</option>";
    setStatus("Your browser does not support speech playback. Try a recent version of Chrome or Edge.", "error");
    playButton.disabled = true;
    return;
  }

  voices = speech.getVoices();

  voiceSelect.replaceChildren();

  if (!voices.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "Default device voice";
    voiceSelect.append(option);
    return;
  }

  voices.forEach((voice, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = `${voice.name} (${voice.lang})${voice.default ? " — Default" : ""}`;
    voiceSelect.append(option);
  });

  const preferred = voices.findIndex(voice =>
    voice.lang.toLowerCase().startsWith("en")
  );

  if (preferred >= 0) {
    voiceSelect.value = String(preferred);
  }
}

function splitText(text, maxLength = 1700) {
  const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text];
  const result = [];
  let current = "";

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;

    if ((current + " " + trimmed).trim().length <= maxLength) {
      current = (current + " " + trimmed).trim();
      continue;
    }

    if (current) result.push(current);

    if (trimmed.length <= maxLength) {
      current = trimmed;
      continue;
    }

    // Split unusually long sentences without dropping words.
    let remaining = trimmed;

    while (remaining.length > maxLength) {
      let splitAt = remaining.lastIndexOf(" ", maxLength);

      if (splitAt < 1) splitAt = maxLength;

      result.push(remaining.slice(0, splitAt).trim());
      remaining = remaining.slice(splitAt).trim();
    }

    current = remaining;
  }

  if (current) result.push(current);

  return result;
}

function getSelectedVoice() {
  const index = Number(voiceSelect.value);
  return Number.isInteger(index) ? voices[index] || null : null;
}

function updateControls() {
  playButton.disabled = !textInput.value.trim() && !isPlaying && !isPaused;
  pauseButton.disabled = !isPlaying && !isPaused;
  stopButton.disabled = !hasStarted;
}

function getHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveHistory(title, text) {
  const history = getHistory();

  history.unshift({
    title,
    preview: text.slice(0, 120),
    characters: text.length,
    date: new Date().toISOString()
  });

  try {
    localStorage.setItem(storageKey, JSON.stringify(history.slice(0, 15)));
  } catch (error) {
    console.warn("Could not save audio history:", error);
  }

  renderHistory();
}

function renderHistory() {
  const history = getHistory();
  historyElement.replaceChildren();

  if (!history.length) {
    const empty = document.createElement("p");
    empty.className = "audio-history-empty";
    empty.textContent = "No audio lessons yet. Create your first lesson above.";
    historyElement.append(empty);
    return;
  }

  history.forEach(item => {
    const row = document.createElement("div");
    row.className = "audio-history-item";

    const details = document.createElement("div");
    const heading = document.createElement("strong");
    const meta = document.createElement("small");

    heading.textContent = item.title;
    meta.textContent = `${item.characters} characters · ${new Date(item.date).toLocaleDateString()}`;

    details.append(heading, meta);

    const button = document.createElement("button");
    button.type = "button";
    button.className = "audio-secondary";
    button.textContent = "Listen again";

    button.addEventListener("click", () => {
      titleInput.value = item.title;
      textInput.value = item.preview;
      updateCharacterCount();

      setStatus("Only the saved preview is available here. Paste the full lesson again to listen to all of it.");
      textInput.focus();
    });

    row.append(details, button);
    historyElement.append(row);
  });
}

function updateCharacterCount() {
  characterCount.textContent = `${textInput.value.length.toLocaleString()} / 12,000`;
  updateControls();
}

function finishPlayback() {
  isPlaying = false;
  isPaused = false;
  hasStarted = false;
  currentUtterance = null;
  currentChunk = 0;
  chunks = [];

  playButton.textContent = "▶";
  playButton.setAttribute("aria-label", "Play audio");
  updateProgress(100);
  durationLabel.textContent = "Completed";
  updateControls();
}

function playChunk() {
  if (!isPlaying || currentChunk >= chunks.length) {
    finishPlayback();
    setStatus("Audio lesson completed. Nice work!", "success");
    return;
  }

  const utterance = new SpeechSynthesisUtterance(chunks[currentChunk]);
  currentUtterance = utterance;

  const selectedVoice = getSelectedVoice();
  if (selectedVoice) utterance.voice = selectedVoice;

  utterance.rate = Number(speedSelect.value) || 1;

  const totalCharacters = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const completedCharacters = chunks
    .slice(0, currentChunk)
    .reduce((sum, chunk) => sum + chunk.length, 0);

  utterance.onboundary = (event) => {
    if (event.name !== "word") return;

    const progress = completedCharacters + event.charIndex;
    updateProgress((progress / totalCharacters) * 100);
  };

  utterance.onend = () => {
    if (currentUtterance !== utterance) return;

    currentChunk += 1;
    playChunk();
  };

  utterance.onerror = (event) => {
    if (currentUtterance !== utterance) return;
    if (event.error === "canceled" || event.error === "interrupted") return;

    isPlaying = false;
    isPaused = false;
    hasStarted = false;
    updateControls();

    setStatus("Playback stopped unexpectedly. Try starting the lesson again.", "error");
  };

  speech.speak(utterance);
}

function startPlayback() {
  const text = textInput.value.trim();

  if (!text) {
    setStatus("Add some study material before playing.", "error");
    textInput.focus();
    return;
  }

  if (!("speechSynthesis" in window)) {
    setStatus("Speech playback is not supported by this browser.", "error");
    return;
  }

  speech.cancel();

  chunks = splitText(text);
  currentChunk = 0;
  currentTitle = titleInput.value.trim() || "Untitled audio lesson";

  trackTitle.textContent = currentTitle;
  trackSubtitle.textContent = `${text.length.toLocaleString()} characters · Browser voice`;

  updateProgress(0);
  durationLabel.textContent = "Playing";

  isPlaying = true;
  isPaused = false;
  hasStarted = true;

  playButton.textContent = "▶";
  playButton.setAttribute("aria-label", "Restart audio");

  saveHistory(currentTitle, text);
  updateControls();
  setStatus("Playing your study material...", "success");

  playChunk();
}

function pausePlayback() {
  if (!hasStarted) return;

  if (isPlaying) {
    speech.pause();
    isPlaying = false;
    isPaused = true;
    playButton.textContent = "▶";
    durationLabel.textContent = "Paused";
    setStatus("Playback paused.");
  } else if (isPaused) {
    speech.resume();
    isPlaying = true;
    isPaused = false;
    playButton.textContent = "▶";
    durationLabel.textContent = "Playing";
    setStatus("Playback resumed.", "success");
  }

  updateControls();
}

function stopPlayback() {
  speech.cancel();

  isPlaying = false;
  isPaused = false;
  hasStarted = false;
  currentUtterance = null;
  currentChunk = 0;
  chunks = [];

  playButton.textContent = "▶";
  durationLabel.textContent = "Stopped";

  updateProgress(0);
  updateControls();
  setStatus("Playback stopped.");
}

playButton.addEventListener("click", () => {
  if (isPaused) {
    speech.resume();
    isPlaying = true;
    isPaused = false;
    durationLabel.textContent = "Playing";
    setStatus("Playback resumed.", "success");
    updateControls();
    return;
  }

  startPlayback();
});

pauseButton.addEventListener("click", pausePlayback);
stopButton.addEventListener("click", stopPlayback);

textInput.addEventListener("input", updateCharacterCount);

speedSelect.addEventListener("change", () => {
  if (!hasStarted) return;

  setStatus("Speed updated. Restart playback to apply the new speed.");
});

voiceSelect.addEventListener("change", () => {
  if (!hasStarted) return;

  setStatus("Voice updated. Restart playback to apply the new voice.");
});

if ("speechSynthesis" in window) {
  loadVoices();
  speech.onvoiceschanged = loadVoices;
} else {
  loadVoices();
}

renderHistory();
updateCharacterCount();
updateControls();

console.log("BYTE AI Audio Learning initialised.");

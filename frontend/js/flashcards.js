
import { requireSession } from "./auth.js";
import { apiRequest } from "./api.js";

const session = await requireSession();

if (!session) {
  throw new Error("Authentication required.");
}

const STORAGE_KEY = `byte-flashcards-${session.user.id}`;

const $ = (selector) => document.querySelector(selector);

const elements = {
  aiPanel: $("[data-ai-panel]"),
  manualPanel: $("[data-manual-panel]"),
  aiForm: $("[data-ai-form]"),
  manualForm: $("[data-manual-form]"),
  aiStatus: $("[data-ai-status]"),
  manualStatus: $("[data-manual-status]"),
  deckList: $("[data-deck-list]"),
  deckSearch: $("[data-deck-search]"),
  totalCards: $("[data-total-cards]"),
  studyPanel: $("[data-study-panel]"),
  studyTitle: $("[data-study-title]"),
  studyProgress: $("[data-study-progress]"),
  cardSide: $("[data-card-side]"),
  cardText: $("[data-card-text]"),
  progressBar: $("[data-progress-bar]")
};

let decks = loadDecks();
let activeDeck = null;
let currentCardIndex = 0;
let isFlipped = false;

function loadDecks() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveDecks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(decks));
}

function createId() {
  return crypto.randomUUID();
}

function setStatus(element, message, type = "") {
  if (!element) return;
  element.textContent = message;
  element.dataset.type = type;
}

function getOrCreateDeck(title, source) {
  const cleanTitle = title.trim();

  let deck = decks.find(
    item => item.title.toLowerCase() === cleanTitle.toLowerCase()
  );

  if (!deck) {
    deck = {
      id: createId(),
      title: cleanTitle,
      source,
      createdAt: new Date().toISOString(),
      cards: []
    };

    decks.unshift(deck);
  }

  return deck;
}

function addCards(title, cards, source) {
  const deck = getOrCreateDeck(title, source);

  cards.forEach(card => {
    deck.cards.push({
      id: createId(),
      question: card.question.trim(),
      answer: card.answer.trim(),
      known: false
    });
  });

  saveDecks();
  renderDecks();
}

function showPanel(panel) {
  elements.aiPanel.hidden = panel !== "ai";
  elements.manualPanel.hidden = panel !== "manual";

  if (panel === "ai") {
    elements.aiForm?.querySelector("input")?.focus();
  } else {
    elements.manualForm?.querySelector("input")?.focus();
  }

  elements.aiPanel.scrollIntoView({ behavior: "smooth", block: "center" });
}

function renderDecks() {
  const query = elements.deckSearch.value.trim().toLowerCase();

  const filtered = decks.filter(deck =>
    deck.title.toLowerCase().includes(query)
  );

  elements.totalCards.textContent = decks.reduce(
    (total, deck) => total + deck.cards.length,
    0
  );

  elements.deckList.replaceChildren();

  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "flashcards-empty";

    const heading = document.createElement("h3");
    heading.textContent = decks.length ? "No matching decks" : "No flashcards yet";

    const paragraph = document.createElement("p");
    paragraph.textContent = decks.length
      ? "Try another search."
      : "Create your first deck using Automatic or Manual creation.";

    empty.append(heading, paragraph);
    elements.deckList.append(empty);
    return;
  }

  filtered.forEach(deck => {
    const known = deck.cards.filter(card => card.known).length;

    const article = document.createElement("article");
    article.className = "flashcard-deck";

    const title = document.createElement("h3");
    title.textContent = deck.title;

    const source = document.createElement("span");
    source.className = "deck-source";
    source.textContent = deck.source === "ai" ? "AI GENERATED" : "MANUAL";

    const count = document.createElement("p");
    count.textContent = `${deck.cards.length} cards`;

    const progress = document.createElement("p");
    progress.textContent = `${known} of ${deck.cards.length} mastered`;

    const actions = document.createElement("div");
    actions.className = "deck-actions";

    const studyButton = document.createElement("button");
    studyButton.type = "button";
    studyButton.className = "btn primary";
    studyButton.textContent = "Study deck";
    studyButton.addEventListener("click", () => startStudy(deck.id));

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "btn secondary";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => deleteDeck(deck.id));

    actions.append(studyButton, deleteButton);
    article.append(title, source, count, progress, actions);
    elements.deckList.append(article);
  });
}

function deleteDeck(deckId) {
  const confirmed = window.confirm("Delete this flashcard deck?");
  if (!confirmed) return;

  decks = decks.filter(deck => deck.id !== deckId);
  saveDecks();

  if (activeDeck?.id === deckId) {
    closeStudy();
  }

  renderDecks();
}

function extractJSON(text) {
  const cleaned = text
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  const start = cleaned.indexOf("[");
  const end = cleaned.lastIndexOf("]");

  if (start === -1 || end === -1) {
    throw new Error("BYTE AI did not return a valid flashcard list. Please try again.");
  }

  return JSON.parse(cleaned.slice(start, end + 1));
}

// AUTOMATIC AI CREATION

elements.aiForm.addEventListener("submit", async event => {
  event.preventDefault();

  const form = new FormData(elements.aiForm);

  const title = String(form.get("title") || "").trim();
  const topic = String(form.get("topic") || "").trim();
  const count = Number(form.get("count"));
  const difficulty = String(form.get("difficulty"));

  if (!title || !topic) return;

  const submitButton = $("[data-ai-submit]");
  submitButton.disabled = true;
  submitButton.textContent = "BYTE AI is creating your cards...";

  setStatus(elements.aiStatus, "Generating your flashcards. This may take a moment.");

  try {
    const prompt = `
Create exactly ${count} educational flashcards about:

${topic}

Difficulty: ${difficulty}

Requirements:
- Questions must test understanding, not just memorisation.
- Answers must be accurate, clear and useful.
- Keep each answer concise but informative.
- Avoid duplicate questions.
- Use the supplied topic as the main source.
- Return ONLY a valid JSON array.
- Do not include Markdown or explanations outside the JSON.

Use this exact structure:
[
  {
    "question": "Question here",
    "answer": "Answer here"
  }
]
`;

    const result = await apiRequest("/ai/generate", {
      method: "POST",
      body: JSON.stringify({
        task: "flashcards",
        prompt,
        system_prompt: "You are BYTE AI, an educational flashcard generator. Return only valid JSON containing question and answer pairs.",
        temperature: 0.5,
        max_tokens: 4096
      })
    });

    const cards = extractJSON(result.text);

    if (!Array.isArray(cards) || cards.length === 0) {
      throw new Error("No flashcards were generated.");
    }

    const validCards = cards.filter(card =>
      typeof card.question === "string" &&
      typeof card.answer === "string" &&
      card.question.trim() &&
      card.answer.trim()
    );

    if (!validCards.length) {
      throw new Error("BYTE AI returned invalid flashcard data.");
    }

    addCards(title, validCards, "ai");

    elements.aiForm.reset();
    setStatus(
      elements.aiStatus,
      `${validCards.length} flashcards created successfully.`,
      "success"
    );
  } catch (error) {
    console.error("Flashcard generation error:", error);
    setStatus(
      elements.aiStatus,
      error.message || "Could not generate flashcards. Please try again.",
      "error"
    );
  } finally {
    submitButton.disabled = false;
    submitButton.innerHTML = "<span>✧</span> Generate flashcards";
  }
});

// MANUAL CREATION

elements.manualForm.addEventListener("submit", event => {
  event.preventDefault();

  const form = new FormData(elements.manualForm);

  const title = String(form.get("title") || "").trim();
  const question = String(form.get("question") || "").trim();
  const answer = String(form.get("answer") || "").trim();

  if (!title || !question || !answer) return;

  addCards(title, [{ question, answer }], "manual");

  elements.manualForm.reset();

  setStatus(
    elements.manualStatus,
    "Flashcard saved successfully.",
    "success"
  );
});

// STUDY SESSION

function startStudy(deckId) {
  activeDeck = decks.find(deck => deck.id === deckId);

  if (!activeDeck || !activeDeck.cards.length) return;

  currentCardIndex = 0;
  isFlipped = false;

  elements.studyPanel.hidden = false;
  renderStudyCard();

  elements.studyPanel.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

function renderStudyCard() {
  if (!activeDeck) return;

  const card = activeDeck.cards[currentCardIndex];

  if (!card) return;

  isFlipped = false;

  elements.studyTitle.textContent = activeDeck.title;
  elements.cardSide.textContent = "QUESTION";
  elements.cardText.textContent = card.question;
  elements.studyProgress.textContent =
    `Card ${currentCardIndex + 1} of ${activeDeck.cards.length}`;

  elements.progressBar.style.width =
    `${((currentCardIndex + 1) / activeDeck.cards.length) * 100}%`;

  const flipHint = $(".flashcard-flip-hint");
  if (flipHint) flipHint.textContent = "Click to reveal answer";
}

function flipCard() {
  if (!activeDeck) return;

  const card = activeDeck.cards[currentCardIndex];
  isFlipped = !isFlipped;

  elements.cardSide.textContent = isFlipped ? "ANSWER" : "QUESTION";
  elements.cardText.textContent = isFlipped ? card.answer : card.question;

  const flipHint = $(".flashcard-flip-hint");
  if (flipHint) {
    flipHint.textContent = isFlipped
      ? "Click to see question"
      : "Click to reveal answer";
  }
}

function moveCard(direction) {
  if (!activeDeck) return;

  const next = currentCardIndex + direction;

  if (next < 0 || next >= activeDeck.cards.length) return;

  currentCardIndex = next;
  renderStudyCard();
}

function markCard(known) {
  if (!activeDeck) return;

  activeDeck.cards[currentCardIndex].known = known;
  saveDecks();
  renderDecks();

  if (currentCardIndex < activeDeck.cards.length - 1) {
    currentCardIndex++;
    renderStudyCard();
  } else {
    elements.cardSide.textContent = "SESSION COMPLETE";
    elements.cardText.textContent = "You've reached the end of this deck.";
    elements.studyProgress.textContent = "Study session completed";
    elements.progressBar.style.width = "100%";
    isFlipped = false;
  }
}

function closeStudy() {
  activeDeck = null;
  elements.studyPanel.hidden = true;
}

// EVENT LISTENERS

$("[data-open-ai]").addEventListener("click", () => showPanel("ai"));
$("[data-open-manual]").addEventListener("click", () => showPanel("manual"));

document.querySelectorAll("[data-close-panel]").forEach(button => {
  button.addEventListener("click", () => {
    elements.aiPanel.hidden = true;
    elements.manualPanel.hidden = true;
  });
});

$("[data-flip-card]").addEventListener("click", flipCard);
$("[data-previous-card]").addEventListener("click", () => moveCard(-1));
$("[data-next-card]").addEventListener("click", () => moveCard(1));
$("[data-mark-known]").addEventListener("click", () => markCard(true));
$("[data-mark-unknown]").addEventListener("click", () => markCard(false));
$("[data-exit-study]").addEventListener("click", closeStudy);

elements.deckSearch.addEventListener("input", renderDecks);

renderDecks();

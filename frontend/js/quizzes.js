
import { requireSession } from "./auth.js";
import { apiRequest } from "./api.js";

const session = await requireSession();
if (!session?.user) throw new Error("Authentication required.");

const $ = (selector) => document.querySelector(selector);

const form = $("[data-quiz-form]");
const topicInput = $("#quiz-topic");
const countInput = $("#quiz-count");
const difficultyInput = $("#quiz-difficulty");
const generateButton = $("[data-quiz-generate]");
const statusElement = $("[data-quiz-status]");

const workspace = $("[data-quiz-workspace]");
const questionArea = $("[data-quiz-question-area]");
const questionElement = $("[data-quiz-question]");
const optionsElement = $("[data-quiz-options]");
const explanationElement = $("[data-quiz-explanation]");
const nextButton = $("[data-quiz-next]");
const exitButton = $("[data-quiz-exit]");

const resultPanel = $("[data-quiz-result]");
const historyElement = $("[data-quiz-history]");

const storageKey = `byte-quizzes-${session.user.id}`;

let questions = [];
let currentIndex = 0;
let selectedAnswer = null;
let score = 0;
let checked = false;
let generating = false;

function setStatus(message, type = "") {
  statusElement.textContent = message;
  statusElement.dataset.type = type;
}

function escapeText(value) {
  return String(value ?? "");
}

function getHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveHistory(entry) {
  const history = getHistory();
  history.unshift(entry);

  try {
    localStorage.setItem(storageKey, JSON.stringify(history.slice(0, 20)));
  } catch (error) {
    console.warn("Quiz history could not be saved:", error);
  }

  renderHistory();
}

function renderHistory() {
  const history = getHistory();
  historyElement.replaceChildren();

  if (!history.length) {
    const empty = document.createElement("p");
    empty.className = "quiz-empty";
    empty.textContent = "No completed quizzes yet. Your results will show up here.";
    historyElement.append(empty);
    return;
  }

  history.forEach((item) => {
    const row = document.createElement("div");
    row.className = "quiz-history-item";

    const details = document.createElement("div");
    const title = document.createElement("strong");
    const meta = document.createElement("small");

    title.textContent = item.topic || "Untitled quiz";
    meta.textContent = `${item.difficulty || "General"} · ${item.total} questions · ${new Date(item.date).toLocaleDateString()}`;

    details.append(title, meta);

    const scoreLabel = document.createElement("span");
    scoreLabel.className = "quiz-history-score";
    scoreLabel.textContent = `${item.percentage}%`;

    row.append(details, scoreLabel);
    historyElement.append(row);
  });
}

function extractJson(text) {
  const raw = String(text || "").trim();

  try {
    return JSON.parse(raw);
  } catch {}

  const withoutFences = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  try {
    return JSON.parse(withoutFences);
  } catch {}

  const start = withoutFences.indexOf("[");
  const end = withoutFences.lastIndexOf("]");

  if (start !== -1 && end > start) {
    return JSON.parse(withoutFences.slice(start, end + 1));
  }

  throw new Error("BYTE AI returned a format I couldn't read. Please generate the quiz again.");
}

function normalizeQuestions(items) {
  if (!Array.isArray(items)) {
    throw new Error("The generated quiz did not contain a question list.");
  }

  const normalized = items.map((item) => {
    const question = String(item.question || item.prompt || "").trim();
    const rawOptions = item.options || item.choices || [];
    const options = Array.isArray(rawOptions)
      ? rawOptions.map(option => String(option).trim())
      : [];

    let answer = item.answer ?? item.correct_answer ?? item.correctAnswer ?? item.correct_option;

    if (typeof answer === "number") {
      answer = options[answer];
    }

    if (typeof answer === "string") {
      const letter = answer.trim().toUpperCase();
      if (/^[A-D]$/.test(letter)) {
        answer = options[letter.charCodeAt(0) - 65];
      }
    }

    answer = String(answer ?? "").trim();

    const explanation = String(item.explanation || item.reason || "").trim();

    if (!question || options.length < 2 || !answer || !options.includes(answer)) {
      return null;
    }

    return { question, options, answer, explanation };
  }).filter(Boolean);

  if (normalized.length < 2) {
    throw new Error("Not enough valid questions were generated. Please try again.");
  }

  return normalized;
}

async function generateQuiz(event) {
  event.preventDefault();
  if (generating) return;

  const topic = topicInput.value.trim();
  const count = Number(countInput.value);
  const difficulty = difficultyInput.value;

  if (!topic) {
    setStatus("Enter a topic first.", "error");
    return;
  }

  generating = true;
  generateButton.disabled = true;
  generateButton.textContent = "Generating your quiz...";
  setStatus("BYTE AI is preparing your questions. This may take a moment.");

  try {
    const result = await apiRequest("/ai/generate", {
      method: "POST",
      body: JSON.stringify({
        task: "quizzes",
        temperature: 0.4,
        max_tokens: 4096,
        system_prompt: `You are BYTE AI, an accurate educational assessment generator. Create fair, unambiguous multiple-choice questions. Return valid JSON only, with no Markdown fences or commentary.`,
        prompt: `Create exactly ${count} multiple-choice quiz questions about: ${topic}.

Difficulty: ${difficulty}.

Requirements:
- Each question must have exactly four answer options.
- Only one option must be correct.
- Include a clear explanation of the correct answer.
- Avoid duplicate questions.
- Match the requested difficulty.
- Do not ask questions that depend on information not provided or commonly established.

Return ONLY a valid JSON array in this exact structure:
[
  {
    "question": "Question text",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "answer": "Exact text of the correct option",
    "explanation": "Brief explanation of why this answer is correct."
  }
]`
      })
    });

    if (!result?.text) {
      throw new Error("BYTE AI returned an empty response.");
    }

    const parsed = extractJson(result.text);
    questions = normalizeQuestions(parsed);

    currentIndex = 0;
    score = 0;
    selectedAnswer = null;
    checked = false;

    workspace.classList.add("is-visible");
    questionArea.classList.remove("quiz-hidden");
    resultPanel.classList.add("quiz-hidden");

    renderQuestion();
    setStatus("Your quiz is ready. Good luck!", "success");

    workspace.scrollIntoView({ behavior: "smooth", block: "start" });

  } catch (error) {
    console.error("Quiz generation failed:", error);
    setStatus(error.message || "Could not generate your quiz. Try again.", "error");
  } finally {
    generating = false;
    generateButton.disabled = false;
    generateButton.textContent = "✦ Generate my quiz";
  }
}

function renderQuestion() {
  const item = questions[currentIndex];
  if (!item) return;

  selectedAnswer = null;
  checked = false;

  $("[data-quiz-topic-label]").textContent = topicInput.value.trim();
  $("[data-quiz-progress-label]").textContent =
    `Question ${currentIndex + 1} of ${questions.length}`;

  $("[data-quiz-progress]").style.width =
    `${(currentIndex / questions.length) * 100}%`;

  questionElement.textContent = item.question;
  optionsElement.replaceChildren();

  explanationElement.classList.remove("is-visible");
  explanationElement.replaceChildren();

  const letters = ["A", "B", "C", "D"];

  item.options.forEach((option, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "quiz-option";

    const letter = document.createElement("span");
    letter.className = "quiz-option-letter";
    letter.textContent = letters[index] || String(index + 1);

    const text = document.createElement("span");
    text.textContent = option;

    button.append(letter, text);

    button.addEventListener("click", () => {
      if (checked) return;

      selectedAnswer = option;

      optionsElement.querySelectorAll(".quiz-option").forEach((element) => {
        element.classList.remove("selected");
      });

      button.classList.add("selected");
      nextButton.disabled = false;
      nextButton.textContent = "Check answer";
    });

    optionsElement.append(button);
  });

  nextButton.disabled = true;
  nextButton.textContent = "Check answer";
}

function checkAnswer() {
  if (checked || selectedAnswer === null) return;

  checked = true;

  const item = questions[currentIndex];
  const isCorrect = selectedAnswer === item.answer;

  if (isCorrect) score += 1;

  optionsElement.querySelectorAll(".quiz-option").forEach((button, index) => {
    const option = item.options[index];

    button.disabled = true;

    if (option === item.answer) {
      button.classList.add("correct");
    } else if (option === selectedAnswer) {
      button.classList.add("incorrect");
    }
  });

  const heading = document.createElement("strong");
  heading.textContent = isCorrect ? "Correct answer" : "Not quite. Here's the correct answer.";

  const explanation = document.createElement("p");
  explanation.textContent = item.explanation || `The correct answer is: ${item.answer}`;

  explanationElement.replaceChildren(heading, explanation);
  explanationElement.classList.add("is-visible");

  nextButton.disabled = false;
  nextButton.textContent =
    currentIndex === questions.length - 1 ? "View my result" : "Next question";
}

function nextQuestion() {
  if (!checked) {
    checkAnswer();
    return;
  }

  if (currentIndex < questions.length - 1) {
    currentIndex += 1;
    renderQuestion();
    return;
  }

  showResult();
}

function showResult() {
  questionArea.classList.add("quiz-hidden");
  resultPanel.classList.remove("quiz-hidden");

  const total = questions.length;
  const wrong = total - score;
  const percentage = Math.round((score / total) * 100);

  $("[data-result-score]").textContent = `${percentage}%`;
  $("[data-result-correct]").textContent = score;
  $("[data-result-wrong]").textContent = wrong;
  $("[data-result-total]").textContent = total;

  let message = "Keep practising. Every attempt helps you improve.";
  if (percentage >= 80) message = "Excellent work. You've got a strong understanding of this topic.";
  else if (percentage >= 60) message = "Good progress. Review the explanations and keep going.";
  else if (percentage >= 40) message = "You're building your understanding. Revisit the topic and try again.";

  $("[data-result-message]").textContent = message;
  $("[data-quiz-progress]").style.width = "100%";

  saveHistory({
    topic: topicInput.value.trim(),
    difficulty: difficultyInput.value,
    total,
    correct: score,
    percentage,
    date: new Date().toISOString()
  });

  resultPanel.scrollIntoView({ behavior: "smooth", block: "center" });
}

function exitQuiz() {
  workspace.classList.remove("is-visible");
  questions = [];
  setStatus("Quiz closed. You can create another one whenever you're ready.");
}

function resetQuiz() {
  workspace.classList.remove("is-visible");
  questions = [];
  topicInput.focus();
  setStatus("Ready for your next quiz.");
  document.querySelector("[data-quiz-builder]").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

form.addEventListener("submit", generateQuiz);
nextButton.addEventListener("click", nextQuestion);
exitButton.addEventListener("click", exitQuiz);
$("[data-quiz-again]").addEventListener("click", resetQuiz);

renderHistory();

console.log("BYTE AI Quizzes initialised.");

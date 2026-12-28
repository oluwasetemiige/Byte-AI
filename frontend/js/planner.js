
import { requireSession } from "./auth.js";

const session = await requireSession();

if (!session?.user) {
  throw new Error("Please sign in to use your study planner.");
}

const userId = session.user.id;
const STORAGE_KEY = `byte-planner-${userId}`;

const form = document.getElementById("taskForm");
const taskList = document.getElementById("taskList");
const filter = document.getElementById("taskFilter");

const titleInput = document.getElementById("taskTitle");
const subjectInput = document.getElementById("taskSubject");
const descriptionInput = document.getElementById("taskDescription");
const deadlineInput = document.getElementById("taskDeadline");
const priorityInput = document.getElementById("taskPriority");

const totalTasks = document.getElementById("totalTasks");
const completedTasks = document.getElementById("completedTasks");
const pendingTasks = document.getElementById("pendingTasks");
const progressPercent = document.getElementById("progressPercent");
const progressFill = document.getElementById("progressFill");

let tasks = loadTasks();

function loadTasks() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    const parsed = saved ? JSON.parse(saved) : [];

    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error("Could not load study tasks:", error);
    return [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function formatDate(date) {
  if (!date) return "No deadline";

  const parsed = new Date(`${date}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) return "Invalid date";

  return parsed.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function getDeadlineLabel(date, completed) {
  if (!date) return "No deadline";

  if (completed) return `Due ${formatDate(date)}`;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const deadline = new Date(`${date}T00:00:00`);
  const difference = Math.ceil(
    (deadline.getTime() - today.getTime()) / 86400000
  );

  if (Number.isNaN(difference)) return "Invalid deadline";
  if (difference < 0) return `Overdue by ${Math.abs(difference)} day(s)`;
  if (difference === 0) return "Due today";
  if (difference === 1) return "Due tomorrow";

  return `Due in ${difference} days`;
}

function renderStats() {
  const total = tasks.length;
  const completed = tasks.filter(task => task.completed).length;
  const pending = total - completed;

  const percentage = total
    ? Math.round((completed / total) * 100)
    : 0;

  totalTasks.textContent = total;
  completedTasks.textContent = completed;
  pendingTasks.textContent = pending;

  progressPercent.textContent = `${percentage}%`;
  progressFill.style.width = `${percentage}%`;
}

function renderTasks() {
  const selectedFilter = filter.value;

  const filteredTasks = tasks.filter(task => {
    if (selectedFilter === "pending") return !task.completed;
    if (selectedFilter === "completed") return task.completed;
    return true;
  });

  renderStats();

  if (!filteredTasks.length) {
    const message = selectedFilter === "completed"
      ? "No completed tasks yet."
      : selectedFilter === "pending"
        ? "You're all caught up!"
        : "Your study plan starts here.";

    const description = selectedFilter === "all"
      ? "Add your first task to organise your learning."
      : "Tasks will appear here when they match this filter.";

    taskList.innerHTML = `
      <div class="empty-tasks">
        <strong>${message}</strong>
        <span>${description}</span>
      </div>
    `;

    return;
  }

  const sortedTasks = [...filteredTasks].sort((a, b) => {
    if (a.completed !== b.completed) {
      return Number(a.completed) - Number(b.completed);
    }

    const priorityOrder = { high: 0, medium: 1, low: 2 };
    const priorityDifference =
      (priorityOrder[a.priority] ?? 1) -
      (priorityOrder[b.priority] ?? 1);

    if (priorityDifference !== 0) return priorityDifference;

    if (!a.deadline) return 1;
    if (!b.deadline) return -1;

    return a.deadline.localeCompare(b.deadline);
  });

  taskList.innerHTML = sortedTasks.map(task => {
    const priority = ["low", "medium", "high"].includes(task.priority)
      ? task.priority
      : "medium";

    return `
      <article class="task-item ${task.completed ? "completed" : ""}">
        <input
          class="task-check"
          type="checkbox"
          data-action="toggle"
          data-id="${escapeHTML(task.id)}"
          ${task.completed ? "checked" : ""}
          aria-label="Mark ${escapeHTML(task.title)} as completed"
        >

        <div class="task-details">
          <div class="task-title">${escapeHTML(task.title)}</div>

          <div class="task-meta">
            ${task.subject
              ? `<span>${escapeHTML(task.subject)}</span>`
              : ""}
            <span>${escapeHTML(getDeadlineLabel(task.deadline, task.completed))}</span>
            <span class="task-tag priority-${priority}">
              ${priority.charAt(0).toUpperCase() + priority.slice(1)} priority
            </span>
          </div>

          ${task.description
            ? `<div class="task-description">${escapeHTML(task.description)}</div>`
            : ""}
        </div>

        <button
          class="task-delete"
          type="button"
          data-action="delete"
          data-id="${escapeHTML(task.id)}"
          aria-label="Delete ${escapeHTML(task.title)}"
          title="Delete task"
        >×</button>
      </article>
    `;
  }).join("");
}

form.addEventListener("submit", event => {
  event.preventDefault();

  const title = titleInput.value.trim();

  if (!title) {
    titleInput.focus();
    return;
  }

  const task = {
    id: crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    title,
    subject: subjectInput.value.trim(),
    description: descriptionInput.value.trim(),
    deadline: deadlineInput.value,
    priority: priorityInput.value,
    completed: false,
    createdAt: new Date().toISOString()
  };

  tasks.unshift(task);
  saveTasks();

  form.reset();
  priorityInput.value = "medium";

  renderTasks();
});

taskList.addEventListener("change", event => {
  const checkbox = event.target.closest('[data-action="toggle"]');

  if (!checkbox) return;

  const task = tasks.find(item => item.id === checkbox.dataset.id);

  if (!task) return;

 task.completed = checkbox.checked;
task.completedAt = task.completed
  ? new Date().toISOString()
  : null;

  saveTasks();
  renderTasks();
});

taskList.addEventListener("click", event => {
  const deleteButton = event.target.closest('[data-action="delete"]');

  if (!deleteButton) return;

  const taskId = deleteButton.dataset.id;
  const task = tasks.find(item => item.id === taskId);

  if (!task) return;

  const confirmed = window.confirm(
    `Delete "${task.title}" from your study plan?`
  );

  if (!confirmed) return;

  tasks = tasks.filter(item => item.id !== taskId);

  saveTasks();
  renderTasks();
});

filter.addEventListener("change", renderTasks);

renderTasks();

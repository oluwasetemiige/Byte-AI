
import { requireSession } from "./auth.js";

const session = await requireSession();

if (!session?.user) {
  throw new Error("Please sign in to view your analytics.");
}

const userId = session.user.id;

const KEYS = {
  quizzes: `byte-quizzes-${userId}`,
  planner: `byte-planner-${userId}`,
  audio: `byte-audio-history-${userId}`
};

function readStorage(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch (error) {
    console.warn(`Could not read ${key}:`, error);
    return [];
  }
}

const quizzes = readStorage(KEYS.quizzes);
const tasks = readStorage(KEYS.planner);
const audioLessons = readStorage(KEYS.audio);

const completedTasks = tasks.filter(task => task.completed);
const pendingTasks = tasks.length - completedTasks.length;

function getQuizScore(quiz) {
  if (typeof quiz.percentage === "number") {
    return quiz.percentage;
  }

  const total = Number(quiz.total);
  const correct = Number(quiz.correct);

  if (total > 0 && Number.isFinite(correct)) {
    return (correct / total) * 100;
  }

  return null;
}

function getDate(item) {
  const candidates = [
    item.completedAt,
    item.date,
    item.createdAt,
    item.created_at,
    item.timestamp,
    item.updatedAt
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;

    const date = new Date(candidate);

    if (!Number.isNaN(date.getTime())) {
      return date;
    }
  }

  return null;
}

function formatDate(date) {
  if (!date) return "Date unavailable";

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function renderSummary() {
  const scores = quizzes
    .map(getQuizScore)
    .filter(score => score !== null && Number.isFinite(score));

  const average = scores.length
    ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
    : null;

  setText("quizAttempts", quizzes.length);
  setText("averageScore", average === null ? "—" : `${average}%`);

  setText("tasksCompleted", completedTasks.length);
  setText("taskSummary", `${tasks.length} tasks created`);

  setText("audioLessons", audioLessons.length);

  const completion = tasks.length
    ? Math.round((completedTasks.length / tasks.length) * 100)
    : 0;

  setText("completionPercent", `${completion}%`);

  document.getElementById("completionRing")
    .style.setProperty("--ring-progress", `${completion * 3.6}deg`);

  setText("quizCount", quizzes.length);
  setText("taskCount", tasks.length);
  setText("audioCount", audioLessons.length);

  const maxCount = Math.max(
    quizzes.length,
    tasks.length,
    audioLessons.length,
    1
  );

  document.getElementById("quizBar").style.width =
    `${(quizzes.length / maxCount) * 100}%`;

  document.getElementById("taskBar").style.width =
    `${(tasks.length / maxCount) * 100}%`;

  document.getElementById("audioBar").style.width =
    `${(audioLessons.length / maxCount) * 100}%`;
}

function getWeeklyActivity() {
  const activity = new Map();

  for (let offset = 6; offset >= 0; offset--) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - offset);

    const key = [
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    ].join("-");

    activity.set(key, {
      label: date.toLocaleDateString(undefined, { weekday: "short" }),
      count: 0
    });
  }

  function addActivity(item, dateOverride = null) {
    const date = dateOverride || getDate(item);
    if (!date) return;

    const key = [
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    ].join("-");

    if (activity.has(key)) {
      activity.get(key).count += 1;
    }
  }

  quizzes.forEach(quiz => addActivity(quiz));
  audioLessons.forEach(lesson => addActivity(lesson));

  // Count tasks when they were completed, not simply when created.
  completedTasks.forEach(task => {
    const completedDate = task.completedAt
      ? new Date(task.completedAt)
      : null;

    if (completedDate && !Number.isNaN(completedDate.getTime())) {
      addActivity(task, completedDate);
    }
  });

  return [...activity.values()];
}

function renderWeeklyChart() {
  const chart = document.getElementById("weeklyChart");
  const activity = getWeeklyActivity();

  const maximum = Math.max(...activity.map(day => day.count), 1);

  chart.innerHTML = activity.map(day => {
    const height = day.count
      ? Math.max(5, (day.count / maximum) * 100)
      : 3;

    return `
      <div class="chart-day">
        <div class="chart-bar-area">
          <div
            class="chart-bar"
            style="height:${height}%"
            title="${day.count} activities"
          ></div>
        </div>
        <strong>${day.count}</strong>
        <span>${day.label}</span>
      </div>
    `;
  }).join("");
}

function renderRecentActivity() {
  const container = document.getElementById("recentActivity");

  const activity = [];

  quizzes.forEach(quiz => {
    activity.push({
      type: "Quiz",
      icon: "📝",
      title: quiz.topic || quiz.title || "Quiz completed",
      description: getQuizScore(quiz) !== null
        ? `Score: ${Math.round(getQuizScore(quiz))}%`
        : "Quiz attempt recorded",
      date: getDate(quiz)
    });
  });

  tasks.forEach(task => {
    activity.push({
      type: "Study task",
      icon: task.completed ? "✓" : "📚",
      title: task.title || "Study task",
      description: task.completed ? "Task completed" : "Task created",
      date: task.completed && task.completedAt
        ? getDate({ date: task.completedAt })
        : getDate(task)
    });
  });

  audioLessons.forEach(lesson => {
    activity.push({
      type: "Audio lesson",
      icon: "🎧",
      title: lesson.title || "Audio lesson created",
      description: "Audio lesson recorded",
      date: getDate(lesson)
    });
  });

  activity.sort((a, b) => {
    return (b.date?.getTime() || 0) - (a.date?.getTime() || 0);
  });

  const recent = activity.slice(0, 6);

  if (!recent.length) {
    container.innerHTML = `
      <div class="analytics-empty">
        No activity recorded yet.<br>
        Start learning with BYTE AI to see your progress here.
      </div>
    `;
    return;
  }

  container.innerHTML = recent.map(item => `
    <div class="activity-item">
      <div class="activity-icon">${item.icon}</div>
      <div class="activity-details">
        <strong>${escapeHTML(item.title)}</strong>
        <span>${escapeHTML(item.description)} · ${formatDate(item.date)}</span>
      </div>
    </div>
  `).join("");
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

renderSummary();
renderWeeklyChart();
renderRecentActivity();


import { requireSession } from "./auth.js";
import { supabase } from "./supabase.js";

const session = await requireSession();
if (!session?.user) {
  throw new Error("Please sign in to view your analytics.");
}

const userId = session.user.id;
const QUIZ_KEY = `byte-quizzes-${userId}`;

const COLORS = [
  "#6d35b1", "#a12c8b", "#e24c59", "#2856d9",
  "#159b58", "#e5a11b", "#168eaa", "#d16c32"
];

const $ = selector => document.querySelector(selector);

const state = {
  courses: [],
  progress: [],
  quizzes: []
};

function readQuizHistory() {
  try {
    const value = JSON.parse(localStorage.getItem(QUIZ_KEY) || "[]");
    return Array.isArray(value) ? value : [];
  } catch (error) {
    console.warn("Quiz history could not be read:", error);
    return [];
  }
}

function getModules(course) {
  const curriculum = course.curriculum || {};
  return Array.isArray(curriculum.modules)
    ? curriculum.modules
    : [];
}

function getCourseStats(course) {
  const lessons = getModules(course).flatMap(module =>
    Array.isArray(module.lessons) ? module.lessons : []
  );

  const completed = state.progress.filter(item =>
    item.course_id === course.id && item.status === "completed"
  );

  const scores = completed
    .map(item => Number(item.score))
    .filter(Number.isFinite);

  return {
    total: lessons.length,
    completed: Math.min(completed.length, lessons.length),
    percentage: lessons.length
      ? Math.round(
          Math.min(completed.length, lessons.length) /
          lessons.length * 100
        )
      : 0,
    average: scores.length
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : null
  };
}

function courseName(course) {
  return course.title ||
    course.curriculum?.title ||
    "Untitled course";
}

function safeDate(value) {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

function dateLabel(date) {
  if (!date) return "Date unavailable";

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short"
  });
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

function quizScore(quiz) {
  const value = Number(
    quiz.percentage ??
    (
      Number(quiz.total) > 0
        ? Number(quiz.correct) / Number(quiz.total) * 100
        : NaN
    )
  );

  return Number.isFinite(value) ? Math.round(value) : null;
}

function setStatus(message, isError = false) {
  const node = $("#analyticsStatus");
  if (!node) return;

  node.textContent = message;
  node.classList.toggle("is-error", isError);
}

async function loadAnalytics() {
  setStatus("Syncing your learning data…");

  const [coursesResult, progressResult] = await Promise.all([
    supabase
      .from("course_curricula")
      .select("id,title,description,curriculum,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),

    supabase
      .from("course_lesson_progress")
      .select(
        "id,course_id,lesson_id,module_index,lesson_index,status,score,completed_at,updated_at"
      )
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
  ]);

  if (coursesResult.error) throw coursesResult.error;
  if (progressResult.error) throw progressResult.error;

  state.courses = coursesResult.data || [];
  state.progress = progressResult.data || [];
  state.quizzes = readQuizHistory();

  renderAll();

  setStatus(
    `Synced just now · ${state.courses.length} course${state.courses.length === 1 ? "" : "s"} found`
  );
}

function renderAll() {
  renderSubjectOverview();
  renderWeeklyActivity();
  renderLearningProgress();
  renderRecentActivities();
}

function renderSubjectOverview() {
  const courses = state.courses
    .map(course => ({
      course,
      stats: getCourseStats(course)
    }))
    .filter(item => item.stats.total > 0);

  const donut = $("#subjectDonut");
  const legend = $("#subjectLegend");

  const totalCompleted = courses.reduce(
    (sum, item) => sum + item.stats.completed,
    0
  );

  $("#subjectTotal").textContent = totalCompleted;

  if (!courses.length) {
    donut.style.background =
      "conic-gradient(var(--border) 0deg 360deg)";

    legend.innerHTML =
      '<p class="analytics-empty">Generate a course in Course Studio to see subject progress here.</p>';

    return;
  }

  const values = courses.map(item => item.stats.completed);

  const useValues = values.some(value => value > 0)
    ? values
    : courses.map(item => item.stats.total);

  const total = useValues.reduce((sum, value) => sum + value, 0);

  let cursor = 0;

  const segments = useValues.map((value, index) => {
    const start = cursor;
    cursor += value / total * 360;

    return `${COLORS[index % COLORS.length]} ${start}deg ${cursor}deg`;
  });

  donut.style.background =
    `conic-gradient(${segments.join(",")})`;

  legend.innerHTML = courses.map(({ course, stats }, index) => `
    <div class="subject-legend-item" title="${escapeHTML(courseName(course))}">
      <i class="subject-legend-dot"
         style="background:${COLORS[index % COLORS.length]}"></i>

      <span class="subject-legend-name">
        ${escapeHTML(courseName(course))}
      </span>

      <strong class="subject-legend-value">
        ${stats.percentage}%
      </strong>
    </div>
  `).join("");
}

function renderWeeklyActivity() {
  const days = [];
  const today = new Date();

  today.setHours(0, 0, 0, 0);

  for (let offset = 6; offset >= 0; offset--) {
    const date = new Date(today);

    date.setDate(today.getDate() - offset);

    days.push({
      date,
      label: date.toLocaleDateString(undefined, {
        weekday: "short"
      }),
      lessons: 0,
      quizzes: 0
    });
  }

  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  state.progress
    .filter(item => item.status === "completed")
    .forEach(item => {
      const date = safeDate(
        item.completed_at || item.updated_at
      );

      if (!date) return;

      const day = days.find(entry =>
        sameDay(entry.date, date)
      );

      if (day) day.lessons += 1;
    });

  state.quizzes.forEach(item => {
    const date = safeDate(
      item.date || item.created_at || item.timestamp
    );

    if (!date) return;

    const day = days.find(entry =>
      sameDay(entry.date, date)
    );

    if (day) day.quizzes += 1;
  });

  const max = Math.max(
    1,
    ...days.flatMap(day => [
      day.lessons,
      day.quizzes
    ])
  );

  const axis = $(".weekly-y-axis");
  const top = Math.ceil(max / 4) * 4;

  axis.innerHTML = `
    <span>${top}</span>
    <span>${Math.round(top * .66)}</span>
    <span>${Math.round(top * .33)}</span>
    <span>0</span>
  `;

  $("#weeklyChart").innerHTML = days.map(day => `
    <div class="weekly-day"
         title="${day.lessons} lessons completed, ${day.quizzes} quiz attempts">

      <div class="weekly-bars">
        <i class="weekly-bar lessons"
           style="height:${day.lessons ? Math.max(3, day.lessons / max * 100) : 1}%"></i>

        <i class="weekly-bar quizzes"
           style="height:${day.quizzes ? Math.max(3, day.quizzes / max * 100) : 1}%"></i>
      </div>

      <span class="weekly-day-label">
        ${day.label}
      </span>
    </div>
  `).join("");
}

function renderLearningProgress() {
  const courses = state.courses
    .map((course, index) => ({
      course,
      stats: getCourseStats(course),
      color: COLORS[index % COLORS.length]
    }))
    .filter(item => item.stats.total > 0);

  const list = $("#subjectProgressList");

  if (!courses.length) {
    list.innerHTML =
      '<p class="analytics-empty">No courses yet. Create your first learning path in Course Studio.</p>';

    return;
  }

  list.innerHTML = courses.map(({ course, stats, color }) => `
    <article class="subject-progress-item">

      <div class="subject-progress-meta">
        <div class="subject-progress-name">
          <i class="subject-legend-dot"
             style="background:${color}"></i>

          <span>${escapeHTML(courseName(course))}</span>
        </div>

        <span class="subject-progress-percent">
          ${stats.percentage}%
        </span>
      </div>

      <div class="subject-progress-track">
        <div class="subject-progress-fill"
             style="width:${stats.percentage}%;background:${color}">
        </div>
      </div>

      <div class="subject-progress-foot">
        <span>${stats.completed}/${stats.total} lessons</span>

        <span>
          ${stats.average === null
            ? "Avg: —"
            : `Avg: ${stats.average}%`}
        </span>
      </div>

    </article>
  `).join("");
}

function renderRecentActivities() {
  const activities = [];

  const courseMap = new Map(
    state.courses.map(course => [course.id, course])
  );

  state.progress
    .filter(item => item.status === "completed")
    .forEach(item => {
      const course = courseMap.get(item.course_id);
      const modules = course ? getModules(course) : [];

      const lesson =
        modules[item.module_index]?.lessons?.[item.lesson_index];

      activities.push({
        kind: "lesson",
        title: courseName(course || {}),
        detail: lesson?.title || "Lesson completed",
        score: Number.isFinite(Number(item.score))
          ? `${Math.round(Number(item.score))}%`
          : "Completed",
        date: safeDate(
          item.completed_at || item.updated_at
        )
      });
    });

  state.quizzes.forEach(item => {
    activities.push({
      kind: "quiz",
      title: item.topic || item.title || "Quiz",
      detail: `${item.difficulty || "General"} quiz · ${Number(item.total) || 0} questions`,
      score: quizScore(item) === null
        ? "Attempted"
        : `${quizScore(item)}%`,
      date: safeDate(
        item.date || item.created_at || item.timestamp
      )
    });
  });

  activities.sort((a, b) =>
    (b.date?.getTime() || 0) -
    (a.date?.getTime() || 0)
  );

  const recent = activities.slice(0, 6);
  const container = $("#recentActivities");

  if (!recent.length) {
    container.innerHTML =
      '<p class="analytics-empty">Your completed lessons and quiz attempts will appear here.</p>';

    return;
  }

  container.innerHTML = recent.map(item => `
    <article class="recent-activity-item">

      <div class="recent-activity-icon ${item.kind === "quiz" ? "quiz" : ""}">
        ${item.kind === "quiz" ? "✓" : "▤"}
      </div>

      <div class="recent-activity-copy">
        <strong>${escapeHTML(item.title)}</strong>

        <span>
          ${escapeHTML(item.detail)} · ${dateLabel(item.date)}
        </span>
      </div>

      <strong class="recent-activity-score">
        ${escapeHTML(item.score)}
      </strong>

    </article>
  `).join("");
}

$("#refreshAnalytics").addEventListener("click", async () => {
  const button = $("#refreshAnalytics");

  button.disabled = true;
  button.textContent = "Refreshing…";

  try {
    await loadAnalytics();
  } catch (error) {
    console.error("Analytics refresh failed:", error);

    setStatus(
      error.message || "Could not refresh analytics.",
      true
    );
  } finally {
    button.disabled = false;
    button.textContent = "↻ Refresh data";
  }
});

try {
  await loadAnalytics();
} catch (error) {
  console.error("Analytics failed to load:", error);

  setStatus(
    error.message || "Could not load your learning analytics.",
    true
  );

  $("#subjectProgressList").innerHTML =
    '<p class="analytics-empty">Analytics data could not be loaded. Check your connection and refresh.</p>';

  $("#recentActivities").innerHTML =
    '<p class="analytics-empty">Recent activities are unavailable.</p>';
}

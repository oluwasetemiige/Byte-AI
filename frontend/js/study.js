import { requireSession } from "./auth.js";
import { apiRequest } from "./api.js";

const session = await requireSession();
if (!session) throw new Error("Authentication required.");

const params = new URLSearchParams(window.location.search);
let primaryDocumentId = params.get("document");
let courseId = params.get("course");
let courseData = null;
let currentLessonId = null;
let documents = [];

const el = {
  email: document.querySelector("[data-email]"),
  title: document.querySelector("#course-title"),
  description: document.querySelector("#course-description"),
  meta: document.querySelector("#course-meta"),
  builder: document.querySelector("#builder-panel"),
  picker: document.querySelector("#document-picker"),
  savedCourses: document.querySelector("#saved-courses"),
  builderStatus: document.querySelector("#builder-status"),
  generate: document.querySelector("#generate-course"),
  workspace: document.querySelector("#course-workspace"),
  reader: document.querySelector("#lesson-reader"),
  curriculum: document.querySelector("#curriculum-list"),
  count: document.querySelector("#curriculum-count"),
  lessonCounter: document.querySelector("#lesson-counter"),
  ring: document.querySelector("#progress-ring-value"),
  percentage: document.querySelector("#progress-percentage"),
  progressCaption: document.querySelector("#progress-caption"),
  sources: document.querySelector("#course-sources")
};

el.email.textContent = session.user?.email || "";
el.generate.addEventListener("click", generateCurriculum);

await initialize();

async function initialize() {
  try {
    const result = await apiRequest("/documents");
    documents = Array.isArray(result) ? result : [];
    renderDocumentPicker();

    if (!courseId) await loadSavedCourses();

    if (courseId) {
      await loadCourse(courseId);
      return;
    }

    if (!primaryDocumentId) {
      el.builderStatus.textContent = "Choose one or more processed documents to begin.";
    }
  } catch (error) {
    showBuilderError(error.message);
  }
}

function renderDocumentPicker() {
  el.picker.replaceChildren();

  const processed = documents.filter(doc => doc.processing_status === "completed");
  if (!processed.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No processed documents yet. Upload and process a document in My Library first.";
    el.picker.append(empty);
    el.generate.disabled = true;
    return;
  }

  el.generate.disabled = false;

  processed.forEach(doc => {
    const label = document.createElement("label");
    label.className = "document-choice";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = String(doc.id);
    checkbox.checked = String(doc.id) === String(primaryDocumentId);

    const name = document.createElement("span");
    name.textContent = doc.title || doc.original_filename || "Untitled document";

    label.append(checkbox, name);
    el.picker.append(label);
  });
}


async function loadSavedCourses() {
  try {
    const courses = await apiRequest("/courses");
    el.savedCourses.replaceChildren();

    if (!Array.isArray(courses) || !courses.length) {
      const empty = document.createElement("p");
      empty.className = "muted small";
      empty.textContent = "Your generated courses will be saved here so you can continue later.";
      el.savedCourses.append(empty);
      return;
    }

    courses.forEach(course => {
      const card = document.createElement("div");
      card.className = "saved-course";

      const info = document.createElement("div");
      info.className = "saved-course-info";
      const name = document.createElement("strong");
      name.textContent = course.title || "Untitled course";
      const meta = document.createElement("small");
      meta.textContent = `${course.completed_lessons}/${course.total_lessons} lessons · ${course.percentage}% complete`;
      info.append(name, meta);

      const open = document.createElement("button");
      open.type = "button";
      open.className = "btn secondary";
      open.textContent = "Continue";
      open.addEventListener("click", () => {
        courseId = course.id;
        history.replaceState({}, "", `./study.html?course=${encodeURIComponent(courseId)}`);
        loadCourse(courseId).catch(error => showBuilderError(error.message));
      });

      card.append(info, open);
      el.savedCourses.append(card);
    });
  } catch (error) {
    el.savedCourses.textContent = "Saved courses could not be loaded.";
    console.error("Saved courses:", error);
  }
}

async function generateCurriculum() {
  const selected = [...el.picker.querySelectorAll('input[type="checkbox"]:checked')]
    .map(input => input.value);

  if (!selected.length) {
    showBuilderError("Select at least one processed document.");
    return;
  }

  if (selected.length > 5) {
    showBuilderError("Select no more than 5 documents at a time.");
    return;
  }

  setGenerating(true);
  try {
    const result = await apiRequest("/courses/generate", {
      method: "POST",
      body: JSON.stringify({ document_ids: selected })
    });

    if (!result.course?.id) throw new Error("The curriculum was generated but could not be saved.");
    courseId = result.course.id;
    history.replaceState({}, "", `./study.html?course=${encodeURIComponent(courseId)}`);
    el.builder.hidden = true;
    await loadCourse(courseId);
  } catch (error) {
    showBuilderError(error.message);
  } finally {
    setGenerating(false);
  }
}

function setGenerating(active) {
  el.generate.disabled = active;
  el.generate.textContent = active ? "Building your learning path…" : "Generate my curriculum";
  if (active) {
    el.builderStatus.classList.remove("error");
    el.builderStatus.textContent = "BYTE is reading your sources and organizing the lessons. This may take a little while.";
  }
}

function showBuilderError(message) {
  el.builderStatus.classList.add("error");
  el.builderStatus.textContent = message || "Something went wrong.";
}

async function loadCourse(id) {
  el.builder.hidden = true;
  el.workspace.hidden = false;
  el.reader.innerHTML = '<p class="loading-note">Loading your curriculum…</p>';

  const result = await apiRequest(`/courses/${encodeURIComponent(id)}`);
  courseData = result;
  renderCourse();
}

function allLessons() {
  const modules = courseData?.course?.curriculum?.modules || [];
  return modules.flatMap((module, moduleIndex) =>
    (module.lessons || []).map((lesson, lessonIndex) => ({
      ...lesson,
      module_index: moduleIndex,
      lesson_index: lessonIndex
    }))
  );
}

function completedIds() {
  return new Set(
    (courseData?.progress || [])
      .filter(item => item.status === "completed")
      .map(item => item.lesson_id)
  );
}

function renderCourse() {
  const course = courseData.course;
  const curriculum = course.curriculum || {};
  const lessons = allLessons();
  const completed = completedIds();
  const completedCount = lessons.filter(lesson => completed.has(lesson.id)).length;
  const percentage = lessons.length ? Math.round(completedCount / lessons.length * 100) : 0;

  el.title.textContent = course.title || curriculum.title || "My Learning Course";
  el.description.textContent = course.description || curriculum.description || "Your personalized learning path, built from your documents.";
  el.meta.textContent = `${lessons.length} lessons · ${curriculum.modules?.length || 0} modules`;
  el.count.textContent = `${lessons.length} lessons`;
  el.percentage.textContent = `${percentage}%`;
  el.ring.style.strokeDashoffset = String(301.6 - (301.6 * percentage / 100));
  el.progressCaption.textContent = `${completedCount} of ${lessons.length} lessons completed`;

  renderCurriculum(lessons, completed);
  renderSources(course.source_document_ids || []);

  if (!currentLessonId && lessons.length) {
    const firstIncomplete = lessons.find(lesson => !completed.has(lesson.id)) || lessons[0];
    currentLessonId = firstIncomplete.id;
  }

  if (currentLessonId) {
    const active = lessons.find(lesson => lesson.id === currentLessonId);
    if (active?.content) renderLesson(active, active.content);
    else showLessonIntro(active, completed);
  }
}

function renderCurriculum(lessons, completed) {
  el.curriculum.replaceChildren();
  const modules = courseData.course.curriculum?.modules || [];
  let globalIndex = 0;

  modules.forEach((module, moduleIndex) => {
    const block = document.createElement("div");
    block.className = "module-block";

    const heading = document.createElement("h3");
    heading.className = "module-title";
    heading.textContent = `${moduleIndex + 1}. ${module.title || "Module"}`;

    const description = document.createElement("p");
    description.className = "module-description";
    description.textContent = module.description || "";

    block.append(heading, description);

    (module.lessons || []).forEach(lesson => {
      const index = globalIndex++;
      const previousDone = index === 0 || completed.has(lessons[index - 1]?.id);
      const isDone = completed.has(lesson.id);
      const isLocked = !previousDone && !isDone;

      const button = document.createElement("button");
      button.type = "button";
      button.className = "lesson-link";
      if (isDone) button.classList.add("done");
      if (lesson.id === currentLessonId) button.classList.add("active");
      button.disabled = isLocked;

      const state = document.createElement("span");
      state.className = "lesson-state";
      state.textContent = isDone ? "✓" : isLocked ? "🔒" : String(index + 1);

      const name = document.createElement("span");
      name.className = "lesson-name";
      name.textContent = lesson.title || `Lesson ${index + 1}`;

      button.append(state, name);
      button.addEventListener("click", () => openLesson(lesson.id));
      block.append(button);
    });

    el.curriculum.append(block);
  });
}

function renderSources(ids) {
  el.sources.replaceChildren();
  const selected = documents.filter(doc => ids.includes(doc.id));
  if (!selected.length) {
    el.sources.textContent = "Source documents attached to this course.";
    return;
  }
  selected.forEach(doc => {
    const item = document.createElement("div");
    item.className = "source-item";
    item.textContent = doc.title || doc.original_filename || "Document";
    el.sources.append(item);
  });
}

async function openLesson(id) {
  currentLessonId = id;
  renderCurriculum(allLessons(), completedIds());
  el.reader.innerHTML = '<p class="loading-note">Preparing your lesson from your source material…</p>';

  try {
    const result = await apiRequest(
      `/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(id)}/learn`,
      { method: "POST", body: JSON.stringify({}) }
    );
    renderLesson(
      allLessons().find(lesson => lesson.id === id),
      result.lesson
    );
  } catch (error) {
    el.reader.replaceChildren();
    const message = document.createElement("p");
    message.className = "status-text error";
    message.textContent = error.message;
    el.reader.append(message);
  }
}

function showLessonIntro(lesson, completed) {
  if (!lesson) return;
  const lessons = allLessons();
  const index = lessons.findIndex(item => item.id === lesson.id);
  el.lessonCounter.textContent = `Lesson ${index + 1} of ${lessons.length}`;
  el.reader.replaceChildren();

  const heading = document.createElement("h2");
  heading.textContent = lesson.title || "Lesson";
  const desc = document.createElement("p");
  desc.className = "lesson-intro";
  desc.textContent = lesson.description || "This lesson is based on your selected source documents.";

  const objectives = document.createElement("div");
  objectives.className = "key-points";
  const label = document.createElement("strong");
  label.textContent = "By the end of this lesson, you should be able to:";
  const list = document.createElement("ul");
  (lesson.objectives || []).forEach(text => {
    const li = document.createElement("li");
    li.textContent = text;
    list.append(li);
  });
  objectives.append(label, list);

  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn primary";
  button.textContent = lesson.content ? "Continue lesson" : "Start lesson";
  button.addEventListener("click", () => openLesson(lesson.id));

  el.reader.append(heading, desc, objectives, button);
  el.lessonCounter.textContent = `Lesson ${index + 1} of ${lessons.length}`;
}

function renderLesson(lessonInfo, content) {
  if (!lessonInfo) return;
  const lessons = allLessons();
  const index = lessons.findIndex(item => item.id === lessonInfo.id);
  el.lessonCounter.textContent = `Lesson ${index + 1} of ${lessons.length}`;
  el.reader.replaceChildren();

  const article = document.createElement("article");
  article.className = "lesson-content";

  const eyebrow = document.createElement("p");
  eyebrow.className = "study-eyebrow";
  eyebrow.textContent = `MODULE ${lessonInfo.module_index + 1} · LESSON ${index + 1}`;

  const title = document.createElement("h2");
  title.textContent = content.title || lessonInfo.title;

  const intro = document.createElement("p");
  intro.className = "lesson-intro";
  intro.textContent = content.introduction || "";

  article.append(eyebrow, title, intro);

  (content.sections || []).forEach(section => {
    const sectionEl = document.createElement("section");
    sectionEl.className = "lesson-section";
    const h = document.createElement("h3");
    h.textContent = section.heading || "Learn";
    const p = document.createElement("p");
    p.textContent = section.explanation || "";
    sectionEl.append(h, p);
    article.append(sectionEl);
  });

  if (content.key_points?.length) {
    const points = document.createElement("div");
    points.className = "key-points";
    const strong = document.createElement("strong");
    strong.textContent = "Key points to remember";
    const list = document.createElement("ul");
    content.key_points.forEach(point => {
      const li = document.createElement("li");
      li.textContent = point;
      list.append(li);
    });
    points.append(strong, list);
    article.append(points);
  }

  if (content.example) {
    const example = document.createElement("div");
    example.className = "example-box";
    const strong = document.createElement("strong");
    strong.textContent = "Practical example";
    const p = document.createElement("p");
    p.textContent = content.example;
    example.append(strong, p);
    article.append(example);
  }

  const quiz = buildQuiz(content.knowledge_check || [], lessonInfo);
  article.append(quiz);
  el.reader.append(article);
}

function buildQuiz(questions, lessonInfo) {
  const wrapper = document.createElement("section");
  wrapper.className = "quiz-box";

  const title = document.createElement("h3");
  title.textContent = "Knowledge check";
  const intro = document.createElement("p");
  intro.textContent = "Answer the questions below. You need at least 70% to complete this lesson and unlock the next one.";
  wrapper.append(title, intro);

  const form = document.createElement("form");
  form.noValidate = true;

  questions.forEach((question, questionIndex) => {
    const group = document.createElement("div");
    group.className = "quiz-question";
    const heading = document.createElement("h4");
    heading.textContent = `${questionIndex + 1}. ${question.question || "Question"}`;
    group.append(heading);

    (question.options || []).forEach((option, optionIndex) => {
      const label = document.createElement("label");
      label.className = "quiz-option";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = `question-${questionIndex}`;
      input.value = String(optionIndex);
      const text = document.createElement("span");
      text.textContent = option;
      label.append(input, text);
      group.append(label);
    });
    form.append(group);
  });

  const submit = document.createElement("button");
  submit.type = "submit";
  submit.className = "btn primary";
  submit.textContent = "Submit answers";
  form.append(submit);

  const resultBox = document.createElement("div");
  resultBox.setAttribute("aria-live", "polite");

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const answers = questions.map((_, i) => {
      const selected = form.querySelector(`input[name="question-${i}"]:checked`);
      return selected ? Number(selected.value) : -1;
    });

    if (answers.some(answer => answer < 0)) {
      resultBox.className = "quiz-result fail";
      resultBox.textContent = "Please answer every question before submitting.";
      return;
    }

    const correct = questions.reduce(
      (total, question, i) => total + (answers[i] === Number(question.correct_index) ? 1 : 0),
      0
    );
    const score = Math.round(correct / questions.length * 100);
    resultBox.className = `quiz-result ${score >= 70 ? "pass" : "fail"}`;
    resultBox.textContent = `You scored ${score}% (${correct}/${questions.length}). ${score >= 70 ? "Great work! Saving your completion…" : "You need 70% to pass. Review the lesson and try again."}`;
    if (score < 70) return;

    submit.disabled = true;
    try {
      await apiRequest(
        `/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonInfo.id)}/complete`,
        { method: "POST", body: JSON.stringify({ answers }) }
      );
      await loadCourse(courseId);
      currentLessonId = lessonInfo.id;
      const next = allLessons().find(item => item.id === lessonInfo.id);
      if (next?.content) renderLesson(next, next.content);
      const completed = completedIds();
      const ordered = allLessons();
      const nextLesson = ordered[ordered.findIndex(item => item.id === lessonInfo.id) + 1];
      if (nextLesson) {
        const nextButton = document.createElement("button");
        nextButton.type = "button";
        nextButton.className = "btn primary";
        nextButton.textContent = "Continue to next lesson";
        nextButton.addEventListener("click", () => openLesson(nextLesson.id));
        el.reader.append(nextButton);
      } else {
        const finish = document.createElement("p");
        finish.className = "quiz-result pass";
        finish.textContent = "You've completed every lesson in this course. Amazing work!";
        el.reader.append(finish);
      }
    } catch (error) {
      resultBox.className = "quiz-result fail";
      resultBox.textContent = error.message;
      submit.disabled = false;
    }
  });

  wrapper.append(form, resultBox);
  return wrapper;
}

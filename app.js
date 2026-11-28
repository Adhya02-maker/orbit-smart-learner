const STORAGE_KEY = "orbit-student-companion-v1";
const today = new Date();
const localDate = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const addDays = (date, amount) => {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
};
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);
const starterTasks = [
  { id: uid(), title: "Review lecture notes", category: "academic", due: localDate(today), priority: "high", completed: false, created: localDate(today) },
  { id: uid(), title: "Read chapter 4 for biology", category: "academic", due: localDate(addDays(today, 1)), priority: "medium", completed: false, created: localDate(today) },
  { id: uid(), title: "Pick up groceries", category: "personal", due: localDate(addDays(today, 2)), priority: "low", completed: false, created: localDate(today) },
  { id: uid(), title: "Submit history essay", category: "academic", due: localDate(addDays(today, 3)), priority: "high", completed: false, created: localDate(today) }
];
let state;
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  state = saved && Array.isArray(saved.tasks) && Array.isArray(saved.sessions) && Array.isArray(saved.events)
    ? saved : { tasks: starterTasks, sessions: [], events: [] };
} catch (error) {
  console.warn("Saved companion data could not be read; starting with a fresh workspace.", error);
  state = { tasks: starterTasks, sessions: [], events: [] };
}
let activeFilter = "all";
let calendarMonth = new Date(today.getFullYear(), today.getMonth(), 1);
let selectedDate = localDate(today);
let toastTimer;

const byId = (id) => document.getElementById(id);
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error("Could not save your companion data.", error);
    showToast("Couldn't save changes. Check your browser storage settings.");
  }
}
function showToast(message) {
  const toast = byId("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}
function formatDate(value, options = { month: "short", day: "numeric" }) {
  if (!value) return "";
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, options);
}
function formatTime(value) {
  if (!value) return "";
  const [hours, minutes] = value.split(":").map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
function dateLabel(value) {
  if (value === localDate(today)) return "Today";
  if (value === localDate(addDays(today, 1))) return "Tomorrow";
  return formatDate(value, { weekday: "short", month: "short", day: "numeric" });
}
function setDefaultDates() {
  document.querySelectorAll('input[type="date"]').forEach((input) => {
    if (!input.value) input.value = localDate(today);
  });
  byId("today-label").textContent = today.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }).toUpperCase();
  byId("today-pill").textContent = today.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
function openView(name) {
  document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view.id === `view-${name}`));
  document.querySelectorAll(".nav-link").forEach((link) => link.classList.toggle("active", link.dataset.view === name));
  const active = document.querySelector(`.nav-link[data-view="${name}"]`);
  byId("current-page").textContent = active
    ? Array.from(active.childNodes).find((node) => node.nodeType === 3)?.textContent.trim() || "Dashboard"
    : "Dashboard";
  byId("sidebar").classList.remove("open");
  if (name === "calendar") renderCalendar();
  if (name === "assistant") renderAssistantContext();
  if (name === "progress") renderProgress();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function taskMarkup(task, compact = false) {
  const dueLabel = task.due === localDate(today) ? "Today" : formatDate(task.due);
  return `<div class="task-row ${task.completed ? "completed" : ""}">
    <button class="check-button ${task.completed ? "checked" : ""}" data-complete="${task.id}" aria-label="${task.completed ? "Mark incomplete" : "Mark complete"}">${task.completed ? "✓" : ""}</button>
    <div class="task-row-copy"><strong>${escapeHtml(task.title)}</strong><span><span class="category-tag ${task.category === "personal" ? "personal" : ""}">${task.category === "personal" ? "Personal" : "Academic"}</span> <i class="priority-dot ${task.priority}"></i> ${task.priority} priority</span></div>
    ${compact ? `<span class="task-due">${dueLabel}</span>` : `<span class="task-due">${task.completed ? "Completed" : dueLabel}</span><button class="delete-button" data-delete-task="${task.id}" aria-label="Delete ${escapeHtml(task.title)}" title="Delete task">×</button>`}
  </div>`;
}
function agendaItem(item) {
  const type = item.type === "study" ? "study" : item.category === "personal" ? "personal" : "";
  const time = item.time ? formatTime(item.time) : item.start ? formatTime(item.start) : "All day";
  return `<div class="agenda-item"><span class="agenda-time">${time}</span><span class="agenda-indicator ${type}"></span><div class="agenda-copy"><strong>${escapeHtml(item.title)}</strong><span>${item.type === "study" ? "Study session" : item.type === "task" ? `${item.category === "personal" ? "Personal" : "Academic"} · Due ${dateLabel(item.date)}` : `${item.category === "personal" ? "Personal" : "Academic"} event`}</span></div></div>`;
}
function getAgenda(date) {
  const tasks = state.tasks.filter((task) => !task.completed && task.due === date).map((task) => ({ ...task, type: "task", date, time: "" }));
  const sessions = state.sessions.filter((session) => session.date === date).map((session) => ({ ...session, type: "study" }));
  const events = state.events.filter((event) => event.date === date).map((event) => ({ ...event, type: "event" }));
  return [...events, ...sessions, ...tasks].sort((a, b) => (a.start || a.time || "99:99").localeCompare(b.start || b.time || "99:99"));
}
function renderDashboard() {
  const todayKey = localDate(today);
  const dueToday = state.tasks.filter((task) => !task.completed && task.due === todayKey).length;
  const todaysMinutes = state.sessions.filter((session) => session.date === todayKey).reduce((sum, session) => sum + sessionMinutes(session), 0);
  const doneToday = state.tasks.filter((task) => task.completed && task.completedAt === todayKey).length;
  byId("stat-tasks").textContent = dueToday;
  byId("stat-study").textContent = `${todaysMinutes >= 60 ? `${Math.floor(todaysMinutes / 60)}h${todaysMinutes % 60 ? ` ${todaysMinutes % 60}m` : ""}` : `${todaysMinutes}m`}`;
  byId("stat-done").textContent = doneToday;
  const agenda = getAgenda(todayKey);
  byId("dashboard-agenda").innerHTML = agenda.length ? agenda.slice(0, 3).map(agendaItem).join("") : '<div class="agenda-empty">Nothing scheduled for today. Enjoy the breathing room ✨</div>';
  const upcoming = state.tasks.filter((task) => !task.completed).sort(sortTasks).slice(0, 4);
  byId("dashboard-tasks").innerHTML = upcoming.length ? upcoming.map((task) => taskMarkup(task, true)).join("") : '<div class="empty-state"><strong>All caught up!</strong><span>Take a breath — you’ve earned it.</span></div>';
  const weekStart = startOfWeek(today);
  const weekEnd = addDays(weekStart, 6);
  const weeklyTasks = state.tasks.filter((task) => task.due >= localDate(weekStart) && task.due <= localDate(weekEnd));
  const weeklyDone = weeklyTasks.filter((task) => task.completed).length;
  const percent = weeklyTasks.length ? Math.round(weeklyDone / weeklyTasks.length * 100) : 0;
  byId("week-percent").textContent = `${percent}%`;
  byId("week-ring").style.background = `conic-gradient(var(--purple) ${percent}%, #eeecf5 ${percent}%)`;
  byId("week-done").textContent = weeklyDone;
  byId("week-left").textContent = weeklyTasks.length - weeklyDone;
  byId("week-caption").textContent = percent === 100 && weeklyTasks.length ? "You did it — what a week!" : "Every checked-off task is a win.";
}
function sessionMinutes(session) {
  if (!session.start || !session.end) return 0;
  const [sh, sm] = session.start.split(":").map(Number);
  const [eh, em] = session.end.split(":").map(Number);
  return Math.max(0, eh * 60 + em - sh * 60 - sm);
}
function startOfWeek(date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}
function sortTasks(a, b) {
  return a.due.localeCompare(b.due) || ({ high: 0, medium: 1, low: 2 }[a.priority] - { high: 0, medium: 1, low: 2 }[b.priority]);
}
function renderPlanner() {
  const sessions = [...state.sessions].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  byId("session-count").textContent = `${sessions.length} ${sessions.length === 1 ? "session" : "sessions"}`;
  byId("planner-list").innerHTML = sessions.length ? sessions.map((session) => `<div class="agenda-item"><span class="agenda-time">${formatDate(session.date)}</span><span class="agenda-indicator study"></span><div class="agenda-copy"><strong>${escapeHtml(session.subject)}</strong><span>${formatTime(session.start)} – ${formatTime(session.end)} · ${sessionMinutes(session)} min</span></div><button class="delete-button" data-delete-session="${session.id}" aria-label="Remove ${escapeHtml(session.subject)} session">×</button></div>`).join("") : '<div class="empty-state"><span class="empty-icon">◷</span><strong>No sessions planned yet</strong><span>Add a study block to give your goals a little space.</span></div>';
}
function renderTasks() {
  const filtered = state.tasks.filter((task) => {
    if (activeFilter === "completed") return task.completed;
    if (activeFilter === "academic" || activeFilter === "personal") return task.category === activeFilter && !task.completed;
    return true;
  }).sort((a, b) => Number(a.completed) - Number(b.completed) || sortTasks(a, b));
  byId("task-list").innerHTML = filtered.length ? filtered.map((task) => taskMarkup(task)).join("") : '<div class="empty-state"><span class="empty-icon">✦</span><strong>Nothing on this list</strong><span>Enjoy the clear space, or add your next task above.</span></div>';
  byId("task-total").textContent = `${filtered.length} ${filtered.length === 1 ? "task" : "tasks"}`;
}
function renderCalendar() {
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  byId("calendar-month").textContent = calendarMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const numberOfDays = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let index = 0; index < 42; index++) {
    const date = new Date(year, month, index - startOffset + 1);
    const key = localDate(date);
    const inMonth = date.getMonth() === month;
    const items = calendarItems(key);
    cells.push(`<button class="calendar-day ${inMonth ? "" : "muted"} ${key === localDate(today) ? "today" : ""} ${key === selectedDate ? "selected" : ""}" data-calendar-date="${key}" aria-label="${date.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}${items.length ? `, ${items.length} events` : ""}"><span class="day-number">${date.getDate()}</span><span class="day-dots">${items.slice(0, 3).map((item) => `<i class="day-dot ${item.type === "study" ? "study" : item.category === "personal" ? "personal" : ""}"></i>`).join("")}</span></button>`);
  }
  byId("calendar-days").innerHTML = cells.join("");
  byId("selected-date-label").textContent = formatDate(selectedDate, { weekday: "long", month: "long", day: "numeric" });
  const agenda = getAgenda(selectedDate);
  byId("calendar-agenda").innerHTML = agenda.length ? agenda.map(agendaItem).join("") : '<div class="agenda-empty">A free day — nothing on the calendar.</div>';
}
function calendarItems(date) {
  return [
    ...state.tasks.filter((task) => task.due === date && !task.completed).map((task) => ({ ...task, type: "task" })),
    ...state.events.filter((event) => event.date === date).map((event) => ({ ...event, type: "event" })),
    ...state.sessions.filter((session) => session.date === date).map((session) => ({ ...session, type: "study" }))
  ];
}
function renderProgress() {
  const completed = state.tasks.filter((task) => task.completed);
  const totalMinutes = state.sessions.reduce((sum, session) => sum + sessionMinutes(session), 0);
  byId("progress-completed").textContent = completed.length;
  byId("progress-hours").textContent = `${(totalMinutes / 60).toFixed(totalMinutes % 60 ? 1 : 0)}h`;
  const weekStart = startOfWeek(today);
  const weekEnd = addDays(weekStart, 6);
  const thisWeek = state.tasks.filter((task) => task.due >= localDate(weekStart) && task.due <= localDate(weekEnd));
  const weekPercent = thisWeek.length ? Math.round(thisWeek.filter((task) => task.completed).length / thisWeek.length * 100) : 0;
  byId("progress-week").textContent = `${weekPercent}%`;
  byId("progress-week-subtitle").textContent = `${thisWeek.filter((task) => task.completed).length} of ${thisWeek.length} tasks completed this week`;
  const lastSeven = Array.from({ length: 7 }, (_, index) => addDays(today, index - 6));
  const counts = lastSeven.map((date) => completed.filter((task) => task.completedAt === localDate(date)).length);
  const maximum = Math.max(1, ...counts);
  byId("progress-chart").innerHTML = lastSeven.map((date, index) => `<div class="bar-column"><span class="bar-value">${counts[index]}</span><div class="bar-track"><div class="bar-fill" style="height:${counts[index] ? Math.max(8, counts[index] / maximum * 100) : 3}%"></div></div><span class="bar-day">${date.toLocaleDateString(undefined, { weekday: "short" })}</span></div>`).join("");
  ["academic", "personal"].forEach((category) => {
    const all = state.tasks.filter((task) => task.category === category);
    const done = all.filter((task) => task.completed).length;
    const percent = all.length ? Math.round(done / all.length * 100) : 0;
    const label = category === "academic" ? "Academic" : "Personal";
    const line = `<div class="category-line"><strong>${label}</strong><div class="category-track"><div class="category-fill ${category === "personal" ? "personal-fill" : ""}" style="width:${percent}%"></div></div><span class="category-count">${done} / ${all.length} done</span></div>`;
    if (category === "academic") byId("category-progress").innerHTML = line;
    else byId("category-progress").insertAdjacentHTML("beforeend", line);
  });
}
function renderAssistantContext() {
  const open = state.tasks.filter((task) => !task.completed);
  const weekStart = localDate(startOfWeek(today));
  const weekEnd = localDate(addDays(startOfWeek(today), 6));
  byId("ai-open").textContent = open.length;
  byId("ai-high").textContent = open.filter((task) => task.priority === "high").length;
  byId("ai-sessions").textContent = state.sessions.filter((session) => session.date >= weekStart && session.date <= weekEnd).length;
}
function taskReason(task) {
  const daysUntil = Math.round((new Date(`${task.due}T12:00:00`) - new Date(`${localDate(today)}T12:00:00`)) / 86400000);
  if (daysUntil < 0) return "Overdue — consider giving this your attention first.";
  if (daysUntil === 0) return "Due today — a good candidate for your next focus block.";
  if (daysUntil === 1) return "Due tomorrow — make a little progress today.";
  if (task.priority === "high") return `High priority, due ${dateLabel(task.due).toLowerCase()}.`;
  return `Due ${dateLabel(task.due).toLowerCase()} · ${task.priority} priority.`;
}
function generateRecommendations() {
  const tasks = state.tasks.filter((task) => !task.completed).sort((a, b) => {
    const getScore = (task) => {
      const days = Math.round((new Date(`${task.due}T12:00:00`) - new Date(`${localDate(today)}T12:00:00`)) / 86400000);
      return (task.priority === "high" ? -3 : task.priority === "medium" ? 0 : 1) + Math.max(-7, Math.min(7, days));
    };
    return getScore(a) - getScore(b);
  }).slice(0, 3);
  return tasks;
}
function showRecommendations(title = "Your next best steps") {
  const output = byId("assistant-output");
  const tasks = generateRecommendations();
  if (!tasks.length) {
    output.innerHTML = '<div class="empty-state"><span class="empty-icon">✦</span><strong>You’re all caught up!</strong><span>Add a task when something new comes up. For now, you can take a well-earned break.</span></div>';
    return;
  }
  output.innerHTML = `<div class="recommendation"><h3>${title}</h3>${tasks.map((task, index) => `<div class="recommendation-item"><span class="recommendation-number">${index + 1}</span><div><strong>${escapeHtml(task.title)}</strong><span>${taskReason(task)}</span></div></div>`).join("")}</div>`;
}
function handleAssistantQuestion(question) {
  const normalized = question.toLowerCase();
  const overdue = state.tasks.filter((task) => !task.completed && task.due < localDate(today));
  const dueToday = state.tasks.filter((task) => !task.completed && task.due === localDate(today));
  if (normalized.includes("today") && (dueToday.length || overdue.length)) {
    const focused = [...overdue, ...dueToday].sort(sortTasks).slice(0, 3);
    byId("assistant-output").innerHTML = `<div class="recommendation"><h3>Keep today doable</h3>${focused.map((task, index) => `<div class="recommendation-item"><span class="recommendation-number">${index + 1}</span><div><strong>${escapeHtml(task.title)}</strong><span>${taskReason(task)}</span></div></div>`).join("")}</div>`;
  } else if (normalized.includes("plan") || normalized.includes("study") || normalized.includes("start")) {
    showRecommendations("Here’s a good place to start");
  } else if (normalized.includes("personal")) {
    const personal = state.tasks.filter((task) => task.category === "personal" && !task.completed).sort(sortTasks).slice(0, 3);
    showTaskRecommendations(personal, "Your personal to-dos");
  } else {
    showRecommendations("Based on your upcoming priorities");
  }
}
function showTaskRecommendations(tasks, title) {
  byId("assistant-output").innerHTML = tasks.length ? `<div class="recommendation"><h3>${title}</h3>${tasks.map((task, index) => `<div class="recommendation-item"><span class="recommendation-number">${index + 1}</span><div><strong>${escapeHtml(task.title)}</strong><span>${taskReason(task)}</span></div></div>`).join("")}</div>` : '<div class="empty-state"><strong>You’re all caught up!</strong><span>No open tasks in that category right now.</span></div>';
}
function refresh() {
  save();
  renderDashboard();
  renderPlanner();
  renderTasks();
  renderCalendar();
  renderAssistantContext();
  renderProgress();
}

document.querySelectorAll(".nav-link").forEach((link) => link.addEventListener("click", () => openView(link.dataset.view)));
document.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => openView(button.dataset.go)));
byId("mobile-menu").addEventListener("click", () => byId("sidebar").classList.toggle("open"));
document.addEventListener("click", (event) => {
  if (window.innerWidth <= 800 && byId("sidebar").classList.contains("open") && !byId("sidebar").contains(event.target) && !byId("mobile-menu").contains(event.target)) byId("sidebar").classList.remove("open");
});
byId("study-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const session = { id: uid(), subject: String(form.get("subject")).trim(), date: form.get("date"), start: form.get("start"), end: form.get("end"), category: form.get("category") };
  if (!session.subject || session.end <= session.start) return showToast("Choose an end time after the start time.");
  state.sessions.push(session);
  event.currentTarget.reset();
  setDefaultDates();
  refresh();
  showToast("Study session added to your planner.");
});
byId("task-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const title = String(form.get("title")).trim();
  if (!title) return;
  state.tasks.push({ id: uid(), title, category: form.get("category"), due: form.get("due"), priority: form.get("priority"), completed: false, created: localDate(today) });
  event.currentTarget.reset();
  setDefaultDates();
  refresh();
  showToast("Task added. You’ve got this!");
});
byId("event-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const title = String(form.get("title")).trim();
  if (!title) return;
  state.events.push({ id: uid(), title, date: form.get("date"), category: form.get("category"), time: form.get("time") });
  selectedDate = form.get("date");
  event.currentTarget.reset();
  setDefaultDates();
  byId("event-form").elements.date.value = selectedDate;
  refresh();
  showToast("Event added to your calendar.");
});
document.addEventListener("click", (event) => {
  const completeButton = event.target.closest("[data-complete]");
  if (completeButton) {
    const task = state.tasks.find((item) => item.id === completeButton.dataset.complete);
    if (task) {
      task.completed = !task.completed;
      task.completedAt = task.completed ? localDate(today) : null;
      refresh();
    }
    return;
  }
  const deleteTaskButton = event.target.closest("[data-delete-task]");
  if (deleteTaskButton) {
    state.tasks = state.tasks.filter((task) => task.id !== deleteTaskButton.dataset.deleteTask);
    refresh();
    showToast("Task removed.");
    return;
  }
  const deleteSessionButton = event.target.closest("[data-delete-session]");
  if (deleteSessionButton) {
    state.sessions = state.sessions.filter((session) => session.id !== deleteSessionButton.dataset.deleteSession);
    refresh();
    showToast("Study session removed.");
    return;
  }
  const dayButton = event.target.closest("[data-calendar-date]");
  if (dayButton) {
    selectedDate = dayButton.dataset.calendarDate;
    const picked = new Date(`${selectedDate}T12:00:00`);
    if (picked.getMonth() !== calendarMonth.getMonth() || picked.getFullYear() !== calendarMonth.getFullYear()) calendarMonth = new Date(picked.getFullYear(), picked.getMonth(), 1);
    renderCalendar();
  }
});
byId("task-filters").addEventListener("click", (event) => {
  const tab = event.target.closest("[data-filter]");
  if (!tab) return;
  activeFilter = tab.dataset.filter;
  byId("task-filters").querySelectorAll(".filter-tab").forEach((button) => button.classList.toggle("active", button === tab));
  renderTasks();
});
byId("prev-month").addEventListener("click", () => { calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1); renderCalendar(); });
byId("next-month").addEventListener("click", () => { calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1); renderCalendar(); });
byId("calendar-today").addEventListener("click", () => { calendarMonth = new Date(today.getFullYear(), today.getMonth(), 1); selectedDate = localDate(today); renderCalendar(); });
byId("generate-plan").addEventListener("click", () => showRecommendations("A realistic place to start"));
byId("prioritize-tasks").addEventListener("click", () => showRecommendations("Sorted by urgency and priority"));
byId("assistant-form").addEventListener("submit", (event) => {
  event.preventDefault();
  handleAssistantQuestion(new FormData(event.currentTarget).get("question").toString());
  event.currentTarget.reset();
});
byId("reminder-button").addEventListener("click", async () => {
  if (!("Notification" in window)) return showToast("Browser notifications aren’t supported here.");
  if (Notification.permission === "granted") {
    showToast("Browser reminders are enabled.");
  } else if (Notification.permission !== "denied") {
    const permission = await Notification.requestPermission();
    showToast(permission === "granted" ? "Browser reminders enabled." : "Notifications weren’t enabled. In-app reminders still work.");
    checkReminders();
  } else {
    showToast("Notifications are blocked in your browser settings.");
  }
});
function checkReminders() {
  const upcoming = state.tasks.filter((task) => !task.completed && task.due <= localDate(addDays(today, 1)) && task.due >= localDate(today));
  if (upcoming.length) {
    const key = `orbit-reminder-${localDate(today)}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "shown");
    showToast(`${upcoming.length} task${upcoming.length === 1 ? "" : "s"} due today or tomorrow — take a look when you can.`);
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("A little Orbit reminder", { body: `${upcoming.length} task${upcoming.length === 1 ? "" : "s"} due today or tomorrow.` });
    }
  }
}
setDefaultDates();
refresh();
checkReminders();

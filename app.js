(() => {
  "use strict";

  const STORAGE_KEY = "switchboard.tasks.v1";
  const $ = (id) => document.getElementById(id);
  const els = {
    currentName: $("currentName"), currentClock: $("currentClock"),
    statusLabel: $("statusLabel"), liveDot: $("liveDot"),
    switchButton: $("switchButton"), pauseButton: $("pauseButton"),
    switchHint: $("switchHint"), taskList: $("taskList"), taskCount: $("taskCount"),
    emptyState: $("emptyState"), addButton: $("addButton"), addForm: $("addForm"),
    taskInput: $("taskInput"), cancelAdd: $("cancelAdd"), saveState: $("saveState"),
    resetAllButton: $("resetAllButton"), helpButton: $("helpButton"),
    helpDialog: $("helpDialog"), closeHelp: $("closeHelp")
  };

  let tasks = [];
  let activeId = null;
  let selectedId = null;
  let undoStack = [];
  let tickHandle = null;
  let saveHandle = null;

  const makeId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
  const now = () => Date.now();
  const elapsed = (task, at = now()) => task.elapsed + (task.runningSince ? Math.max(0, at - task.runningSince) : 0);
  const pad = (n) => String(n).padStart(2, "0");
  function format(ms) {
    const total = Math.floor(ms / 1000);
    return `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
  }
  function getTask(id) { return tasks.find(t => t.id === id); }
  function setHint(message) { els.switchHint.textContent = message; }

  function save() {
    const snapshot = {
      tasks: tasks.map(t => ({ ...t, elapsed: elapsed(t), runningSince: null })),
      activeId, selectedId
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      els.saveState.textContent = "Saved locally";
    } catch {
      els.saveState.textContent = "Storage unavailable";
    }
  }
  function scheduleSave() {
    els.saveState.textContent = "Saving…";
    clearTimeout(saveHandle);
    saveHandle = setTimeout(save, 250);
  }
  function load() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!data || !Array.isArray(data.tasks)) return;
      tasks = data.tasks.filter(t => t && typeof t.name === "string").map(t => ({
        id: String(t.id || makeId()), name: t.name.slice(0, 60),
        elapsed: Math.max(0, Number(t.elapsed) || 0), runningSince: null,
        frozen: Boolean(t.frozen)
      }));
      activeId = data.activeId && tasks.some(t => t.id === data.activeId && !t.frozen) ? data.activeId : null;
      selectedId = data.selectedId && tasks.some(t => t.id === data.selectedId) ? data.selectedId : (tasks[0]?.id || null);
    } catch { /* Ignore corrupt or unavailable local data. */ }
  }

  function stopActive() {
    const active = getTask(activeId);
    if (active) {
      active.elapsed = elapsed(active);
      active.runningSince = null;
    }
    activeId = null;
  }
  function startTask(task) {
    if (!task || task.frozen) return false;
    stopActive();
    activeId = task.id;
    selectedId = task.id;
    task.runningSince = now();
    return true;
  }
  function switchNext() {
    const eligible = tasks.filter(t => !t.frozen);
    if (!eligible.length) {
      stopActive(); render(); setHint("All tasks are frozen. Unfreeze one to resume switching."); scheduleSave(); return;
    }
    const currentIndex = eligible.findIndex(t => t.id === activeId);
    // Space always moves to the next eligible task and starts it.
    // If there is only one eligible task, keep/resume that task rather
    // than turning Space into a pause command.
    const next = eligible[(currentIndex + 1 + eligible.length) % eligible.length];
    if (next.id !== activeId) startTask(next);
    else if (!activeId) startTask(next);
    render(); scheduleSave();
    setHint(activeId ? `Now tracking ${getTask(activeId).name}.` : "Paused.");
  }
  function togglePause() {
    if (activeId) {
      stopActive();
      setHint("Timer paused. Press Space to switch or resume.");
    } else {
      const task = getTask(selectedId) || tasks.find(t => !t.frozen);
      if (task && !task.frozen) {
        startTask(task);
        setHint(`Resumed ${task.name}.`);
      } else setHint("Select or unfreeze a task first.");
    }
    render(); scheduleSave();
  }
  function addTask(name) {
    const clean = name.trim();
    if (!clean) return;
    const task = { id: makeId(), name: clean.slice(0, 60), elapsed: 0, runningSince: null, frozen: false };
    tasks.push(task);
    selectedId = task.id;
    if (!activeId) startTask(task);
    els.addForm.hidden = true;
    els.taskInput.value = "";
    render(); scheduleSave();
    setHint(`Added ${task.name}.`);
  }
  function showAdd() {
    els.addForm.hidden = false;
    els.taskInput.focus();
  }
  function deleteSelected() {
    const task = getTask(selectedId);
    if (!task) return;
    undoStack.push({ ...task, elapsed: elapsed(task), runningSince: null, wasActive: task.id === activeId, index: tasks.indexOf(task) });
    if (task.id === activeId) stopActive();
    tasks = tasks.filter(t => t.id !== task.id);
    selectedId = tasks[Math.min(undoStack.at(-1).index, tasks.length - 1)]?.id || null;
    if (undoStack.at(-1).wasActive) {
      const next = tasks.find(t => !t.frozen);
      if (next) startTask(next);
    }
    render(); scheduleSave(); setHint(`Deleted ${task.name}. Press U to undo.`);
  }
  function undoDelete() {
    const item = undoStack.pop();
    if (!item) { setHint("Nothing to undo."); return; }
    const restored = { id: item.id, name: item.name, elapsed: item.elapsed, runningSince: null, frozen: item.frozen };
    tasks.splice(Math.min(item.index, tasks.length), 0, restored);
    selectedId = restored.id;
    if (item.wasActive && !restored.frozen) startTask(restored);
    render(); scheduleSave(); setHint(`Restored ${restored.name}.`);
  }
  function toggleFreeze() {
    const task = getTask(selectedId);
    if (!task) return;
    if (!task.frozen) {
      if (task.id === activeId) stopActive();
      task.frozen = true;
      if (!activeId) {
        const next = tasks.find(t => !t.frozen);
        if (next) startTask(next);
      }
      setHint(`${task.name} frozen — skipped during switching.`);
    } else {
      task.frozen = false;
      setHint(`${task.name} unfrozen — included in switching.`);
    }
    render(); scheduleSave();
  }
  function resetAll() {
    if (!tasks.length) return;
    if (!confirm("Reset all task times to zero? This cannot be undone.")) return;
    stopActive();
    tasks.forEach(t => { t.elapsed = 0; t.runningSince = null; });
    render(); save(); setHint("All task times reset.");
  }

  function render() {
    const active = getTask(activeId);
    els.currentName.textContent = active ? active.name : (getTask(selectedId)?.name || "No task selected");
    els.currentClock.textContent = active ? format(elapsed(active)) : format(getTask(selectedId) ? elapsed(getTask(selectedId)) : 0);
    els.statusLabel.textContent = active ? "TRACKING" : (tasks.length ? "PAUSED" : "READY");
    els.liveDot.classList.toggle("running", Boolean(active));
    els.pauseButton.textContent = active ? "Pause" : "Resume";
    els.taskCount.textContent = String(tasks.length);
    els.emptyState.hidden = tasks.length > 0;
    els.taskList.querySelectorAll(".task-row").forEach(node => node.remove());

    tasks.forEach(task => {
      const row = document.createElement("article");
      row.className = "task-row" + (task.id === selectedId ? " selected" : "") + (task.id === activeId ? " active" : "");
      row.dataset.id = task.id;
      row.setAttribute("aria-label", `${task.name}, ${format(elapsed(task))}${task.frozen ? ", frozen" : ""}`);
      const main = document.createElement("div");
      main.className = "task-main";
      const dot = document.createElement("span"); dot.className = "task-indicator";
      const copy = document.createElement("div"); copy.className = "task-copy";
      const name = document.createElement("div"); name.className = "task-name"; name.textContent = task.name;
      const meta = document.createElement("div"); meta.className = "task-meta";
      meta.textContent = task.id === activeId ? "RUNNING" : task.frozen ? "FROZEN · SKIPPED IN CYCLE" : "PAUSED";
      copy.append(name, meta); main.append(dot, copy);
      const time = document.createElement("div"); time.className = "task-time"; time.textContent = format(elapsed(task));
      const controls = document.createElement("div"); controls.className = "task-controls";
      const freeze = document.createElement("button"); freeze.className = "task-control" + (task.frozen ? " frozen" : "");
      freeze.type = "button"; freeze.title = task.frozen ? "Unfreeze (F)" : "Freeze (F)";
      freeze.setAttribute("aria-label", freeze.title); freeze.textContent = task.frozen ? "❄" : "F";
      freeze.addEventListener("click", e => { e.stopPropagation(); selectedId = task.id; toggleFreeze(); });
      const del = document.createElement("button"); del.className = "task-control delete";
      del.type = "button"; del.title = "Delete"; del.setAttribute("aria-label", `Delete ${task.name}`); del.textContent = "×";
      del.addEventListener("click", e => { e.stopPropagation(); selectedId = task.id; deleteSelected(); });
      controls.append(freeze, del);
      row.append(main, time, controls);
      row.addEventListener("click", () => { selectedId = task.id; render(); });
      row.addEventListener("dblclick", () => { if (!task.frozen) { startTask(task); render(); scheduleSave(); setHint(`Now tracking ${task.name}.`); } });
      els.taskList.append(row);
    });
  }

  function onKeyDown(event) {
    const target = event.target;
    const typing = target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable);
    if (event.key === "Escape") {
      if (!els.helpDialog.open && !els.addForm.hidden) { els.addForm.hidden = true; els.taskInput.value = ""; }
      return;
    }
    if (typing || event.ctrlKey || event.metaKey || event.altKey || els.helpDialog.open) return;
    if (event.code === "Space") { event.preventDefault(); switchNext(); }
    else if (event.key === "Enter") { event.preventDefault(); showAdd(); }
    else if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); deleteSelected(); }
    else if (event.key.toLowerCase() === "u") undoDelete();
    else if (event.key.toLowerCase() === "f") toggleFreeze();
    else if (event.key.toLowerCase() === "p") togglePause();
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!tasks.length) return;
      event.preventDefault();
      const index = tasks.findIndex(t => t.id === selectedId);
      selectedId = tasks[(index + (event.key === "ArrowDown" ? 1 : -1) + tasks.length) % tasks.length].id;
      render();
    }
  }

  els.switchButton.addEventListener("click", switchNext);
  els.pauseButton.addEventListener("click", togglePause);
  els.addButton.addEventListener("click", showAdd);
  els.cancelAdd.addEventListener("click", () => { els.addForm.hidden = true; els.taskInput.value = ""; });
  els.addForm.addEventListener("submit", e => { e.preventDefault(); addTask(els.taskInput.value); });
  els.resetAllButton.addEventListener("click", resetAll);
  els.helpButton.addEventListener("click", () => els.helpDialog.showModal());
  els.closeHelp.addEventListener("click", () => els.helpDialog.close());
  els.helpDialog.addEventListener("click", e => { if (e.target === els.helpDialog) els.helpDialog.close(); });
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });

  load();
  render();
  tickHandle = setInterval(() => {
    if (activeId) {
      const active = getTask(activeId);
      if (active) els.currentClock.textContent = format(elapsed(active));
    }
    els.taskList.querySelectorAll(".task-row").forEach(row => {
      const task = getTask(row.dataset.id);
      const time = row.querySelector(".task-time");
      if (task && time) time.textContent = format(elapsed(task));
    });
  }, 250);
  // Persist periodically so a refresh or browser close loses very little time.
  setInterval(save, 5000);
  window.addEventListener("beforeunload", save);
})();

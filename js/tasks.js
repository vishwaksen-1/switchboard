((app) => {
  "use strict";

  const { STORAGE_KEY } = app.constants;
  const { elements, state, makeId } = app;

  function formatTime(milliseconds) {
    const totalSeconds = Math.floor(
      Math.max(0, milliseconds) / 1000
    );

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return [hours, minutes, seconds]
      .map((value) => String(value).padStart(2, "0"))
      .join(":");
  }

  function getTaskTime(task) {
    const runningTime =
      task.id === state.activeId && state.runningSince !== null
        ? Date.now() - state.runningSince
        : 0;

    return task.elapsed + runningTime;
  }

  function getActiveTask() {
    return state.tasks.find((task) => task.id === state.activeId) || null;
  }

  function saveData() {
    const data = {
      tasks: state.tasks,
      activeId: state.activeId,
      selectedId: state.selectedId,
      runningSince: state.runningSince
    };

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));

      if (elements.saveState) {
        elements.saveState.textContent = "Saved locally";
      }
    } catch {
      if (elements.saveState) {
        elements.saveState.textContent = "Could not save";
      }
    }
  }

  function scheduleSave() {
    if (elements.saveState) {
      elements.saveState.textContent = "Saving…";
    }

    clearTimeout(state.saveTimeout);
    state.saveTimeout = setTimeout(saveData, 250);
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;

      const data = JSON.parse(raw);
      if (!Array.isArray(data.tasks)) return;

      state.tasks = data.tasks
        .filter((task) => task && typeof task.name === "string")
        .map((task) => ({
          id: String(task.id || makeId()),
          name: task.name.slice(0, 60),
          elapsed: Math.max(0, Number(task.elapsed) || 0),
          frozen: Boolean(task.frozen)
        }));

      state.activeId = data.activeId || null;
      state.selectedId = data.selectedId || null;

      const activeTask = state.tasks.find(
        (task) => task.id === state.activeId
      );

      if (!activeTask || activeTask.frozen) {
        state.activeId = null;
        state.runningSince = null;
      } else {
        const savedStart = Number(data.runningSince);

        state.runningSince =
          Number.isFinite(savedStart) && savedStart > 0
            ? savedStart
            : Date.now();
      }

      if (!state.tasks.some((task) => task.id === state.selectedId)) {
        state.selectedId = state.activeId || state.tasks[0]?.id || null;
      }
    } catch {
      state.tasks = [];
      state.activeId = null;
      state.selectedId = null;
      state.runningSince = null;
    }
  }

  function createTaskButton(
    symbol,
    label,
    callback,
    extraClass = ""
  ) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = `task-tool ${extraClass}`.trim();
    button.textContent = symbol;
    button.title = label;
    button.setAttribute("aria-label", label);

    button.addEventListener("click", (event) => {
      event.stopPropagation();
      callback();
    });

    return button;
  }

  function render() {
    const activeTask = getActiveTask();
    const isRunning = Boolean(
      activeTask && state.runningSince !== null
    );

    elements.currentName.textContent =
      activeTask?.name || "No task selected";

    elements.currentClock.textContent = activeTask
      ? formatTime(getTaskTime(activeTask))
      : "00:00:00";

    elements.statusLabel.textContent = isRunning
      ? "RUNNING"
      : activeTask || state.tasks.length
      ? "PAUSED"
      : "READY";

    elements.liveDot.classList.toggle("running", isRunning);

    elements.pauseButton.innerHTML = isRunning
      ? 'Pause <kbd>P</kbd>'
      : 'Resume <kbd>P</kbd>';

    elements.switchHint.textContent = isRunning
      ? "Press Space to switch to the next unfrozen task."
      : activeTask
      ? "Timer paused. Press Space to switch or resume."
      : state.tasks.length
      ? "Choose a task or press Space to start the next one."
      : "Add a task below to begin.";

    elements.taskCount.textContent = String(state.tasks.length);
    elements.emptyState.hidden = state.tasks.length > 0;

    elements.taskList
      .querySelectorAll(".task-row")
      .forEach((row) => row.remove());

    state.tasks.forEach((task) => {
      const row = document.createElement("div");

      row.className = "task-row";
      row.dataset.id = task.id;

      if (task.id === state.selectedId) {
        row.classList.add("selected");
      }

      if (task.id === state.activeId && state.runningSince !== null) {
        row.classList.add("running");
      }

      if (task.frozen) {
        row.classList.add("frozen");
      }

      const indicator = document.createElement("span");
      indicator.className = "task-indicator";

      const info = document.createElement("div");
      info.className = "task-info";

      const name = document.createElement("div");
      name.className = "task-name";
      name.textContent = task.name;

      const meta = document.createElement("div");
      meta.className = "task-meta";

      meta.textContent = task.frozen
        ? "Frozen"
        : task.id === state.activeId && state.runningSince !== null
        ? "Currently running"
        : "Paused";

      info.append(name, meta);

      const time = document.createElement("div");
      time.className = "task-time";
      time.textContent = formatTime(getTaskTime(task));

      const tools = document.createElement("div");
      tools.className = "task-tools";

      const freezeButton = createTaskButton(
        task.frozen ? "↻" : "❄",
        task.frozen ? "Unfreeze task" : "Freeze task",
        () => toggleFreeze(task.id),
        task.frozen ? "freeze is-frozen" : "freeze"
      );

      const deleteButton = createTaskButton(
        "×",
        "Delete task",
        () => deleteTask(task.id),
        "danger"
      );

      tools.append(freezeButton, deleteButton);
      row.append(indicator, info, time, tools);

      row.addEventListener("click", (event) => {
        if (event.target.closest("button")) return;

        state.selectedId = task.id;
        render();
        scheduleSave();
      });

      elements.taskList.appendChild(row);
    });

    app.quickOrb?.updateWheelButtons();
  }

  function tick() {
    const activeTask = getActiveTask();

    elements.currentClock.textContent = activeTask
      ? formatTime(getTaskTime(activeTask))
      : "00:00:00";

    const rows = elements.taskList.querySelectorAll(".task-row");

    if (rows.length !== state.tasks.length) {
      render();
      return;
    }

    rows.forEach((row, index) => {
      const task = state.tasks[index];
      const timeEl = row.querySelector(".task-time");

      if (task && timeEl) {
        timeEl.textContent = formatTime(getTaskTime(task));
      }
    });
  }

  function pauseActiveTask() {
    if (state.activeId && state.runningSince !== null) {
      const task = getActiveTask();

      if (task) {
        task.elapsed += Date.now() - state.runningSince;
      }
    }

    state.runningSince = null;
    state.activeId = null;
  }

  function startTask(task) {
    if (!task || task.frozen) return;

    if (state.activeId === task.id) {
      if (state.runningSince === null) {
        state.runningSince = Date.now();
      }
    } else {
      pauseActiveTask();

      state.activeId = task.id;
      state.runningSince = Date.now();
    }

    state.selectedId = task.id;

    render();
    saveData();
  }

  function switchNext() {
    const eligible = state.tasks.filter((task) => !task.frozen);

    if (!eligible.length) {
      pauseActiveTask();
      state.selectedId = null;

      render();
      saveData();
      return;
    }

    const currentIndex = eligible.findIndex(
      (task) => task.id === state.activeId
    );

    const next = eligible[
      (currentIndex + 1 + eligible.length) % eligible.length
    ];

    if (next.id !== state.activeId || !state.activeId) {
      startTask(next);
    } else if (state.runningSince === null) {
      startTask(next);
    }

    render();
    saveData();
  }

  function togglePause() {
    if (state.activeId && state.runningSince !== null) {
      const current = getActiveTask();

      if (current) {
        current.elapsed += Date.now() - state.runningSince;
      }

      state.runningSince = null;
    } else {
      const task =
        state.tasks.find(
          (item) => item.id === state.selectedId && !item.frozen
        ) ||
        state.tasks.find((item) => !item.frozen);

      if (task) startTask(task);
    }

    render();
    saveData();
  }

  function openAddForm() {
    elements.addForm.hidden = false;
    elements.taskInput.focus();
  }

  function closeAddForm() {
    elements.addForm.hidden = true;
    elements.taskInput.value = "";
  }

  function addTask(name) {
    const cleanName = String(name || "").trim().slice(0, 60);

    if (!cleanName) return;

    const task = {
      id: makeId(),
      name: cleanName,
      elapsed: 0,
      frozen: false
    };

    state.tasks.push(task);

    // startTask() pauses the previous task, preserves its elapsed time,
    // and starts this newly created task immediately.
    startTask(task);

    closeAddForm();
  }

  function deleteTask(id) {
    const index = state.tasks.findIndex((task) => task.id === id);

    if (index < 0) return;

    state.undoTask = { ...state.tasks[index] };
    state.undoIndex = index;

    if (state.activeId === id) {
      pauseActiveTask();
    }

    state.tasks.splice(index, 1);

    if (state.selectedId === id) {
      state.selectedId =
        state.tasks[index]?.id ||
        state.tasks[index - 1]?.id ||
        null;
    }

    render();
    saveData();
  }

  function undoDelete() {
    if (!state.undoTask) return;

    const existing = state.tasks.some(
      (task) => task.id === state.undoTask.id
    );

    if (existing) return;

    state.tasks.splice(
      Math.min(Math.max(state.undoIndex, 0), state.tasks.length),
      0,
      { ...state.undoTask }
    );

    state.selectedId = state.undoTask.id;

    state.undoTask = null;
    state.undoIndex = -1;

    render();
    saveData();
  }

  function toggleFreeze(id) {
    const task = state.tasks.find((item) => item.id === id);

    if (!task) return;

    if (!task.frozen) {
      if (state.activeId === id) pauseActiveTask();
      task.frozen = true;
    } else {
      task.frozen = false;
    }

    state.selectedId = id;

    render();
    saveData();
  }

  function deleteSelectedTask() {
    if (state.selectedId) deleteTask(state.selectedId);
  }

  function selectRelative(direction) {
    if (!state.tasks.length) return;

    const index = state.tasks.findIndex(
      (task) => task.id === state.selectedId
    );

    const nextIndex = index < 0
      ? 0
      : (index + direction + state.tasks.length) % state.tasks.length;

    state.selectedId = state.tasks[nextIndex].id;

    render();
    saveData();
  }

  function resetAllTimes() {
    if (!state.tasks.length) return;

    const confirmed = window.confirm(
      "Reset the recorded time for every task?"
    );

    if (!confirmed) return;

    state.tasks.forEach((task) => {
      task.elapsed = 0;
    });

    if (state.activeId && state.runningSince !== null) {
      state.runningSince = Date.now();
    }

    render();
    saveData();
  }

  app.tasks = {
    formatTime,
    getTaskTime,
    getActiveTask,
    saveData,
    scheduleSave,
    loadData,
    render,
    tick,
    startTask,
    pauseActiveTask,
    switchNext,
    togglePause,
    addTask,
    openAddForm,
    closeAddForm,
    deleteTask,
    undoDelete,
    toggleFreeze,
    deleteSelectedTask,
    selectRelative,
    resetAllTimes
  };
})(window.Switchboard);

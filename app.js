(() => {
  "use strict";

  const STORAGE_KEY = "switchboard-data-v1";
  const ORB_POSITION_KEY = "switchboard-orb-position-v1";

  const $ = (selector) => document.querySelector(selector);

  const elements = {
    currentName: $("#currentName"),
    currentClock: $("#currentClock"),
    statusLabel: $("#statusLabel"),
    liveDot: $("#liveDot"),
    switchButton: $("#switchButton"),
    pauseButton: $("#pauseButton"),
    switchHint: $("#switchHint"),
    taskCount: $("#taskCount"),
    taskList: $("#taskList"),
    emptyState: $("#emptyState"),
    addButton: $("#addButton"),
    addForm: $("#addForm"),
    taskInput: $("#taskInput"),
    cancelAdd: $("#cancelAdd"),
    saveState: $("#saveState"),
    resetAllButton: $("#resetAllButton"),
    helpButton: $("#helpButton"),
    helpDialog: $("#helpDialog"),
    closeHelp: $("#closeHelp"),
    quickOrb: $("#quickOrb"),
    quickWheel: $("#quickWheel")
  };

  let tasks = [];
  let activeId = null;
  let selectedId = null;
  let runningSince = null;
  let undoTask = null;
  let undoIndex = -1;
  let saveTimeout = null;

  let orbDragging = false;
  let orbPointer = null;
  let holdTimer = null;
  let wheelOpen = false;

  const makeId = () =>
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  function formatTime(milliseconds) {
    const totalSeconds = Math.floor(Math.max(0, milliseconds) / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return [hours, minutes, seconds]
      .map((value) => String(value).padStart(2, "0"))
      .join(":");
  }

  function getTaskTime(task) {
    const runningTime =
      task.id === activeId && runningSince !== null
        ? Date.now() - runningSince
        : 0;

    return task.elapsed + runningTime;
  }

  function getActiveTask() {
    return tasks.find((task) => task.id === activeId) || null;
  }

  function saveData() {
    const data = {
      tasks,
      activeId,
      selectedId,
      runningSince
    };

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      elements.saveState.textContent = "Saved locally";
    } catch {
      elements.saveState.textContent = "Could not save";
    }
  }

  function scheduleSave() {
    elements.saveState.textContent = "Saving…";
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(saveData, 250);
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;

      const data = JSON.parse(raw);
      if (!Array.isArray(data.tasks)) return;

      tasks = data.tasks
        .filter((task) => task && typeof task.name === "string")
        .map((task) => ({
          id: String(task.id || makeId()),
          name: task.name.slice(0, 60),
          elapsed: Math.max(0, Number(task.elapsed) || 0),
          frozen: Boolean(task.frozen)
        }));

      activeId = data.activeId || null;
      selectedId = data.selectedId || null;

      const activeTask = tasks.find((task) => task.id === activeId);

      if (!activeTask || activeTask.frozen) {
        activeId = null;
        runningSince = null;
      } else {
        const savedStart = Number(data.runningSince);
        runningSince = Number.isFinite(savedStart) && savedStart > 0
          ? savedStart
          : Date.now();
      }

      if (!tasks.some((task) => task.id === selectedId)) {
        selectedId = activeId || tasks[0]?.id || null;
      }
    } catch {
      tasks = [];
      activeId = null;
      selectedId = null;
      runningSince = null;
    }
  }

  function render() {
    const activeTask = getActiveTask();
    const isRunning = Boolean(activeTask && runningSince !== null);

    elements.currentName.textContent =
      activeTask?.name || "No task selected";

    elements.currentClock.textContent = activeTask
      ? formatTime(getTaskTime(activeTask))
      : "00:00:00";

    elements.statusLabel.textContent = isRunning
      ? "RUNNING"
      : activeTask || tasks.length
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
        : tasks.length
          ? "Choose a task or press Space to start the next one."
          : "Add a task below to begin.";

    elements.taskCount.textContent = String(tasks.length);
    elements.emptyState.hidden = tasks.length > 0;

    elements.taskList.querySelectorAll(".task-row").forEach((row) => row.remove());

    tasks.forEach((task) => {
      const row = document.createElement("div");
      row.className = "task-row";
      row.dataset.id = task.id;

      if (task.id === selectedId) row.classList.add("selected");
      if (task.id === activeId && runningSince !== null) row.classList.add("running");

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
        : task.id === activeId && runningSince !== null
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
        () => toggleFreeze(task.id)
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
        selectedId = task.id;
        render();
        scheduleSave();
      });

      elements.taskList.appendChild(row);
    });

    updateWheelButtons();
  }

  function createTaskButton(symbol, label, callback, extraClass = "") {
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

  function startTask(task) {
    if (!task || task.frozen) return;

    if (activeId === task.id) {
      if (runningSince === null) {
        runningSince = Date.now();
      }
    } else {
      pauseActiveTask();
      activeId = task.id;
      runningSince = Date.now();
    }

    selectedId = task.id;
    render();
    saveData();
  }

  function pauseActiveTask() {
    if (activeId && runningSince !== null) {
      const task = getActiveTask();

      if (task) {
        task.elapsed += Date.now() - runningSince;
      }
    }

    runningSince = null;
    activeId = null;
  }

  function switchNext() {
    const eligible = tasks.filter((task) => !task.frozen);

    if (!eligible.length) {
      pauseActiveTask();
      selectedId = null;
      render();
      saveData();
      return;
    }

    const currentIndex = eligible.findIndex((task) => task.id === activeId);
    const next = eligible[
      (currentIndex + 1 + eligible.length) % eligible.length
    ];

    // If there is only one eligible task, Space resumes it instead
    // of pausing it.
    if (next.id !== activeId || !activeId) {
      startTask(next);
    } else if (runningSince === null) {
      startTask(next);
    }

    render();
    saveData();
  }

  function togglePause() {
    if (activeId && runningSince !== null) {
      const current = getActiveTask();
      if (current) current.elapsed += Date.now() - runningSince;
      runningSince = null;
    } else {
      const task =
        tasks.find((item) => item.id === selectedId && !item.frozen) ||
        tasks.find((item) => !item.frozen);

      if (task) startTask(task);
    }

    render();
    saveData();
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

    tasks.push(task);
    selectedId = task.id;

    if (!activeId) {
      startTask(task);
    } else {
      render();
      saveData();
    }

    closeAddForm();
  }

  function openAddForm() {
    elements.addForm.hidden = false;
    elements.taskInput.focus();
  }

  function closeAddForm() {
    elements.addForm.hidden = true;
    elements.taskInput.value = "";
  }

  function deleteTask(id) {
    const index = tasks.findIndex((task) => task.id === id);
    if (index < 0) return;

    undoTask = { ...tasks[index] };
    undoIndex = index;

    if (activeId === id) {
      pauseActiveTask();
    }

    tasks.splice(index, 1);

    if (selectedId === id) {
      selectedId = tasks[index]?.id || tasks[index - 1]?.id || null;
    }

    render();
    saveData();
  }

  function undoDelete() {
    if (!undoTask) return;

    const existing = tasks.some((task) => task.id === undoTask.id);
    if (existing) return;

    tasks.splice(
      Math.min(Math.max(undoIndex, 0), tasks.length),
      0,
      { ...undoTask }
    );

    selectedId = undoTask.id;
    undoTask = null;
    undoIndex = -1;

    render();
    saveData();
  }

  function toggleFreeze(id) {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;

    if (!task.frozen) {
      if (activeId === id) pauseActiveTask();
      task.frozen = true;
    } else {
      task.frozen = false;
    }

    selectedId = id;
    render();
    saveData();
  }

  function deleteSelectedTask() {
    if (selectedId) deleteTask(selectedId);
  }

  function selectRelative(direction) {
    if (!tasks.length) return;

    const index = tasks.findIndex((task) => task.id === selectedId);
    const nextIndex = index < 0
      ? 0
      : (index + direction + tasks.length) % tasks.length;

    selectedId = tasks[nextIndex].id;
    render();
    saveData();
  }

  function resetAllTimes() {
    if (!tasks.length) return;

    const confirmed = window.confirm(
      "Reset the recorded time for every task?"
    );

    if (!confirmed) return;

    tasks.forEach((task) => {
      task.elapsed = 0;
    });

    if (activeId && runningSince !== null) runningSince = Date.now();

    render();
    saveData();
  }

  function openHelp() {
    if (typeof elements.helpDialog.showModal === "function") {
      elements.helpDialog.showModal();
    } else {
      elements.helpDialog.setAttribute("open", "");
    }
  }

  function closeHelp() {
    if (typeof elements.helpDialog.close === "function") {
      elements.helpDialog.close();
    } else {
      elements.helpDialog.removeAttribute("open");
    }
  }

  function isTypingTarget(target) {
    return target instanceof HTMLElement &&
      (target.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
  }

  function handleKeyboard(event) {
    if (isTypingTarget(event.target)) return;

    if (event.key === "Escape") {
      if (elements.helpDialog.open) closeHelp();
      if (!elements.addForm.hidden) closeAddForm();
      closeWheel();
      return;
    }

    if (elements.helpDialog.open) return;

    switch (event.key) {
      case " ":
        event.preventDefault();
        switchNext();
        break;

      case "Enter":
        if (elements.addForm.hidden) {
          event.preventDefault();
          openAddForm();
        }
        break;

      case "Delete":
      case "Backspace":
        event.preventDefault();
        deleteSelectedTask();
        break;

      case "u":
      case "U":
        undoDelete();
        break;

      case "f":
      case "F":
        if (selectedId) toggleFreeze(selectedId);
        break;

      case "p":
      case "P":
        togglePause();
        break;

      case "ArrowUp":
        event.preventDefault();
        selectRelative(-1);
        break;

      case "ArrowDown":
        event.preventDefault();
        selectRelative(1);
        break;
    }
  }

  // Floating mobile quick-action orb

  const wheelActions = [
    { id: "switch", label: "Switch", icon: "↻", action: switchNext },
    { id: "add", label: "Add", icon: "＋", action: openAddForm },
    {
      id: "freeze",
      label: "Freeze",
      icon: "❄",
      action: () => selectedId && toggleFreeze(selectedId)
    },
    { id: "undo", label: "Undo", icon: "↶", action: undoDelete },
    { id: "delete", label: "Delete", icon: "×", action: deleteSelectedTask },
    { id: "pause", label: "Pause", icon: "Ⅱ", action: togglePause }
  ];

  function updateWheelButtons() {
    if (!elements.quickWheel) return;

    const currentFreeze = tasks.find((task) => task.id === selectedId);
    const freezeAction = wheelActions.find((item) => item.id === "freeze");

    if (freezeAction) {
      freezeAction.label = currentFreeze?.frozen ? "Unfreeze" : "Freeze";
      freezeAction.icon = currentFreeze?.frozen ? "↻" : "❄";
    }

    const pauseAction = wheelActions.find((item) => item.id === "pause");
    if (pauseAction) {
      pauseAction.label = activeId && runningSince !== null
        ? "Pause"
        : "Resume";
      pauseAction.icon = activeId && runningSince !== null ? "Ⅱ" : "▶";
    }
  }

  function buildWheel() {
    elements.quickWheel.innerHTML =
      '<div class="wheel-ring" aria-hidden="true"></div>';

    wheelActions.forEach((action, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "wheel-action";
      button.dataset.action = action.id;

      const icon = document.createElement("span");
      icon.className = "wheel-icon";
      icon.textContent = action.icon;

      const label = document.createElement("span");
      label.className = "wheel-label";
      label.textContent = action.label;

      button.append(icon, label);

      button.addEventListener("click", (event) => {
        event.stopPropagation();
        closeWheel();
        action.action();
      });

      elements.quickWheel.appendChild(button);

      const angle = (-90 + index * 60) * Math.PI / 180;
      const radius = 83;
      const x = 115 + Math.cos(angle) * radius;
      const y = 115 + Math.sin(angle) * radius;

      button.style.left = `${x}px`;
      button.style.top = `${y}px`;
    });
  }

  function positionWheel() {
    const orb = elements.quickOrb;
    const wheel = elements.quickWheel;
    const rect = orb.getBoundingClientRect();

    const size = 230;
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const left = Math.max(
      8,
      Math.min(window.innerWidth - size - 8, centerX - size / 2)
    );

    const top = Math.max(
      8,
      Math.min(window.innerHeight - size - 8, centerY - size / 2)
    );

    wheel.style.left = `${left}px`;
    wheel.style.top = `${top}px`;
  }

  function openWheel() {
    if (wheelOpen) return;

    wheelOpen = true;
    updateWheelButtons();
    buildWheel();
    positionWheel();

    elements.quickWheel.hidden = false;
    elements.quickOrb.classList.add("menu-open");
    elements.quickOrb.setAttribute("aria-expanded", "true");
  }

  function closeWheel() {
    if (!wheelOpen) return;

    wheelOpen = false;
    elements.quickWheel.hidden = true;
    elements.quickOrb.classList.remove("menu-open");
    elements.quickOrb.setAttribute("aria-expanded", "false");
  }

  function saveOrbPosition() {
    const rect = elements.quickOrb.getBoundingClientRect();

    try {
      localStorage.setItem(
        ORB_POSITION_KEY,
        JSON.stringify({
          left: rect.left,
          top: rect.top
        })
      );
    } catch {
      // The orb remains usable if storage is unavailable.
    }
  }

  function restoreOrbPosition() {
    try {
      const raw = localStorage.getItem(ORB_POSITION_KEY);
      if (!raw) return;

      const position = JSON.parse(raw);
      if (
        !Number.isFinite(position.left) ||
        !Number.isFinite(position.top)
      ) return;

      const orb = elements.quickOrb;
      const maxLeft = window.innerWidth - orb.offsetWidth - 6;
      const maxTop = window.innerHeight - orb.offsetHeight - 6;

      const left = Math.max(6, Math.min(maxLeft, position.left));
      const top = Math.max(6, Math.min(maxTop, position.top));

      orb.style.left = `${left}px`;
      orb.style.top = `${top}px`;
      orb.style.right = "auto";
      orb.style.bottom = "auto";
    } catch {
      // Use the CSS default position.
    }
  }

  function moveOrb(clientX, clientY) {
    const orb = elements.quickOrb;
    const rect = orb.getBoundingClientRect();

    const left = Math.max(
      6,
      Math.min(window.innerWidth - rect.width - 6, clientX - rect.width / 2)
    );

    const top = Math.max(
      6,
      Math.min(window.innerHeight - rect.height - 6, clientY - rect.height / 2)
    );

    orb.style.left = `${left}px`;
    orb.style.top = `${top}px`;
    orb.style.right = "auto";
    orb.style.bottom = "auto";
  }

  function clearHoldTimer() {
    if (holdTimer !== null) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
  }

  elements.quickOrb.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") return;

    event.preventDefault();

    orbPointer = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      opened: false
    };

    orbDragging = false;

    clearHoldTimer();
    holdTimer = setTimeout(() => {
      if (!orbPointer || orbPointer.moved) return;

      orbPointer.opened = true;
      openWheel();
    }, 500);
  });

  window.addEventListener("pointermove", (event) => {
    if (!orbPointer || event.pointerId !== orbPointer.id) return;

    const distance = Math.hypot(
      event.clientX - orbPointer.startX,
      event.clientY - orbPointer.startY
    );

    if (distance > 9 && !orbPointer.moved) {
      orbPointer.moved = true;
      orbDragging = true;
      clearHoldTimer();

      if (wheelOpen) closeWheel();
    }

    if (orbDragging) {
      event.preventDefault();
      moveOrb(event.clientX, event.clientY);
    }
  }, { passive: false });

  window.addEventListener("pointerup", (event) => {
    if (!orbPointer || event.pointerId !== orbPointer.id) return;

    clearHoldTimer();

    if (orbDragging) {
      saveOrbPosition();
    }

    orbPointer = null;
    orbDragging = false;
  });

  window.addEventListener("pointercancel", () => {
    clearHoldTimer();
    orbPointer = null;
    orbDragging = false;
  });

  elements.quickOrb.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      wheelOpen ? closeWheel() : openWheel();
    }
  });

  document.addEventListener("pointerdown", (event) => {
    if (!wheelOpen) return;

    if (
      !elements.quickWheel.contains(event.target) &&
      !elements.quickOrb.contains(event.target)
    ) {
      closeWheel();
    }
  });

  window.addEventListener("resize", () => {
    closeWheel();

    const orb = elements.quickOrb;
    if (!orb.style.left || !orb.style.top) return;

    const rect = orb.getBoundingClientRect();
    moveOrb(
      Math.min(window.innerWidth - rect.width / 2 - 6, rect.left + rect.width / 2),
      Math.min(window.innerHeight - rect.height / 2 - 6, rect.top + rect.height / 2)
    );

    saveOrbPosition();
  });

  // Main event listeners

  elements.switchButton.addEventListener("click", switchNext);
  elements.pauseButton.addEventListener("click", togglePause);
  elements.addButton.addEventListener("click", openAddForm);
  elements.cancelAdd.addEventListener("click", closeAddForm);

  elements.addForm.addEventListener("submit", (event) => {
    event.preventDefault();
    addTask(elements.taskInput.value);
  });

  elements.resetAllButton.addEventListener("click", resetAllTimes);
  elements.helpButton.addEventListener("click", openHelp);
  elements.closeHelp.addEventListener("click", closeHelp);

  elements.helpDialog.addEventListener("click", (event) => {
    if (event.target === elements.helpDialog) closeHelp();
  });

  document.addEventListener("keydown", handleKeyboard);

  // Initialize

  loadData();
  restoreOrbPosition();
  render();

  setInterval(() => {
    if (activeId && runningSince !== null) {
      render();
    }
  }, 250);

  window.addEventListener("beforeunload", saveData);
})();


(() => {
  "use strict";

  const STORAGE_KEY = "switchboard-data-v1";
  const ORB_POSITION_KEY = "switchboard-orb-position-v1";
  const APPEARANCE_KEY = "switchboard-appearance-v1";
  const DB_NAME = "switchboard-assets";
  const DB_STORE = "appearance";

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
 quickWheel: $("#quickWheel"),

 appearanceButton: $("#appearanceButton"),
 appearanceDialog: $("#appearanceDialog"),
 closeAppearance: $("#closeAppearance"),
 backgroundImageFile: $("#backgroundImageFile"),
 backgroundImageUrl: $("#backgroundImageUrl"),
 applyBackgroundUrl: $("#applyBackgroundUrl"),
 backgroundPreview: $("#backgroundPreview"),
 backgroundPreviewImage: $("#backgroundPreviewImage"),
 backgroundOpacity: $("#backgroundOpacity"),
 backgroundOpacityValue: $("#backgroundOpacityValue"),
 removeBackground: $("#removeBackground"),
 autoPalette: $("#autoPalette"),
 regeneratePalette: $("#regeneratePalette"),
 resetAppearance: $("#resetAppearance")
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

  let appearance = {
    image: null,
    imageUrl: "",
    opacity: 30,
    autoPalette: true,
    colors: [],
    customColors: []
  };

  let appearanceDB = null;

  const makeId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;


  // =========================================================
  // IndexedDB
  // =========================================================

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) {
        reject(new Error("IndexedDB unavailable"));
        return;
      }

      const request = indexedDB.open(DB_NAME, 1);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE);
        }
      };

      request.onsuccess = () => {
        appearanceDB = request.result;
        resolve(appearanceDB);
      };

      request.onerror = () => reject(request.error);
    });
  }

  function dbSet(key, value) {
    return new Promise((resolve, reject) => {
      if (!appearanceDB) {
        reject(new Error("Database unavailable"));
        return;
      }

      const transaction = appearanceDB.transaction(
        DB_STORE,
        "readwrite"
      );

      transaction.objectStore(DB_STORE).put(value, key);

      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
  }

  function dbGet(key) {
    return new Promise((resolve, reject) => {
      if (!appearanceDB) {
        reject(new Error("Database unavailable"));
        return;
      }

      const transaction = appearanceDB.transaction(
        DB_STORE,
        "readonly"
      );

      const request = transaction.objectStore(DB_STORE).get(key);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function dbDelete(key) {
    return new Promise((resolve, reject) => {
      if (!appearanceDB) {
        reject(new Error("Database unavailable"));
        return;
      }

      const transaction = appearanceDB.transaction(
        DB_STORE,
        "readwrite"
      );

      transaction.objectStore(DB_STORE).delete(key);

      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
  }


  // =========================================================
  // Task timers
  // =========================================================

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

      const activeTask = tasks.find(
        (task) => task.id === activeId
      );

      if (!activeTask || activeTask.frozen) {
        activeId = null;
        runningSince = null;
      } else {
        const savedStart = Number(data.runningSince);

        runningSince =
        Number.isFinite(savedStart) && savedStart > 0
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
    const isRunning = Boolean(
      activeTask && runningSince !== null
    );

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

    elements.taskList
    .querySelectorAll(".task-row")
    .forEach((row) => row.remove());

    tasks.forEach((task) => {
      const row = document.createElement("div");

      row.className = "task-row";
      row.dataset.id = task.id;

      if (task.id === selectedId) {
        row.classList.add("selected");
      }

      if (task.id === activeId && runningSince !== null) {
        row.classList.add("running");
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

    const currentIndex = eligible.findIndex(
      (task) => task.id === activeId
    );

    const next = eligible[
      (currentIndex + 1 + eligible.length) % eligible.length
    ];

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

      if (current) {
        current.elapsed += Date.now() - runningSince;
      }

      runningSince = null;

    } else {
      const task =
      tasks.find(
        (item) => item.id === selectedId && !item.frozen
      ) ||
      tasks.find((item) => !item.frozen);

      if (task) startTask(task);
    }

    render();
    saveData();
  }

  // NEW: Automatically activate every newly created task.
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

    // startTask() automatically pauses the previous task,
    // preserves its elapsed time and starts this new task.
    startTask(task);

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
      selectedId =
      tasks[index]?.id ||
      tasks[index - 1]?.id ||
      null;
    }

    render();
    saveData();
  }

  function undoDelete() {
    if (!undoTask) return;

    const existing = tasks.some(
      (task) => task.id === undoTask.id
    );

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

    const index = tasks.findIndex(
      (task) => task.id === selectedId
    );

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

    if (activeId && runningSince !== null) {
      runningSince = Date.now();
    }

    render();
    saveData();
  }


  // =========================================================
  // Appearance settings
  // =========================================================

  function openAppearance() {
    if (elements.appearanceDialog.showModal) {
      elements.appearanceDialog.showModal();
    } else {
      elements.appearanceDialog.setAttribute("open", "");
    }
  }

  function closeAppearance() {
    if (elements.appearanceDialog.close) {
      elements.appearanceDialog.close();
    } else {
      elements.appearanceDialog.removeAttribute("open");
    }
  }

  function saveAppearanceMetadata() {
    const metadata = {
      imageUrl: appearance.imageUrl,
      opacity: appearance.opacity,
      autoPalette: appearance.autoPalette,
      colors: appearance.colors,
      customColors: appearance.customColors
    };

    try {
      localStorage.setItem(
        APPEARANCE_KEY,
        JSON.stringify(metadata)
      );
    } catch {
      console.warn("Could not save appearance settings.");
    }
  }

  function loadAppearanceMetadata() {
    try {
      const raw = localStorage.getItem(APPEARANCE_KEY);

      if (!raw) return;

      const saved = JSON.parse(raw);

      appearance.imageUrl = saved.imageUrl || "";
      appearance.opacity = Number.isFinite(saved.opacity)
      ? saved.opacity
      : 30;

      appearance.autoPalette = saved.autoPalette !== false;

      appearance.colors = Array.isArray(saved.colors)
      ? saved.colors.slice(0, 5)
      : [];

      appearance.customColors = Array.isArray(saved.customColors)
      ? saved.customColors.slice(0, 5)
      : [];

    } catch {
      console.warn("Could not load appearance settings.");
    }
  }

  async function saveAppearanceImage(image) {
    try {
      await dbSet("backgroundImage", image);
      appearance.image = image;
    } catch {
      alert(
        "Could not save the image. Browser storage may be unavailable or full."
      );
    }
  }

  async function restoreAppearanceImage() {
    try {
      const image = await dbGet("backgroundImage");

      if (image) {
        appearance.image = image;
      }
    } catch {
      console.warn("Could not restore background image.");
    }
  }

  function hexToRgb(hex) {
    const value = hex.replace("#", "");

    return {
      r: parseInt(value.slice(0, 2), 16),
 g: parseInt(value.slice(2, 4), 16),
 b: parseInt(value.slice(4, 6), 16)
    };
  }

  function rgbToHex(r, g, b) {
    return "#" + [r, g, b]
    .map((value) =>
    Math.round(value).toString(16).padStart(2, "0")
    )
    .join("");
  }

  function rgbToHsl({ r, g, b }) {
    r /= 255;
    g /= 255;
    b /= 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);

    let h = 0;
    let s = 0;

    const l = (max + min) / 2;

    if (max !== min) {
      const d = max - min;

      s = l > 0.5
      ? d / (2 - max - min)
      : d / (max + min);

      switch (max) {
        case r:
          h = (g - b) / d + (g < b ? 6 : 0);
          break;
        case g:
          h = (b - r) / d + 2;
          break;
        default:
          h = (r - g) / d + 4;
      }

      h /= 6;
    }

    return {
      h: h * 360,
      s: s * 100,
      l: l * 100
    };
  }

  function colorDistance(a, b) {
    const A = hexToRgb(a);
    const B = hexToRgb(b);

    return Math.sqrt(
      (A.r - B.r) ** 2 +
      (A.g - B.g) ** 2 +
      (A.b - B.b) ** 2
    );
  }

  function getLuminance(hex) {
    const rgb = hexToRgb(hex);

    const channels = [rgb.r, rgb.g, rgb.b].map((value) => {
      value /= 255;

      return value <= 0.04045
      ? value / 12.92
      : ((value + 0.055) / 1.055) ** 2.4;
    });

    return (
      0.2126 * channels[0] +
      0.7152 * channels[1] +
      0.0722 * channels[2]
    );
  }

  function getContrastColor(hex) {
    return getLuminance(hex) > 0.42
    ? "#101211"
    : "#ffffff";
  }


  // =========================================================
  // Dominant colour extraction
  // =========================================================

  function extractPalette(image) {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", {
      willReadFrequently: true
    });

    if (!context) {
      throw new Error("Canvas unavailable.");
    }

    const maxDimension = 120;

    const scale = Math.min(
      1,
      maxDimension / Math.max(image.width, image.height)
    );

    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));

    context.drawImage(
      image,
      0,
      0,
      canvas.width,
      canvas.height
    );

    const imageData = context.getImageData(
      0,
      0,
      canvas.width,
      canvas.height
    );

    const pixels = [];
    const data = imageData.data;

    for (let i = 0; i < data.length; i += 16) {
      const alpha = data[i + 3];

      if (alpha < 180) continue;

      pixels.push([
        data[i],
        data[i + 1],
        data[i + 2]
      ]);
    }

    if (!pixels.length) {
      throw new Error("No usable pixels found.");
    }

    // K-means clustering.
    const K = 5;

    const centers = [];

    // Initialize with well-separated pixel samples.
    centers.push([...pixels[0]]);

    while (centers.length < K) {
      let bestPixel = pixels[0];
      let bestDistance = -1;

      for (const pixel of pixels) {
        const distance = Math.min(
          ...centers.map((center) =>
          (pixel[0] - center[0]) ** 2 +
          (pixel[1] - center[1]) ** 2 +
          (pixel[2] - center[2]) ** 2
          )
        );

        if (distance > bestDistance) {
          bestDistance = distance;
          bestPixel = pixel;
        }
      }

      centers.push([...bestPixel]);
    }

    const assignments = new Array(pixels.length).fill(0);
    const counts = new Array(K).fill(0);

    for (let iteration = 0; iteration < 12; iteration++) {
      const sums = Array.from(
        { length: K },
        () => [0, 0, 0]
      );

      counts.fill(0);

      for (let i = 0; i < pixels.length; i++) {
        const pixel = pixels[i];

        let nearest = 0;
        let minDistance = Infinity;

        for (let k = 0; k < K; k++) {
          const center = centers[k];

          const distance =
          (pixel[0] - center[0]) ** 2 +
          (pixel[1] - center[1]) ** 2 +
          (pixel[2] - center[2]) ** 2;

          if (distance < minDistance) {
            minDistance = distance;
            nearest = k;
          }
        }

        assignments[i] = nearest;

        counts[nearest]++;

        sums[nearest][0] += pixel[0];
        sums[nearest][1] += pixel[1];
        sums[nearest][2] += pixel[2];
      }

      for (let k = 0; k < K; k++) {
        if (!counts[k]) continue;

        centers[k] = sums[k].map(
          (value) => value / counts[k]
        );
      }
    }

    // Convert clusters to colours and remove near-duplicates.
    let colors = centers
    .map((center, index) => ({
      hex: rgbToHex(...center),
                             weight: counts[index]
    }))
    .filter((item) => item.weight > 0)
    .sort((a, b) => b.weight - a.weight);

    const distinct = [];

    for (const color of colors) {
      if (
        distinct.every(
          (existing) =>
          colorDistance(color.hex, existing.hex) > 38
        )
      ) {
        distinct.push(color);
      }
    }

    // If clustering produced fewer than five distinct colours,
    // retain the remaining clusters rather than inventing colours.
    for (const color of colors) {
      if (distinct.length >= 5) break;

      if (!distinct.some((item) => item.hex === color.hex)) {
        distinct.push(color);
      }
    }

    return distinct.slice(0, 5).map((item) => item.hex);
  }


  // =========================================================
  // Palette arrangement
  // =========================================================

  function arrangePalette(colors) {
    if (!colors.length) return [];

    const remaining = [...colors];

    const arranged = [];

    // 1. Primary: most visually prominent colour.
    const primary = remaining.shift();
    arranged.push(primary);

    // 2. Secondary: most different from primary.
    let index = 0;
    let maxDistance = -1;

    remaining.forEach((color, i) => {
      const distance = colorDistance(primary, color);

      if (distance > maxDistance) {
        maxDistance = distance;
        index = i;
      }
    });

    arranged.push(remaining.splice(index, 1)[0]);

    // 3–5. Select remaining colours by visual distinction.
    while (remaining.length) {
      let bestIndex = 0;
      let bestScore = -1;

      remaining.forEach((color, i) => {
        const minDistance = Math.min(
          ...arranged.map((existing) =>
          colorDistance(color, existing)
          )
        );

        const hsl = rgbToHsl(hexToRgb(color));

        // Slight preference for saturated colours.
        const score = minDistance + hsl.s * 0.15;

        if (score > bestScore) {
          bestScore = score;
          bestIndex = i;
        }
      });

      arranged.push(remaining.splice(bestIndex, 1)[0]);
    }

    return arranged;
  }

  function applyPalette(colors) {
    if (!colors.length) return;

    const root = document.documentElement;

    const labels = [
      "primary",
      "secondary",
      "accent",
      "surface",
      "highlight"
    ];

    colors.forEach((color, index) => {
      const hex = color.toUpperCase();

      root.style.setProperty(
        `--palette-${index + 1}`,
        hex
      );

      root.style.setProperty(
        `--${labels[index]}`,
        hex
      );

      root.style.setProperty(
        `--palette-text-${index + 1}`,
        getContrastColor(hex)
      );

      const swatch = $(`#paletteColor${index + 1}`);
      const input = $(`#paletteInput${index + 1}`);

      if (swatch) {
        swatch.style.backgroundColor = hex;
      }

      if (input) {
        input.value = hex;
      }
    });
  }

  function updatePaletteUI() {
    if (!appearance.colors.length) return;

    const colors = appearance.colors.map(
      (color, index) =>
      appearance.customColors[index] || color
    );

    applyPalette(colors);
  }


  // =========================================================
  // Background image
  // =========================================================

  function applyBackground() {
    const image = appearance.image || appearance.imageUrl;

    if (!image) {
      document.body.style.backgroundImage = "";
      document.body.style.backgroundRepeat = "";
      document.body.style.backgroundSize = "";

      document.documentElement.style.removeProperty(
        "--background-opacity"
      );

      return;
    }

    const opacity = Math.max(
      0,
      Math.min(100, appearance.opacity)
    ) / 100;

    // Dark overlay keeps existing text legible.
    const overlay = 1 - opacity;

    document.body.style.backgroundImage =
    `linear-gradient(
      rgba(16, 18, 17, ${overlay}),
                     rgba(16, 18, 17, ${overlay})
    ), url("${image}")`;

    document.body.style.backgroundRepeat = "repeat";
    document.body.style.backgroundSize = "auto";

    document.documentElement.style.setProperty(
      "--background-opacity",
      String(opacity)
    );
  }

  function updateBackgroundPreview() {
    if (appearance.image || appearance.imageUrl) {
      elements.backgroundPreview.hidden = false;

      elements.backgroundPreviewImage.src =
      appearance.image || appearance.imageUrl;

    } else {
      elements.backgroundPreview.hidden = true;
      elements.backgroundPreviewImage.removeAttribute("src");
    }
  }

  async function processImage(source, isURL = false) {
    return new Promise((resolve, reject) => {
      const image = new Image();

      if (isURL) {
        image.crossOrigin = "anonymous";
      }

      image.onload = async () => {
        appearance.imageUrl = isURL ? source : "";

        if (!isURL) {
          await saveAppearanceImage(source);
        }

        applyBackground();
        updateBackgroundPreview();

        if (appearance.autoPalette) {
          try {
            const colors = extractPalette(image);

            appearance.colors = arrangePalette(colors);
            appearance.customColors = [];

            updatePaletteUI();
          } catch (error) {
            console.warn(
              "Could not extract palette:",
              error
            );

            if (isURL) {
              alert(
                "The image loaded, but its colours could not be extracted. The image host may block canvas access through CORS."
              );
            }
          }
        }

        saveAppearanceMetadata();

        resolve();
      };

      image.onerror = () => {
        reject(
          new Error("Could not load the image.")
        );
      };

      image.src = source;
    });
  }

  async function uploadBackground(file) {
    if (!file || !file.type.startsWith("image/")) {
      alert("Please select a valid image.");
      return;
    }

    const reader = new FileReader();

    reader.onload = async () => {
      try {
        await processImage(reader.result, false);
      } catch (error) {
        alert(error.message);
      }
    };

    reader.onerror = () => {
      alert("Could not read the selected image.");
    };

    reader.readAsDataURL(file);
  }

  async function applyBackgroundURL() {
    const url = elements.backgroundImageUrl.value.trim();

    if (!url) return;

    try {
      await processImage(url, true);
    } catch {
      alert("Could not load the image URL.");
    }
  }

  async function removeBackground() {
    appearance.image = null;
    appearance.imageUrl = "";

    try {
      await dbDelete("backgroundImage");
    } catch {
      // Continue removing the background from the interface.
    }

    applyBackground();
    updateBackgroundPreview();

    saveAppearanceMetadata();
  }


  // =========================================================
  // Appearance event handlers
  // =========================================================

  function initializeAppearanceControls() {
    elements.appearanceButton.addEventListener(
      "click",
      openAppearance
    );

    elements.closeAppearance.addEventListener(
      "click",
      closeAppearance
    );

    elements.appearanceDialog.addEventListener(
      "click",
      (event) => {
        if (event.target === elements.appearanceDialog) {
          closeAppearance();
        }
      }
    );

    elements.backgroundImageFile.addEventListener(
      "change",
      (event) => {
        const file = event.target.files?.[0];

        if (file) uploadBackground(file);

        event.target.value = "";
      }
    );

    elements.applyBackgroundUrl.addEventListener(
      "click",
      applyBackgroundURL
    );

    elements.backgroundImageUrl.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          applyBackgroundURL();
        }
      }
    );

    elements.backgroundOpacity.addEventListener(
      "input",
      () => {
        appearance.opacity = Number(
          elements.backgroundOpacity.value
        );

        elements.backgroundOpacityValue.textContent =
        `${appearance.opacity}%`;

        applyBackground();
        saveAppearanceMetadata();
      }
    );

    elements.removeBackground.addEventListener(
      "click",
      removeBackground
    );

    elements.autoPalette.addEventListener(
      "change",
      () => {
        appearance.autoPalette =
        elements.autoPalette.checked;

        saveAppearanceMetadata();
      }
    );

    elements.regeneratePalette.addEventListener(
      "click",
      async () => {
        const source =
        appearance.image || appearance.imageUrl;

        if (!source) {
          alert("Select a background image first.");
          return;
        }

        try {
          const image = new Image();

          if (appearance.imageUrl) {
            image.crossOrigin = "anonymous";
          }

          image.onload = () => {
            try {
              appearance.colors = arrangePalette(
                extractPalette(image)
              );

              appearance.customColors = [];

              updatePaletteUI();
              saveAppearanceMetadata();

            } catch {
              alert(
                "Could not extract colours from this image."
              );
            }
          };

          image.onerror = () => {
            alert("Could not load the image.");
          };

          image.src = source;

        } catch {
          alert("Palette generation failed.");
        }
      }
    );

    for (let i = 1; i <= 5; i++) {
      const input = $(`#paletteInput${i}`);

      input.addEventListener("input", () => {
        appearance.customColors[i - 1] = input.value;

        const colors = appearance.colors.map(
          (color, index) =>
          appearance.customColors[index] || color
        );

        updatePaletteUI();
        applyPalette(colors);
        saveAppearanceMetadata();
      });
    }

    elements.resetAppearance.addEventListener(
      "click",
      async () => {
        const confirmed = window.confirm(
          "Reset all appearance settings?"
        );

        if (!confirmed) return;

        appearance = {
          image: null,
          imageUrl: "",
          opacity: 30,
          autoPalette: true,
          colors: [],
          customColors: []
        };

        try {
          await dbDelete("backgroundImage");
        } catch {
          // Continue with the reset.
        }

        localStorage.removeItem(APPEARANCE_KEY);

        document.body.style.backgroundImage = "";

        document.documentElement.style.removeProperty(
          "--background-opacity"
        );

        for (let i = 1; i <= 5; i++) {
          document.documentElement.style.removeProperty(
            `--palette-${i}`
          );
        }

        elements.backgroundImageUrl.value = "";
        elements.backgroundOpacity.value = 30;
        elements.backgroundOpacityValue.textContent = "30%";
        elements.autoPalette.checked = true;

        updateBackgroundPreview();

        closeAppearance();
      }
    );
  }

  async function initializeAppearance() {
    loadAppearanceMetadata();

    try {
      await openDatabase();
      await restoreAppearanceImage();
    } catch {
      console.warn(
        "IndexedDB unavailable. Uploaded images may not persist."
      );
    }

    elements.backgroundImageUrl.value =
    appearance.imageUrl;

    elements.backgroundOpacity.value =
    appearance.opacity;

    elements.backgroundOpacityValue.textContent =
    `${appearance.opacity}%`;

    elements.autoPalette.checked =
    appearance.autoPalette;

    applyBackground();
    updateBackgroundPreview();

    if (appearance.colors.length) {
      updatePaletteUI();
    } else if (appearance.image || appearance.imageUrl) {
      const source = appearance.image || appearance.imageUrl;

      try {
        await processImage(source, Boolean(appearance.imageUrl));
      } catch {
        console.warn("Could not restore image palette.");
      }
    }
  }


  // =========================================================
  // Help and keyboard shortcuts
  // =========================================================

  function openHelp() {
    if (elements.helpDialog.showModal) {
      elements.helpDialog.showModal();
    } else {
      elements.helpDialog.setAttribute("open", "");
    }
  }

  function closeHelp() {
    if (elements.helpDialog.close) {
      elements.helpDialog.close();
    } else {
      elements.helpDialog.removeAttribute("open");
    }
  }

  function isTypingTarget(target) {
    return target instanceof HTMLElement &&
    (
      target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(
        target.tagName
      )
    );
  }

  function handleKeyboard(event) {
    if (isTypingTarget(event.target)) return;

    if (event.key === "Escape") {
      if (elements.helpDialog.open) closeHelp();

      if (elements.appearanceDialog.open) {
        closeAppearance();
      }

      if (!elements.addForm.hidden) closeAddForm();

      closeWheel();
      return;
    }

    if (
      elements.helpDialog.open ||
      elements.appearanceDialog.open
    ) {
      return;
    }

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


  // =========================================================
  // Floating mobile quick-action orb
  // =========================================================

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
    {
      id: "delete",
      label: "Delete",
      icon: "×",
      action: deleteSelectedTask
    },
    {
      id: "pause",
      label: "Pause",
      icon: "Ⅱ",
      action: togglePause
    }
  ];

  function updateWheelButtons() {
    if (!elements.quickWheel) return;

    const currentFreeze = tasks.find(
      (task) => task.id === selectedId
    );

    const freezeAction = wheelActions.find(
      (item) => item.id === "freeze"
    );

    if (freezeAction) {
      freezeAction.label = currentFreeze?.frozen
      ? "Unfreeze"
      : "Freeze";

      freezeAction.icon = currentFreeze?.frozen
      ? "↻"
      : "❄";
    }

    const pauseAction = wheelActions.find(
      (item) => item.id === "pause"
    );

    if (pauseAction) {
      pauseAction.label =
      activeId && runningSince !== null
      ? "Pause"
      : "Resume";

      pauseAction.icon =
      activeId && runningSince !== null
      ? "Ⅱ"
      : "▶";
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
    const rect = elements.quickOrb.getBoundingClientRect();

    const size = 230;
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const left = Math.max(
      8,
      Math.min(
        window.innerWidth - size - 8,
        centerX - size / 2
      )
    );

    const top = Math.max(
      8,
      Math.min(
        window.innerHeight - size - 8,
        centerY - size / 2
      )
    );

    elements.quickWheel.style.left = `${left}px`;
    elements.quickWheel.style.top = `${top}px`;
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
      ) {
        return;
      }

      const orb = elements.quickOrb;

      const maxLeft = window.innerWidth - orb.offsetWidth - 6;
      const maxTop = window.innerHeight - orb.offsetHeight - 6;

      const left = Math.max(
        6,
        Math.min(maxLeft, position.left)
      );

      const top = Math.max(
        6,
        Math.min(maxTop, position.top)
      );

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
      Math.min(
        window.innerWidth - rect.width - 6,
        clientX - rect.width / 2
      )
    );

    const top = Math.max(
      6,
      Math.min(
        window.innerHeight - rect.height - 6,
        clientY - rect.height / 2
      )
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
    if (!orbPointer || event.pointerId !== orbPointer.id) {
      return;
    }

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
    if (!orbPointer || event.pointerId !== orbPointer.id) {
      return;
    }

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
      Math.min(
        window.innerWidth - rect.width / 2 - 6,
        rect.left + rect.width / 2
      ),
      Math.min(
        window.innerHeight - rect.height / 2 - 6,
        rect.top + rect.height / 2
      )
    );

    saveOrbPosition();
  });


  // =========================================================
  // Main event listeners
  // =========================================================

  elements.switchButton.addEventListener(
    "click",
    switchNext
  );

  elements.pauseButton.addEventListener(
    "click",
    togglePause
  );

  elements.addButton.addEventListener(
    "click",
    openAddForm
  );

  elements.cancelAdd.addEventListener(
    "click",
    closeAddForm
  );

  elements.addForm.addEventListener("submit", (event) => {
    event.preventDefault();
    addTask(elements.taskInput.value);
  });

  elements.resetAllButton.addEventListener(
    "click",
    resetAllTimes
  );

  elements.helpButton.addEventListener(
    "click",
    openHelp
  );

  elements.closeHelp.addEventListener(
    "click",
    closeHelp
  );

  elements.helpDialog.addEventListener("click", (event) => {
    if (event.target === elements.helpDialog) {
      closeHelp();
    }
  });

  initializeAppearanceControls();

  document.addEventListener(
    "keydown",
    handleKeyboard
  );


  // =========================================================
  // Initialization
  // =========================================================

  async function initialize() {
    loadData();

    restoreOrbPosition();

    render();

    // Restore appearance independently of task initialization.
    await initializeAppearance();

    setInterval(() => {
      if (activeId && runningSince !== null) {
        render();
      }
    }, 250);
  }

  initialize();

  window.addEventListener("beforeunload", saveData);

})();

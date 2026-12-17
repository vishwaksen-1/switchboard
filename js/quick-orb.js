((app) => {
  "use strict";

  const { ORB_POSITION_KEY } = app.constants;
  const { elements, state, tasks } = app;

  let orbDragging = false;
  let orbPointer = null;
  let holdTimer = null;
  let wheelOpen = false;

  const wheelActions = [
    {
      id: "switch",
      label: "Switch",
      icon: "↻",
      action: () => tasks.switchNext()
    },
    {
      id: "add",
      label: "Add",
      icon: "＋",
      action: () => tasks.openAddForm()
    },
    {
      id: "freeze",
      label: "Freeze",
      icon: "❄",
      action: () => state.selectedId && tasks.toggleFreeze(state.selectedId)
    },
    {
      id: "undo",
      label: "Undo",
      icon: "↶",
      action: () => tasks.undoDelete()
    },
    {
      id: "delete",
      label: "Delete",
      icon: "×",
      action: () => tasks.deleteSelectedTask()
    },
    {
      id: "pause",
      label: "Pause",
      icon: "Ⅱ",
      action: () => tasks.togglePause()
    }
  ];

  function updateWheelButtons() {
    if (!elements.quickWheel) return;

    const currentFreeze = state.tasks.find(
      (task) => task.id === state.selectedId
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
      const running = state.activeId && state.runningSince !== null;

      pauseAction.label = running ? "Pause" : "Resume";
      pauseAction.icon = running ? "Ⅱ" : "▶";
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

  function initializeQuickOrb() {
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
  }

  app.quickOrb = {
    updateWheelButtons,
    openWheel,
    closeWheel,
    restoreOrbPosition,
    initialize: initializeQuickOrb
  };
})(window.Switchboard);

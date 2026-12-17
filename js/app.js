((app) => {
  "use strict";

  const { elements, state, tasks, appearance, shortcuts, quickOrb } = app;

  function bindMainEvents() {
    elements.switchButton.addEventListener(
      "click",
      tasks.switchNext
    );

    elements.pauseButton.addEventListener(
      "click",
      tasks.togglePause
    );

    elements.addButton.addEventListener(
      "click",
      tasks.openAddForm
    );

    elements.cancelAdd.addEventListener(
      "click",
      tasks.closeAddForm
    );

    elements.addForm.addEventListener("submit", (event) => {
      event.preventDefault();
      tasks.addTask(elements.taskInput.value);
    });

    elements.resetAllButton.addEventListener(
      "click",
      tasks.resetAllTimes
    );

    elements.helpButton.addEventListener(
      "click",
      shortcuts.openHelp
    );

    elements.closeHelp.addEventListener(
      "click",
      shortcuts.closeHelp
    );

    elements.helpDialog.addEventListener("click", (event) => {
      if (event.target === elements.helpDialog) {
        shortcuts.closeHelp();
      }
    });

    appearance.initializeControls();
    quickOrb.initialize();

    document.addEventListener(
      "keydown",
      shortcuts.handleKeyboard
    );

    window.addEventListener("beforeunload", tasks.saveData);
  }

  async function initialize() {
    bindMainEvents();

    tasks.loadData();

    quickOrb.restoreOrbPosition();

    tasks.render();

    // Restore appearance independently of task initialization.
    await appearance.initialize();

    setInterval(() => {
      if (state.activeId && state.runningSince !== null) {
        tasks.render();
      }
    }, 250);
  }

  initialize();
})(window.Switchboard);

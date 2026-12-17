((app) => {
  "use strict";

  const { elements, state, tasks, appearance } = app;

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
        appearance.closeAppearance();
      }

      if (!elements.addForm.hidden) tasks.closeAddForm();

      app.quickOrb?.closeWheel();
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
        tasks.switchNext();
        break;

      case "Enter":
        if (elements.addForm.hidden) {
          event.preventDefault();
          tasks.openAddForm();
        }
        break;

      case "Delete":
      case "Backspace":
        event.preventDefault();
        tasks.deleteSelectedTask();
        break;

      case "u":
      case "U":
        tasks.undoDelete();
        break;

      case "f":
      case "F":
        if (state.selectedId) tasks.toggleFreeze(state.selectedId);
        break;

      case "p":
      case "P":
        tasks.togglePause();
        break;

      case "ArrowUp":
        event.preventDefault();
        tasks.selectRelative(-1);
        break;

      case "ArrowDown":
        event.preventDefault();
        tasks.selectRelative(1);
        break;
    }
  }

  app.shortcuts = {
    openHelp,
    closeHelp,
    handleKeyboard
  };
})(window.Switchboard);

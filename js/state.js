window.Switchboard = window.Switchboard || {};

((app) => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);

  app.constants = {
    STORAGE_KEY: "switchboard-data-v1",
    ORB_POSITION_KEY: "switchboard-orb-position-v1",
    APPEARANCE_KEY: "switchboard-appearance-v1",
    DB_NAME: "switchboard-assets",
    DB_STORE: "appearance"
  };

  app.$ = $;

  app.elements = {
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
    doneAppearance: $("#doneAppearance"),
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

  app.state = {
    tasks: [],
    activeId: null,
    selectedId: null,
    runningSince: null,
    undoTask: null,
    undoIndex: -1,
    saveTimeout: null,
    appearance: {
      image: null,
      imageUrl: "",
      imageAverage: null,
      opacity: 30,
      autoPalette: true,
      colors: [],
      customColors: []
    }
  };

  app.makeId = () =>
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
})(window.Switchboard);

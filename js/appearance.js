((app) => {
  "use strict";

  const { APPEARANCE_KEY } = app.constants;
  const { $, elements, state, db, palette } = app;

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
    const { appearance } = state;

    const metadata = {
      imageUrl: appearance.imageUrl,
      imageAverage: appearance.imageAverage,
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
    const { appearance } = state;

    try {
      const raw = localStorage.getItem(APPEARANCE_KEY);

      if (!raw) return;

      const saved = JSON.parse(raw);

      appearance.imageUrl = saved.imageUrl || "";
      appearance.imageAverage = saved.imageAverage || null;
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
      await db.set("backgroundImage", image);
      state.appearance.image = image;
    } catch {
      alert(
        "Could not save the image. Browser storage may be unavailable or full."
      );
    }
  }

  async function restoreAppearanceImage() {
    try {
      const image = await db.get("backgroundImage");

      if (image) {
        state.appearance.image = image;
      }
    } catch {
      console.warn("Could not restore background image.");
    }
  }

  function applyBackground() {
    const { appearance } = state;
    const image = appearance.image || appearance.imageUrl;
    const root = document.documentElement;

    document.body.style.backgroundImage = "";
    document.body.style.backgroundRepeat = "";
    document.body.style.backgroundSize = "";

    if (!image) {
      root.style.removeProperty("--background-image");
      root.style.removeProperty("--background-opacity");
      document.body.classList.remove("has-bg-image");
      palette.applyAdaptiveTheme();
      return;
    }

    const opacity = Math.max(
      0,
      Math.min(100, appearance.opacity)
    ) / 100;

    const escaped = String(image).replace(/["\\]/g, "\\$&");

    root.style.setProperty("--background-image", `url("${escaped}")`);
    root.style.setProperty("--background-opacity", String(opacity));
    document.body.classList.add("has-bg-image");

    palette.applyAdaptiveTheme();
  }

  function updateBackgroundPreview() {
    const { appearance } = state;
    const hasImage = Boolean(appearance.image || appearance.imageUrl);

    if (hasImage) {
      elements.backgroundPreview.hidden = false;
      elements.backgroundPreviewImage.src =
        appearance.image || appearance.imageUrl;
    } else {
      elements.backgroundPreview.hidden = true;
      elements.backgroundPreviewImage.removeAttribute("src");
    }

    if (elements.removeBackground) {
      elements.removeBackground.hidden = !hasImage;
    }

    if (elements.regeneratePalette) {
      elements.regeneratePalette.disabled = !hasImage;
    }
  }

  async function processImage(source, isURL = false) {
    const { appearance } = state;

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

        try {
          appearance.imageAverage = palette.sampleImageAverage(image);
        } catch {
          appearance.imageAverage = null;
        }

        if (appearance.autoPalette) {
          try {
            const colors = palette.extractPalette(image);

            appearance.colors = palette.arrangePalette(colors);
            appearance.customColors = [];

            palette.updatePaletteUI();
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

        applyBackground();
        updateBackgroundPreview();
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
    state.appearance.image = null;
    state.appearance.imageUrl = "";
    state.appearance.imageAverage = null;

    try {
      await db.delete("backgroundImage");
    } catch {
      // Continue removing the background from the interface.
    }

    elements.backgroundImageUrl.value = "";
    applyBackground();
    updateBackgroundPreview();

    saveAppearanceMetadata();
  }

  function initializeAppearanceControls() {
    elements.appearanceButton.addEventListener(
      "click",
      openAppearance
    );

    elements.closeAppearance.addEventListener(
      "click",
      closeAppearance
    );

    if (elements.doneAppearance) {
      elements.doneAppearance.addEventListener(
        "click",
        closeAppearance
      );
    }

    const uploadLabel = document.querySelector(
      'label[for="backgroundImageFile"]'
    );

    if (uploadLabel) {
      uploadLabel.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          elements.backgroundImageFile.click();
        }
      });
    }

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
        state.appearance.opacity = Number(
          elements.backgroundOpacity.value
        );

        elements.backgroundOpacityValue.textContent =
          `${state.appearance.opacity}%`;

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
        state.appearance.autoPalette =
          elements.autoPalette.checked;

        saveAppearanceMetadata();
      }
    );

    elements.regeneratePalette.addEventListener(
      "click",
      async () => {
        const { appearance } = state;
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
              appearance.imageAverage =
                palette.sampleImageAverage(image);
              appearance.colors = palette.arrangePalette(
                palette.extractPalette(image)
              );

              appearance.customColors = [];

              palette.updatePaletteUI();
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
        state.appearance.customColors[i - 1] = input.value;

        palette.updatePaletteUI();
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

        state.appearance = {
          image: null,
          imageUrl: "",
          imageAverage: null,
          opacity: 30,
          autoPalette: true,
          colors: [],
          customColors: []
        };

        try {
          await db.delete("backgroundImage");
        } catch {
          // Continue with the reset.
        }

        localStorage.removeItem(APPEARANCE_KEY);

        document.body.style.backgroundImage = "";
        document.body.classList.remove("has-bg-image");
        palette.resetThemeTokens();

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
      await db.openDatabase();
      await restoreAppearanceImage();
    } catch {
      console.warn(
        "IndexedDB unavailable. Uploaded images may not persist."
      );
    }

    const { appearance } = state;

    elements.backgroundImageUrl.value =
      appearance.imageUrl;

    elements.backgroundOpacity.value =
      appearance.opacity;

    elements.backgroundOpacityValue.textContent =
      `${appearance.opacity}%`;

    elements.autoPalette.checked =
      appearance.autoPalette;

    if (appearance.colors.length || appearance.customColors.length) {
      palette.updatePaletteUI();
    } else {
      palette.resetThemeTokens();
    }

    applyBackground();
    updateBackgroundPreview();

    if (
      (appearance.image || appearance.imageUrl) &&
      (!appearance.colors.length || !appearance.imageAverage)
    ) {
      const source = appearance.image || appearance.imageUrl;

      try {
        await processImage(source, Boolean(appearance.imageUrl));
      } catch {
        console.warn("Could not restore image palette.");
      }
    }
  }

  app.appearance = {
    openAppearance,
    closeAppearance,
    initializeControls: initializeAppearanceControls,
    initialize: initializeAppearance
  };
})(window.Switchboard);

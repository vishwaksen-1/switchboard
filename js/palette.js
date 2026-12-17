((app) => {
  "use strict";

  const { $, state } = app;

  const DEFAULT_BG = "#101211";
  const DEFAULT_PALETTE = [
    "#c4f06b",
    "#6b9f83",
    "#d6a85c",
    "#343b36",
    "#e0d18a"
  ];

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
        Math.max(0, Math.min(255, Math.round(value)))
          .toString(16)
          .padStart(2, "0")
      )
      .join("");
  }

  function mixHex(hexA, hexB, weightB) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    const w = Math.max(0, Math.min(1, weightB));

    return rgbToHex(
      a.r + (b.r - a.r) * w,
      a.g + (b.g - a.g) * w,
      a.b + (b.b - a.b) * w
    );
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

  function hslToHex(h, s, l) {
    const hue = ((h % 360) + 360) % 360 / 360;
    const sat = Math.max(0, Math.min(100, s)) / 100;
    const lig = Math.max(0, Math.min(100, l)) / 100;

    if (sat === 0) {
      const val = lig * 255;
      return rgbToHex(val, val, val);
    }

    const q = lig < 0.5
      ? lig * (1 + sat)
      : lig + sat - lig * sat;
    const p = 2 * lig - q;

    const hueToRgb = (t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };

    return rgbToHex(
      hueToRgb(hue + 1 / 3) * 255,
      hueToRgb(hue) * 255,
      hueToRgb(hue - 1 / 3) * 255
    );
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

  function getContrastRatio(hexA, hexB) {
    const lumA = getLuminance(hexA);
    const lumB = getLuminance(hexB);
    const bright = Math.max(lumA, lumB);
    const dark = Math.min(lumA, lumB);

    return (bright + 0.05) / (dark + 0.05);
  }

  function getContrastColor(hex) {
    const darkContrast = getContrastRatio("#101211", hex);
    const lightContrast = getContrastRatio("#ffffff", hex);

    return darkContrast >= lightContrast ? "#101211" : "#ffffff";
  }

  function ensureReadableColor(hex, bgList, minContrast) {
    const backgrounds = Array.isArray(bgList) ? bgList : [bgList];
    const minRatio = (candidate) =>
      Math.min(...backgrounds.map((bg) => getContrastRatio(candidate, bg)));

    if (minRatio(hex) >= minContrast) {
      return hex;
    }

    const { h, s, l } = rgbToHsl(hexToRgb(hex));
    const avgBgLum = backgrounds.reduce(
      (sum, bg) => sum + getLuminance(bg),
      0
    ) / backgrounds.length;

    const goLight = avgBgLum <= 0.22;
    let bestHex = goLight ? "#ffffff" : "#101211";
    let bestRatio = minRatio(bestHex);

    const step = goLight ? 2 : -2;
    for (let nextL = l; goLight ? nextL <= 98 : nextL >= 4; nextL += step) {
      const candidate = hslToHex(h, s, nextL);
      const ratio = minRatio(candidate);

      if (ratio >= minContrast) {
        return candidate;
      }

      if (ratio > bestRatio) {
        bestRatio = ratio;
        bestHex = candidate;
      }
    }

    return bestHex;
  }

  function sampleImageAverage(image) {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", {
      willReadFrequently: true
    });

    if (!context) {
      return { hex: DEFAULT_BG, r: 16, g: 18, b: 17, avgLuminance: 0.006 };
    }

    const maxDimension = 64;
    const scale = Math.min(
      1,
      maxDimension / Math.max(image.width, image.height)
    );

    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));

    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let lumSum = 0;
    let count = 0;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      rSum += r;
      gSum += g;
      bSum += b;
      lumSum += getLuminance(rgbToHex(r, g, b));
      count++;
    }

    if (!count) {
      return { hex: DEFAULT_BG, r: 16, g: 18, b: 17, avgLuminance: 0.006 };
    }

    const r = Math.round(rSum / count);
    const g = Math.round(gSum / count);
    const b = Math.round(bSum / count);

    return {
      hex: rgbToHex(r, g, b),
      r,
      g,
      b,
      avgLuminance: lumSum / count
    };
  }

  function getActivePalette() {
    const { appearance } = state;

    return DEFAULT_PALETTE.map(
      (fallback, index) =>
        appearance.customColors[index] ||
        appearance.colors[index] ||
        fallback
    );
  }

  function applyAdaptiveTheme() {
    const root = document.documentElement;
    const { appearance } = state;
    const colors = getActivePalette();

    const hasImage = Boolean(appearance.image || appearance.imageUrl);
    const opacity = hasImage
      ? Math.max(0, Math.min(100, appearance.opacity)) / 100
      : 0;

    const imageHex = appearance.imageAverage?.hex || colors[3] || DEFAULT_BG;
    const effectiveBg = hasImage
      ? mixHex(DEFAULT_BG, imageHex, opacity)
      : DEFAULT_BG;

    const effectiveLum = getLuminance(effectiveBg);
    const isLightBg = hasImage && effectiveLum > 0.2;

    // Negative / complementary hue derived from the perceived background.
    const bgRgb = hexToRgb(effectiveBg);
    const negRgb = {
      r: 255 - bgRgb.r,
      g: 255 - bgRgb.g,
      b: 255 - bgRgb.b
    };
    const negHsl = rgbToHsl(negRgb);
    const tintSat = hasImage ? Math.min(negHsl.s, 22) : 8;

    let bgToken;
    let panelToken;
    let panelHoverToken;
    let lineToken;

    if (isLightBg) {
      root.style.setProperty("color-scheme", "light");
      bgToken = mixHex("#eef1ef", imageHex, 0.14);
      panelToken = mixHex("#f7f9f8", imageHex, 0.08);
      panelHoverToken = mixHex("#e9eeeb", imageHex, 0.1);
      lineToken = "rgba(16, 20, 18, 0.16)";

      root.style.setProperty("--ice", "#0284c7");
      root.style.setProperty("--ice-dim", "rgba(2, 132, 199, 0.14)");
      root.style.setProperty("--danger", "#dc2626");
      root.style.setProperty("--danger-dim", "rgba(220, 38, 38, 0.14)");
      root.style.setProperty("--text-halo", "rgba(255, 255, 255, 0.72)");
    } else {
      root.style.setProperty("color-scheme", "dark");
      bgToken = hasImage
        ? mixHex(DEFAULT_BG, imageHex, Math.min(0.22, opacity * 0.25))
        : DEFAULT_BG;
      panelToken = hasImage
        ? mixHex("#171a18", colors[3] || "#171a18", 0.18)
        : "#171a18";
      panelHoverToken = mixHex(panelToken, "#ffffff", 0.05);
      lineToken = hasImage
        ? "rgba(255, 255, 255, 0.14)"
        : "#292e2a";

      root.style.setProperty("--ice", "#7dd3fc");
      root.style.setProperty("--ice-dim", "rgba(125, 211, 252, 0.16)");
      root.style.setProperty("--danger", "#ed8585");
      root.style.setProperty("--danger-dim", "rgba(237, 133, 133, 0.16)");
      root.style.setProperty("--text-halo", "rgba(0, 0, 0, 0.62)");
    }

    const contrastTargets = [effectiveBg, panelToken];

    let textToken;
    let mutedToken;
    let faintToken;

    if (!hasImage && !appearance.colors.length && !appearance.customColors.length) {
      textToken = "#e8ece8";
      mutedToken = "#858e87";
      faintToken = "#59615b";
    } else if (isLightBg) {
      textToken = ensureReadableColor(
        hslToHex(negHsl.h, tintSat, 10),
        contrastTargets,
        8.5
      );
      mutedToken = ensureReadableColor(
        hslToHex(negHsl.h, tintSat * 0.7, 30),
        contrastTargets,
        4.8
      );
      faintToken = ensureReadableColor(
        hslToHex(negHsl.h, tintSat * 0.5, 42),
        contrastTargets,
        3.6
      );
    } else {
      textToken = ensureReadableColor(
        hslToHex(negHsl.h, tintSat, 93),
        contrastTargets,
        8.5
      );
      mutedToken = ensureReadableColor(
        hslToHex(negHsl.h, tintSat * 0.7, 68),
        contrastTargets,
        4.8
      );
      faintToken = ensureReadableColor(
        hslToHex(negHsl.h, tintSat * 0.5, 56),
        contrastTargets,
        3.5
      );
    }

    root.style.setProperty("--bg", bgToken);
    root.style.setProperty("--panel", panelToken);
    root.style.setProperty("--panel-hover", panelHoverToken);
    root.style.setProperty("--line", lineToken);

    root.style.setProperty("--text", textToken);
    root.style.setProperty("--muted", mutedToken);
    root.style.setProperty("--faint", faintToken);
    root.style.setProperty("--surface-text", textToken);

    const primary = colors[0];
    const accent = colors[2];
    const highlight = colors[4];

    root.style.setProperty("--button-text", getContrastColor(primary));
    root.style.setProperty(
      "--primary-text",
      ensureReadableColor(primary, contrastTargets, 4.5)
    );
    root.style.setProperty(
      "--accent-text",
      ensureReadableColor(accent, contrastTargets, 4.5)
    );
    root.style.setProperty(
      "--highlight-text",
      ensureReadableColor(highlight, contrastTargets, 4.5)
    );
  }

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
    const colors = centers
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

    applyAdaptiveTheme();
  }

  function updatePaletteUI() {
    applyPalette(getActivePalette());
  }

  function resetThemeTokens() {
    const root = document.documentElement;
    const props = [
      "color-scheme",
      "--bg",
      "--panel",
      "--panel-hover",
      "--line",
      "--text",
      "--muted",
      "--faint",
      "--surface-text",
      "--button-text",
      "--primary-text",
      "--accent-text",
      "--highlight-text",
      "--ice",
      "--ice-dim",
      "--danger",
      "--danger-dim",
      "--text-halo",
      "--primary",
      "--secondary",
      "--accent",
      "--surface",
      "--highlight",
      "--background-image",
      "--background-opacity"
    ];

    props.forEach((prop) => root.style.removeProperty(prop));

    for (let i = 1; i <= 5; i++) {
      root.style.removeProperty(`--palette-${i}`);
      root.style.removeProperty(`--palette-text-${i}`);

      const hex = DEFAULT_PALETTE[i - 1].toUpperCase();
      const swatch = $(`#paletteColor${i}`);
      const input = $(`#paletteInput${i}`);

      if (swatch) swatch.style.backgroundColor = hex;
      if (input) input.value = hex;
    }
  }

  app.palette = {
    DEFAULT_PALETTE,
    extractPalette,
    arrangePalette,
    sampleImageAverage,
    applyPalette,
    applyAdaptiveTheme,
    updatePaletteUI,
    resetThemeTokens
  };
})(window.Switchboard);

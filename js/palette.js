((app) => {
  "use strict";

  const { $, state } = app;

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
  }

  function updatePaletteUI() {
    const { appearance } = state;
    if (!appearance.colors.length) return;

    const colors = appearance.colors.map(
      (color, index) =>
        appearance.customColors[index] || color
    );

    applyPalette(colors);
  }

  app.palette = {
    extractPalette,
    arrangePalette,
    applyPalette,
    updatePaletteUI
  };
})(window.Switchboard);

/**
 * KO9MA LAB — Nano Banana / Gemini Watermark Remover Core Engine
 *
 * Reverse Alpha Blending formula & alpha map methodology adapted from
 * GargantuaX/gemini-watermark-remover (MIT License).
 *
 * Original compositing: watermarked = alpha * 255 + (1 - alpha) * original
 * Reverse restoration:  original    = (watermarked - alpha * 255) / (1 - alpha)
 */

(function (global) {
  const ALPHA_NOISE_FLOOR = 3 / 255;
  const ALPHA_THRESHOLD = 0.002;
  const MAX_ALPHA = 0.99;
  const LOGO_VALUE = 255;

  const TEMPLATE_SOURCES = [
    { id: "48_std", label: "48×48 표준 알파맵", size: 48, marginRight: 32, marginBottom: 32, url: "./assets/bg_48.png" },
    { id: "96_std", label: "96×96 고해상도 알파맵", size: 96, marginRight: 64, marginBottom: 64, url: "./assets/bg_96.png" },
    { id: "96_2026", label: "96×96 최신(2026.05) 알파맵", size: 96, marginRight: 64, marginBottom: 64, url: "./assets/bg_96_20260520.png" }
  ];

  const loadedTemplates = [];

  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(new Error(`이미지 로드 실패: ${url}`));
      img.src = url;
    });
  }

  function calculateAlphaMap(bgImageData) {
    const { width, height, data } = bgImageData;
    const alphaMap = new Float32Array(width * height);
    for (let i = 0; i < alphaMap.length; i++) {
      const idx = i * 4;
      const maxChannel = Math.max(data[idx], data[idx + 1], data[idx + 2]);
      alphaMap[i] = maxChannel / 255.0;
    }
    return alphaMap;
  }

  async function initTemplates() {
    if (loadedTemplates.length > 0) return loadedTemplates;
    for (const spec of TEMPLATE_SOURCES) {
      const img = await loadImage(spec.url);
      const c = document.createElement("canvas");
      c.width = spec.size;
      c.height = spec.size;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, spec.size, spec.size);
      const imageData = ctx.getImageData(0, 0, spec.size, spec.size);
      loadedTemplates.push({
        ...spec,
        alphaMap: calculateAlphaMap(imageData)
      });
    }
    return loadedTemplates;
  }

  function getPositionForTemplate(width, height, tpl) {
    return {
      x: width - tpl.marginRight - tpl.size,
      y: height - tpl.marginBottom - tpl.size,
      width: tpl.size,
      height: tpl.size
    };
  }

  /**
   * Normalized Cross-Correlation between image luminance and alpha template
   * to automatically choose the best matching watermark size/version.
   */
  function computeSpatialCorrelation(imageData, alphaMap, pos) {
    const { x, y, width, height } = pos;
    if (x < 0 || y < 0 || x + width > imageData.width || y + height > imageData.height) {
      return -1;
    }
    const n = width * height;
    let sumImg = 0;
    let sumAlpha = 0;
    const lum = new Float32Array(n);

    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const imgIdx = ((y + row) * imageData.width + (x + col)) * 4;
        const idx = row * width + col;
        const l = 0.299 * imageData.data[imgIdx] + 0.587 * imageData.data[imgIdx + 1] + 0.114 * imageData.data[imgIdx + 2];
        lum[idx] = l;
        sumImg += l;
        sumAlpha += alphaMap[idx];
      }
    }

    const meanImg = sumImg / n;
    const meanAlpha = sumAlpha / n;
    let num = 0;
    let denImg = 0;
    let denAlpha = 0;

    for (let i = 0; i < n; i++) {
      const di = lum[i] - meanImg;
      const da = alphaMap[i] - meanAlpha;
      num += di * da;
      denImg += di * di;
      denAlpha += da * da;
    }

    const denom = Math.sqrt(denImg * denAlpha);
    return denom > 1e-6 ? num / denom : 0;
  }

  function selectBestTemplate(imageData) {
    const prefer96 = imageData.width > 1024 && imageData.height > 1024;
    let best = null;
    let bestScore = -Infinity;

    for (const tpl of loadedTemplates) {
      const pos = getPositionForTemplate(imageData.width, imageData.height, tpl);
      if (pos.x < 0 || pos.y < 0) continue;
      let score = computeSpatialCorrelation(imageData, tpl.alphaMap, pos);
      // Slight tie-breaker toward the resolution-standard rule
      if ((prefer96 && tpl.size === 96) || (!prefer96 && tpl.size === 48)) {
        score += 0.03;
      }
      if (score > bestScore) {
        bestScore = score;
        best = { template: tpl, position: pos, score };
      }
    }

    if (!best) {
      const fallback = loadedTemplates[0];
      return {
        template: fallback,
        position: {
          x: Math.max(0, imageData.width - fallback.size),
          y: Math.max(0, imageData.height - fallback.size),
          width: Math.min(fallback.size, imageData.width),
          height: Math.min(fallback.size, imageData.height)
        },
        score: 0
      };
    }
    return best;
  }

  function applyReverseAlphaBlending(imageData, alphaMap, position, alphaGain = 1.0) {
    const { x, y, width, height } = position;
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const imgIdx = ((y + row) * imageData.width + (x + col)) * 4;
        const alphaIdx = row * width + col;
        const rawAlpha = alphaMap[alphaIdx];
        const signalAlpha = Math.max(0, rawAlpha - ALPHA_NOISE_FLOOR) * alphaGain;

        if (signalAlpha < ALPHA_THRESHOLD) continue;

        const alpha = Math.min(rawAlpha * alphaGain, MAX_ALPHA);
        const oneMinusAlpha = 1.0 - alpha;

        for (let c = 0; c < 3; c++) {
          const watermarked = imageData.data[imgIdx + c];
          const original = (watermarked - alpha * LOGO_VALUE) / oneMinusAlpha;
          imageData.data[imgIdx + c] = Math.max(0, Math.min(255, Math.round(original)));
        }
      }
    }
  }

  /**
   * Process an HTMLImageElement or HTMLCanvasElement with auto template detection
   */
  function processAutoRemoval(sourceCanvas, alphaGain = 1.0) {
    const t0 = performance.now();
    const outCanvas = document.createElement("canvas");
    outCanvas.width = sourceCanvas.width;
    outCanvas.height = sourceCanvas.height;
    const ctx = outCanvas.getContext("2d");
    ctx.drawImage(sourceCanvas, 0, 0);

    const imageData = ctx.getImageData(0, 0, outCanvas.width, outCanvas.height);
    const match = selectBestTemplate(imageData);
    applyReverseAlphaBlending(imageData, match.template.alphaMap, match.position, alphaGain);
    ctx.putImageData(imageData, 0, 0);

    const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
    return {
      canvas: outCanvas,
      template: match.template,
      position: match.position,
      score: match.score,
      elapsedMs
    };
  }

  /**
   * Simple multi-pass boundary diffusion inpainting for manual brush eraser mode
   */
  function inpaintMaskedRegion(imageData, maskData, iterations = 36) {
    const { width, height, data } = imageData;
    const mask = new Uint8Array(width * height);
    let maskedCount = 0;

    for (let i = 0; i < mask.length; i++) {
      if (maskData.data[i * 4 + 3] > 20) {
        mask[i] = 1;
        maskedCount++;
      }
    }
    if (maskedCount === 0) return imageData;

    // Initialize masked pixels from nearest boundary inward (onion-peel)
    const filled = new Uint8Array(width * height);
    for (let i = 0; i < mask.length; i++) {
      filled[i] = mask[i] ? 0 : 1;
    }

    let remaining = maskedCount;
    let safety = 0;
    while (remaining > 0 && safety < 200) {
      safety++;
      const nextFilled = [];
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const i = y * width + x;
          if (filled[i]) continue;
          let r = 0, g = 0, b = 0, cnt = 0;
          const neighbors = [i - 1, i + 1, i - width, i + width];
          for (const ni of neighbors) {
            if (filled[ni]) {
              const p = ni * 4;
              r += data[p];
              g += data[p + 1];
              b += data[p + 2];
              cnt++;
            }
          }
          if (cnt > 0) {
            const p = i * 4;
            data[p] = Math.round(r / cnt);
            data[p + 1] = Math.round(g / cnt);
            data[p + 2] = Math.round(b / cnt);
            nextFilled.push(i);
          }
        }
      }
      if (nextFilled.length === 0) break;
      for (const idx of nextFilled) {
        filled[idx] = 1;
        remaining--;
      }
    }

    // Smooth masked interior with harmonic diffusion passes
    const copy = new Uint8ClampedArray(data);
    for (let it = 0; it < iterations; it++) {
      copy.set(data);
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const i = y * width + x;
          if (!mask[i]) continue;
          const p = i * 4;
          const pl = (i - 1) * 4;
          const pr = (i + 1) * 4;
          const pu = (i - width) * 4;
          const pd = (i + width) * 4;
          for (let c = 0; c < 3; c++) {
            data[p + c] = Math.round((copy[pl + c] + copy[pr + c] + copy[pu + c] + copy[pd + c]) * 0.25);
          }
        }
      }
    }
    return imageData;
  }

  /**
   * Generates a rich 1280x960 demo image with an authentic Gemini/Nano Banana
   * 96x96 watermark composited via exact forward alpha blending so visitors can
   * immediately test lossless restoration with 1 click.
   */
  function generateDemoWatermarkedCanvas() {
    const w = 1280;
    const h = 960;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");

    // Warm sunset studio scene with layered geometric landscape & texture
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#1e1b4b");
    sky.addColorStop(0.45, "#7c2d12");
    sky.addColorStop(0.75, "#ea580c");
    sky.addColorStop(1, "#0f172a");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Sun glow
    const sun = ctx.createRadialGradient(w * 0.62, h * 0.56, 10, w * 0.62, h * 0.56, 360);
    sun.addColorStop(0, "rgba(254, 240, 138, 0.95)");
    sun.addColorStop(0.35, "rgba(251, 146, 60, 0.55)");
    sun.addColorStop(1, "rgba(251, 146, 60, 0)");
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);

    // Distant mountain silhouettes
    ctx.fillStyle = "#312e81";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.68);
    ctx.lineTo(w * 0.22, h * 0.50);
    ctx.lineTo(w * 0.45, h * 0.64);
    ctx.lineTo(w * 0.74, h * 0.46);
    ctx.lineTo(w, h * 0.62);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Foreground ridge with subtle stripe texture right under the watermark area
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.78);
    ctx.quadraticCurveTo(w * 0.35, h * 0.66, w * 0.7, h * 0.75);
    ctx.quadraticCurveTo(w * 0.88, h * 0.79, w, h * 0.72);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Fine detail grid/waves in the bottom-right corner to prove lossless pixel recovery
    ctx.strokeStyle = "rgba(251, 191, 36, 0.28)";
    ctx.lineWidth = 2;
    for (let y = h - 220; y < h; y += 14) {
      ctx.beginPath();
      ctx.moveTo(w - 300, y);
      ctx.bezierCurveTo(w - 220, y - 10, w - 120, y + 10, w, y - 4);
      ctx.stroke();
    }

    // Center badge text
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.font = "700 42px Pretendard, sans-serif";
    ctx.fillText("NANO BANANA SAMPLE IMAGE", 64, 110);
    ctx.fillStyle = "rgba(254,243,199,0.85)";
    ctx.font = "500 22px Pretendard, sans-serif";
    ctx.fillText("우측 하단 ✦ 워터마크 영역에 실제 48×48 알파맵이 수학적으로 합성된 테스트 이미지입니다", 64, 152);

    // Apply exact forward alpha blending with bg_48 template (1280x960 -> height <= 1024 uses 48x48)
    const tpl = loadedTemplates.find((t) => t.id === "48_std") || loadedTemplates[0];
    if (tpl) {
      const pos = getPositionForTemplate(w, h, tpl);
      const imgData = ctx.getImageData(0, 0, w, h);
      for (let row = 0; row < pos.height; row++) {
        for (let col = 0; col < pos.width; col++) {
          const imgIdx = ((pos.y + row) * w + (pos.x + col)) * 4;
          const alpha = tpl.alphaMap[row * pos.width + col];
          if (alpha <= 0) continue;
          for (let ch = 0; ch < 3; ch++) {
            const orig = imgData.data[imgIdx + ch];
            imgData.data[imgIdx + ch] = Math.round(alpha * 255 + (1 - alpha) * orig);
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    return c;
  }

  global.NanoWatermarkEngine = {
    initTemplates,
    processAutoRemoval,
    inpaintMaskedRegion,
    generateDemoWatermarkedCanvas
  };
})(window);

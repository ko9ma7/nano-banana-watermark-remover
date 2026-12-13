(function () {
  const engine = window.NanoWatermarkEngine;

  // DOM elements
  const tabAuto = document.getElementById("tabAuto");
  const tabBrush = document.getElementById("tabBrush");
  const dropZone = document.getElementById("dropZone");
  const fileInput = document.getElementById("fileInput");
  const btnSelectFiles = document.getElementById("btnSelectFiles");
  const btnLoadDemo = document.getElementById("btnLoadDemo");
  const engineStatus = document.getElementById("engineStatus");

  const autoWorkspace = document.getElementById("autoWorkspace");
  const brushWorkspace = document.getElementById("brushWorkspace");

  const metaResolution = document.getElementById("metaResolution");
  const metaTemplate = document.getElementById("metaTemplate");
  const metaTime = document.getElementById("metaTime");
  const formatSelect = document.getElementById("formatSelect");
  const btnDownloadCurrent = document.getElementById("btnDownloadCurrent");
  const btnDownloadAll = document.getElementById("btnDownloadAll");
  const btnReset = document.getElementById("btnReset");
  const queueBar = document.getElementById("queueBar");

  const splitViewer = document.getElementById("splitViewer");
  const splitOverlay = document.getElementById("splitOverlay");
  const splitHandle = document.getElementById("splitHandle");
  const canvasBefore = document.getElementById("canvasBefore");
  const canvasAfter = document.getElementById("canvasAfter");
  const zoomBefore = document.getElementById("zoomBefore");
  const zoomAfter = document.getElementById("zoomAfter");
  const zoomCoords = document.getElementById("zoomCoords");
  const gainSlider = document.getElementById("gainSlider");
  const gainValue = document.getElementById("gainValue");

  // Brush mode DOM
  const brushCanvas = document.getElementById("brushCanvas");
  const maskCanvas = document.getElementById("maskCanvas");
  const brushSizeInput = document.getElementById("brushSize");
  const brushSizeVal = document.getElementById("brushSizeVal");
  const btnApplyBrush = document.getElementById("btnApplyBrush");
  const btnUndoBrush = document.getElementById("btnUndoBrush");
  const btnDownloadBrush = document.getElementById("btnDownloadBrush");
  const btnResetBrush = document.getElementById("btnResetBrush");

  let currentMode = "auto"; // "auto" | "brush"
  let items = []; // { name, sourceCanvas, result }
  let activeIndex = 0;
  let splitRatio = 0.5;
  let isDraggingSplit = false;

  // Brush state
  let brushHistory = [];
  let isDrawingBrush = false;

  async function boot() {
    try {
      const tpls = await engine.initTemplates();
      engineStatus.textContent = `✅ 준비 완료 · 알파맵 ${tpls.length}종(48×48 · 96×96 · 2026.05) 로드됨`;
    } catch (err) {
      engineStatus.textContent = `⚠️ 알파맵 로드 오류: ${err.message}`;
      engineStatus.style.color = "#b91c1c";
    }
  }

  function switchMode(mode) {
    currentMode = mode;
    tabAuto.classList.toggle("active", mode === "auto");
    tabBrush.classList.toggle("active", mode === "brush");
    tabAuto.setAttribute("aria-selected", mode === "auto");
    tabBrush.setAttribute("aria-selected", mode === "brush");

    if (items.length > 0) {
      autoWorkspace.classList.toggle("hidden", mode !== "auto");
      brushWorkspace.classList.toggle("hidden", mode !== "brush");
      if (mode === "brush") {
        initBrushFromCanvas(items[activeIndex].sourceCanvas);
      }
    }
  }

  tabAuto.addEventListener("click", () => switchMode("auto"));
  tabBrush.addEventListener("click", () => switchMode("brush"));

  function fileToCanvas(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext("2d").drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        resolve(c);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("이미지를 읽을 수 없습니다."));
      };
      img.src = url;
    });
  }

  async function handleFiles(fileList) {
    const files = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) return;

    await engine.initTemplates();
    const gain = parseFloat(gainSlider.value);
    items = [];

    for (const f of files) {
      const sourceCanvas = await fileToCanvas(f);
      const result = engine.processAutoRemoval(sourceCanvas, gain);
      items.push({
        name: f.name.replace(/\.[^.]+$/, ""),
        sourceCanvas,
        result
      });
    }

    activeIndex = 0;
    renderQueue();
    showActiveItem();
  }

  async function loadDemoSample() {
    await engine.initTemplates();
    const sourceCanvas = engine.generateDemoWatermarkedCanvas();
    const gain = parseFloat(gainSlider.value);
    const result = engine.processAutoRemoval(sourceCanvas, gain);
    items = [{ name: "nano-banana-demo", sourceCanvas, result }];
    activeIndex = 0;
    renderQueue();
    showActiveItem();
  }

  function renderQueue() {
    if (items.length <= 1) {
      queueBar.classList.add("hidden");
      btnDownloadAll.classList.add("hidden");
      return;
    }
    queueBar.classList.remove("hidden");
    btnDownloadAll.classList.remove("hidden");
    queueBar.innerHTML = "";
    items.forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `queue-item ${idx === activeIndex ? "active" : ""}`;
      btn.textContent = `${idx + 1}. ${item.name}`;
      btn.addEventListener("click", () => {
        activeIndex = idx;
        renderQueue();
        showActiveItem();
      });
      queueBar.appendChild(btn);
    });
  }

  function showActiveItem() {
    const item = items[activeIndex];
    if (!item) return;

    if (currentMode === "auto") {
      autoWorkspace.classList.remove("hidden");
      brushWorkspace.classList.add("hidden");
    } else {
      autoWorkspace.classList.add("hidden");
      brushWorkspace.classList.remove("hidden");
      initBrushFromCanvas(item.sourceCanvas);
    }

    const { sourceCanvas, result } = item;
    metaResolution.textContent = `해상도: ${sourceCanvas.width} × ${sourceCanvas.height}`;
    metaTemplate.textContent = `감지된 템플릿: ${result.template.label}`;
    metaTime.textContent = `처리 시간: ${result.elapsedMs}ms`;

    // Render main before/after canvases
    canvasBefore.width = sourceCanvas.width;
    canvasBefore.height = sourceCanvas.height;
    canvasBefore.getContext("2d").drawImage(sourceCanvas, 0, 0);

    canvasAfter.width = result.canvas.width;
    canvasAfter.height = result.canvas.height;
    canvasAfter.getContext("2d").drawImage(result.canvas, 0, 0);

    syncSplitOverlayWidth();
    renderZoomInspector(sourceCanvas, result.canvas, result.position);
  }

  function syncSplitOverlayWidth() {
    const viewerWidth = splitViewer.clientWidth;
    if (viewerWidth > 0) {
      canvasBefore.style.width = `${viewerWidth}px`;
    }
    const pct = `${(splitRatio * 100).toFixed(2)}%`;
    splitOverlay.style.width = pct;
    splitHandle.style.left = pct;
  }

  function renderZoomInspector(srcCanvas, dstCanvas, pos) {
    const pad = Math.round(pos.width * 0.25);
    const sx = Math.max(0, pos.x - pad);
    const sy = Math.max(0, pos.y - pad);
    const sw = Math.min(srcCanvas.width - sx, pos.width + pad * 2);
    const sh = Math.min(srcCanvas.height - sy, pos.height + pad * 2);

    zoomCoords.textContent = `x:${pos.x}, y:${pos.y} (${pos.width}×${pos.height})`;

    const zb = zoomBefore.getContext("2d");
    zb.imageSmoothingEnabled = false;
    zb.clearRect(0, 0, zoomBefore.width, zoomBefore.height);
    zb.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, zoomBefore.width, zoomBefore.height);

    const za = zoomAfter.getContext("2d");
    za.imageSmoothingEnabled = false;
    za.clearRect(0, 0, zoomAfter.width, zoomAfter.height);
    za.drawImage(dstCanvas, sx, sy, sw, sh, 0, 0, zoomAfter.width, zoomAfter.height);
  }

  function downloadCanvas(canvas, baseName) {
    const mime = formatSelect.value;
    const ext = mime === "image/webp" ? "webp" : mime === "image/jpeg" ? "jpg" : "png";
    const link = document.createElement("a");
    link.download = `${baseName}_clean.${ext}`;
    link.href = canvas.toDataURL(mime, 0.96);
    link.click();
  }

  // Split slider interactions
  function updateSplitFromClientX(clientX) {
    const rect = splitViewer.getBoundingClientRect();
    splitRatio = Math.max(0.02, Math.min(0.98, (clientX - rect.left) / rect.width));
    syncSplitOverlayWidth();
  }

  splitViewer.addEventListener("pointerdown", (e) => {
    isDraggingSplit = true;
    splitViewer.setPointerCapture(e.pointerId);
    updateSplitFromClientX(e.clientX);
  });

  splitViewer.addEventListener("pointermove", (e) => {
    if (!isDraggingSplit) return;
    updateSplitFromClientX(e.clientX);
  });

  splitViewer.addEventListener("pointerup", () => {
    isDraggingSplit = false;
  });

  window.addEventListener("resize", syncSplitOverlayWidth);

  // Alpha gain fine-tune
  gainSlider.addEventListener("input", () => {
    const gain = parseFloat(gainSlider.value);
    gainValue.textContent = gain.toFixed(2);
    if (items.length === 0) return;
    const item = items[activeIndex];
    item.result = engine.processAutoRemoval(item.sourceCanvas, gain);
    showActiveItem();
  });

  // Upload events
  btnSelectFiles.addEventListener("click", (e) => {
    e.stopPropagation();
    fileInput.click();
  });

  btnLoadDemo.addEventListener("click", (e) => {
    e.stopPropagation();
    loadDemoSample();
  });

  dropZone.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", (e) => {
    handleFiles(e.target.files);
    fileInput.value = "";
  });

  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
  });

  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("dragover");
  });

  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");
    handleFiles(e.dataTransfer.files);
  });

  // Clipboard paste (Ctrl+V)
  window.addEventListener("paste", (e) => {
    const clipItems = e.clipboardData?.items;
    if (!clipItems) return;
    const files = [];
    for (const ci of clipItems) {
      if (ci.type.startsWith("image/")) {
        const f = ci.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) handleFiles(files);
  });

  btnDownloadCurrent.addEventListener("click", () => {
    const item = items[activeIndex];
    if (item) downloadCanvas(item.result.canvas, item.name);
  });

  btnDownloadAll.addEventListener("click", () => {
    items.forEach((item, i) => {
      setTimeout(() => downloadCanvas(item.result.canvas, item.name), i * 180);
    });
  });

  btnReset.addEventListener("click", () => {
    items = [];
    autoWorkspace.classList.add("hidden");
    brushWorkspace.classList.add("hidden");
  });

  // --- Manual Brush Eraser Mode ---
  function initBrushFromCanvas(sourceCanvas) {
    brushCanvas.width = sourceCanvas.width;
    brushCanvas.height = sourceCanvas.height;
    brushCanvas.getContext("2d").drawImage(sourceCanvas, 0, 0);

    maskCanvas.width = sourceCanvas.width;
    maskCanvas.height = sourceCanvas.height;
    maskCanvas.getContext("2d").clearRect(0, 0, maskCanvas.width, maskCanvas.height);

    brushHistory = [brushCanvas.getContext("2d").getImageData(0, 0, brushCanvas.width, brushCanvas.height)];
  }

  brushSizeInput.addEventListener("input", () => {
    brushSizeVal.textContent = `${brushSizeInput.value}px`;
  });

  function drawMaskDot(e) {
    const rect = maskCanvas.getBoundingClientRect();
    const scaleX = maskCanvas.width / rect.width;
    const scaleY = maskCanvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    const radius = (parseInt(brushSizeInput.value, 10) / 2) * scaleX;

    const mctx = maskCanvas.getContext("2d");
    mctx.fillStyle = "rgba(239, 68, 68, 0.55)";
    mctx.beginPath();
    mctx.arc(x, y, radius, 0, Math.PI * 2);
    mctx.fill();
  }

  maskCanvas.addEventListener("pointerdown", (e) => {
    isDrawingBrush = true;
    maskCanvas.setPointerCapture(e.pointerId);
    drawMaskDot(e);
  });

  maskCanvas.addEventListener("pointermove", (e) => {
    if (!isDrawingBrush) return;
    drawMaskDot(e);
  });

  maskCanvas.addEventListener("pointerup", () => {
    isDrawingBrush = false;
  });

  btnApplyBrush.addEventListener("click", () => {
    const bctx = brushCanvas.getContext("2d");
    const mctx = maskCanvas.getContext("2d");
    const currentData = bctx.getImageData(0, 0, brushCanvas.width, brushCanvas.height);
    brushHistory.push(new ImageData(new Uint8ClampedArray(currentData.data), currentData.width, currentData.height));

    const maskData = mctx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
    engine.inpaintMaskedRegion(currentData, maskData, 40);
    bctx.putImageData(currentData, 0, 0);
    mctx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
  });

  btnUndoBrush.addEventListener("click", () => {
    if (brushHistory.length <= 1) return;
    const prev = brushHistory.pop();
    brushCanvas.getContext("2d").putImageData(prev, 0, 0);
    maskCanvas.getContext("2d").clearRect(0, 0, maskCanvas.width, maskCanvas.height);
  });

  btnDownloadBrush.addEventListener("click", () => {
    const item = items[activeIndex];
    const baseName = item ? item.name : "edited-image";
    downloadCanvas(brushCanvas, `${baseName}_brush`);
  });

  btnResetBrush.addEventListener("click", () => {
    items = [];
    brushWorkspace.classList.add("hidden");
  });

  boot();
})();

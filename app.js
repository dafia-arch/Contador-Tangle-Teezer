import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getDatabase,
  ref,
  onValue,
  update,
  set,
  increment
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-database.js";
import {
  firebaseConfig,
  DATABASE_PATH,
  DEFAULT_GOAL
} from "./firebase-config.js";

// ============================================================================
// Formateadores (es-MX)
// ============================================================================
const numberFormatter = new Intl.NumberFormat("es-MX");
const percentFormatter = new Intl.NumberFormat("es-MX", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

// ============================================================================
// Referencias DOM
// ============================================================================
const counterEl = document.getElementById("counter-value");
const deltaContainerEl = document.getElementById("delta-container");
const goalLabelEl = document.getElementById("goal-label");
const tangleLogoPanelEl = document.getElementById("tangle-logo-panel");
const neonHeadlineEl = document.getElementById("neon-headline");
const progressPercentEl = document.getElementById("progress-percent");
const progressRemainingEl = document.getElementById("progress-remaining");
const progressFillEl = document.getElementById("progress-fill");
const progressTrackEl = document.getElementById("progress-track");

const connectionBadgeEl = document.getElementById("connection-badge");
const connectionTextEl = document.getElementById("connection-text");

const captureModalEl = document.getElementById("capture-modal");
const openCaptureBtn = document.getElementById("open-capture-btn");
const closeCaptureBtn = document.getElementById("close-capture-btn");
const fullscreenBtn = document.getElementById("fullscreen-btn");

const missingDocBannerEl = document.getElementById("missing-doc-banner");
const demoModeBannerEl = document.getElementById("demo-mode-banner");
const initDocBannerBtn = document.getElementById("init-doc-banner-btn");
const initDocBtn = document.getElementById("init-doc-btn");
const celebrateTestBtn = document.getElementById("celebrate-test-btn");

const sumFormEl = document.getElementById("sum-form");
const amountInputEl = document.getElementById("amount-input");
const submitSumBtn = document.getElementById("submit-sum-btn");
const setTotalFormEl = document.getElementById("set-total-form");
const exactTotalInputEl = document.getElementById("exact-total-input");
const submitExactBtn = document.getElementById("submit-exact-btn");
const formFeedbackEl = document.getElementById("form-feedback");
const quickChipBtns = document.querySelectorAll(".chip-btn");
const toastEl = document.getElementById("toast");

// ============================================================================
// Estado de la aplicación
// ============================================================================
const DEMO_STORAGE_KEY = "tangleTeezer4M_demo_state";

let db = null;
let metaRef = null;
let isDemoMode = false;
let docExists = true;
let isFirstLoad = true;

let currentTotal = 0;
let displayedValue = 0;
let currentGoal = DEFAULT_GOAL;
let goalReachedCelebrated = false;
let neonLightsActive = false;
let neonIntensity = 0;

let counterAnimFrame = null;
let toastTimer = null;
let goalFireworksInterval = null;

// ============================================================================
// Utilidades de UI
// ============================================================================
function setConnectionStatus(type, text) {
  connectionBadgeEl.className = `status-pill status-${type}`;
  connectionTextEl.textContent = text;
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("is-visible");
  }, 2800);
}

function setFormFeedback(message, isError = false) {
  formFeedbackEl.textContent = message;
  formFeedbackEl.classList.toggle("is-error", isError);
}

function openModal() {
  captureModalEl.classList.add("is-open");
  captureModalEl.setAttribute("aria-hidden", "false");
  setFormFeedback("");
  setTimeout(() => amountInputEl.focus(), 80);
}

function closeModal() {
  captureModalEl.classList.remove("is-open");
  captureModalEl.setAttribute("aria-hidden", "true");
}

function showFloatingDelta(delta) {
  if (!delta || delta <= 0) return;
  const badge = document.createElement("span");
  badge.className = "delta-badge";
  badge.textContent = `+${numberFormatter.format(delta)}`;
  deltaContainerEl.appendChild(badge);
  setTimeout(() => badge.remove(), 1900);
}

// ============================================================================
// Renderizado del Contador y Barra de Progreso
// ============================================================================
function updateProgressUI(value, goal) {
  const safeGoal = goal > 0 ? goal : DEFAULT_GOAL;
  const safeValue = Math.max(0, value);
  const rawPercent = (safeValue / safeGoal) * 100;
  const clampedPercent = Math.min(100, rawPercent);

  goalLabelEl.textContent = `META ${numberFormatter.format(safeGoal)}`;
  progressPercentEl.textContent = `${percentFormatter.format(rawPercent)}%`;
  progressFillEl.style.width = `${clampedPercent}%`;
  progressTrackEl.setAttribute("aria-valuemax", String(safeGoal));
  progressTrackEl.setAttribute("aria-valuenow", String(Math.round(safeValue)));

  if (safeValue >= safeGoal) {
    progressRemainingEl.textContent = "¡META DE 4 MILLONES ALCANZADA! 🎉";
    document.body.classList.add("goal-reached");
    neonLightsActive = true;
    tangleLogoPanelEl.setAttribute("aria-hidden", "true");
    neonHeadlineEl.setAttribute("aria-hidden", "false");
  } else {
    const remaining = Math.ceil(safeGoal - safeValue);
    progressRemainingEl.textContent = `Faltan ${numberFormatter.format(remaining)} para la meta`;
    document.body.classList.remove("goal-reached");
    neonLightsActive = false;
    tangleLogoPanelEl.setAttribute("aria-hidden", "false");
    neonHeadlineEl.setAttribute("aria-hidden", "true");
  }
}

function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}

function renderCounterValue(value) {
  counterEl.textContent = numberFormatter.format(Math.round(value));
}

function animateCounter(fromValue, toValue, durationMs = 1100) {
  if (counterAnimFrame) {
    cancelAnimationFrame(counterAnimFrame);
  }

  const startTime = performance.now();
  const delta = toValue - fromValue;

  counterEl.classList.add("is-updating");

  function step(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / durationMs, 1);
    const eased = easeOutQuart(progress);
    displayedValue = fromValue + delta * eased;

    renderCounterValue(displayedValue);
    updateProgressUI(displayedValue, currentGoal);

    if (progress < 1) {
      counterAnimFrame = requestAnimationFrame(step);
    } else {
      displayedValue = toValue;
      renderCounterValue(toValue);
      updateProgressUI(toValue, currentGoal);
      counterEl.classList.remove("is-updating");
      counterAnimFrame = null;
    }
  }

  counterAnimFrame = requestAnimationFrame(step);
}

function applyNewSnapshot(newTotal, newGoal) {
  const sanitizedTotal = Number.isFinite(Number(newTotal)) ? Number(newTotal) : 0;
  const sanitizedGoal =
    Number.isFinite(Number(newGoal)) && Number(newGoal) > 0
      ? Number(newGoal)
      : DEFAULT_GOAL;

  currentGoal = sanitizedGoal;

  if (isFirstLoad) {
    // Requisito: al cargar por primera vez, mostrar el total actual sin animar desde cero.
    isFirstLoad = false;
    currentTotal = sanitizedTotal;
    displayedValue = sanitizedTotal;
    renderCounterValue(sanitizedTotal);
    updateProgressUI(sanitizedTotal, currentGoal);

    if (sanitizedTotal >= currentGoal) {
      goalReachedCelebrated = true;
      startGoalCelebrationLoop();
    }
    return;
  }

  const diff = sanitizedTotal - currentTotal;
  const startFrom = displayedValue;
  currentTotal = sanitizedTotal;

  if (sanitizedTotal !== startFrom) {
    const duration = Math.min(1800, Math.max(700, Math.log10(Math.abs(diff) + 10) * 380));
    animateCounter(startFrom, sanitizedTotal, duration);
  } else {
    updateProgressUI(sanitizedTotal, currentGoal);
  }

  if (diff > 0) {
    showFloatingDelta(diff);
    const intensity = diff >= 100000 ? 1.5 : diff >= 10000 ? 1.15 : 0.85;
    fxEngine.burstConfetti(window.innerWidth * 0.5, window.innerHeight * 0.56, Math.round(70 * intensity));
  }

  if (sanitizedTotal >= currentGoal && !goalReachedCelebrated) {
    goalReachedCelebrated = true;
    triggerGrandCelebration();
    startGoalCelebrationLoop();
  } else if (sanitizedTotal < currentGoal && goalReachedCelebrated) {
    goalReachedCelebrated = false;
    stopGoalCelebrationLoop();
  }
}

// ============================================================================
// Conexión con Firebase Firestore + Fallback Automático a Modo Demo Local
// ============================================================================
function hasPlaceholderConfig() {
  return (
    !firebaseConfig.apiKey ||
    firebaseConfig.apiKey.includes("TU_API_KEY") ||
    !firebaseConfig.appId ||
    firebaseConfig.appId.includes("TU_APP_ID")
  );
}

function loadDemoState() {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        total: Number(parsed.total) || 0,
        meta: Number(parsed.meta) || DEFAULT_GOAL
      };
    }
  } catch {
    // Ignorar errores de almacenamiento
  }
  return { total: 0, meta: DEFAULT_GOAL };
}

function saveDemoState(state) {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignorar errores de almacenamiento
  }
}

function enableDemoMode(reasonText = "Modo Demo Local") {
  isDemoMode = true;
  docExists = true;
  missingDocBannerEl.style.display = "none";
  demoModeBannerEl.style.display = "flex";
  setConnectionStatus("demo", reasonText);

  const initial = loadDemoState();
  applyNewSnapshot(initial.total, initial.meta);

  // Sincroniza pestañas locales en Modo Demo para pruebas multi-pantalla
  window.addEventListener("storage", (event) => {
    if (event.key === DEMO_STORAGE_KEY && event.newValue) {
      try {
        const synced = JSON.parse(event.newValue);
        applyNewSnapshot(synced.total ?? 0, synced.meta ?? DEFAULT_GOAL);
      } catch {
        // Ignorar JSON inválido
      }
    }
  });
}

function initFirebase() {
  if (hasPlaceholderConfig()) {
    enableDemoMode("Modo Demo Local");
    return;
  }

  try {
    const app = initializeApp(firebaseConfig);
    db = getDatabase(app);
    metaRef = ref(db, DATABASE_PATH);

    setConnectionStatus("connecting", "Conectando a Firebase...");

    onValue(
      metaRef,
      (snapshot) => {
        demoModeBannerEl.style.display = "none";
        setConnectionStatus("live", "En vivo · Realtime DB");

        if (!snapshot.exists()) {
          docExists = false;
          missingDocBannerEl.style.display = "flex";
          applyNewSnapshot(0, DEFAULT_GOAL);
          return;
        }

        docExists = true;
        missingDocBannerEl.style.display = "none";
        const data = snapshot.val() || {};
        applyNewSnapshot(data.total ?? 0, data.meta ?? DEFAULT_GOAL);
      },
      (error) => {
        console.error("Error escuchando Realtime Database:", error);
        setConnectionStatus("error", "Error de permisos/red");
        showToast("No se pudo conectar a Firebase. Revisa las reglas de Realtime Database.");
      }
    );
  } catch (error) {
    console.error("Error inicializando Firebase:", error);
    enableDemoMode("Modo Demo (Error Firebase)");
  }
}

// ============================================================================
// Operaciones de Escritura: increment(cantidad) e inicialización
// ============================================================================
async function initializeMetaDocument() {
  if (isDemoMode) {
    const state = { total: 0, meta: DEFAULT_GOAL };
    saveDemoState(state);
    applyNewSnapshot(state.total, state.meta);
    showToast("Contador Demo reinicializado en 0.");
    setFormFeedback("Nodo Demo listo (total: 0, meta: 4,000,000).");
    return;
  }

  if (!metaRef) return;

  try {
    setFormFeedback("Inicializando nodo en Realtime Database...");
    await set(metaRef, {
      total: 0,
      meta: DEFAULT_GOAL
    });
    docExists = true;
    missingDocBannerEl.style.display = "none";
    setFormFeedback("Nodo metas/tangleTeezer4M inicializado correctamente.");
    showToast("Nodo creado en Realtime Database.");
  } catch (error) {
    console.error("Error al inicializar nodo:", error);
    setFormFeedback(`Error al inicializar: ${error.message}`, true);
  }
}

async function addAmount(cantidad) {
  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    setFormFeedback("Ingresa un número entero mayor a 0.", true);
    return;
  }

  submitSumBtn.disabled = true;
  setFormFeedback("Guardando...");

  try {
    if (isDemoMode) {
      const state = loadDemoState();
      state.total = (Number(state.total) || 0) + cantidad;
      saveDemoState(state);
      applyNewSnapshot(state.total, state.meta);
      setFormFeedback(`¡Listo! Se sumaron +${numberFormatter.format(cantidad)} (Modo Demo).`);
      showToast(`+${numberFormatter.format(cantidad)} sumados`);
      amountInputEl.value = "";
      return;
    }

    const payload = docExists
      ? { total: increment(cantidad) }
      : { total: increment(cantidad), meta: DEFAULT_GOAL };

    await update(metaRef, payload);
    docExists = true;
    missingDocBannerEl.style.display = "none";

    setFormFeedback(`¡Listo! Se sumaron +${numberFormatter.format(cantidad)} en tiempo real.`);
    showToast(`+${numberFormatter.format(cantidad)} sumados en tiempo real`);
    amountInputEl.value = "";
  } catch (error) {
    console.error("Error al sumar cantidad:", error);
    setFormFeedback(`Error al sumar: ${error.message}`, true);
  } finally {
    submitSumBtn.disabled = false;
  }
}

async function setExactTotal(nuevoTotal) {
  if (!Number.isInteger(nuevoTotal) || nuevoTotal < 0) {
    setFormFeedback("Ingresa un número entero mayor o igual a 0.", true);
    return;
  }

  submitExactBtn.disabled = true;
  setFormFeedback("Actualizando todas las pantallas...");

  try {
    if (isDemoMode) {
      const state = { total: nuevoTotal, meta: currentGoal };
      saveDemoState(state);
      applyNewSnapshot(state.total, state.meta);
      setFormFeedback(`Total actualizado a ${numberFormatter.format(nuevoTotal)} (Modo Demo).`);
      showToast(`Total actualizado: ${numberFormatter.format(nuevoTotal)}`);
      exactTotalInputEl.value = "";
      return;
    }

    await update(metaRef, {
      total: nuevoTotal,
      meta: currentGoal
    });
    docExists = true;
    missingDocBannerEl.style.display = "none";

    setFormFeedback(`¡Todas las pantallas actualizadas a ${numberFormatter.format(nuevoTotal)}!`);
    showToast(`Actualizado en vivo: ${numberFormatter.format(nuevoTotal)}`);
    exactTotalInputEl.value = "";
  } catch (error) {
    console.error("Error al actualizar total:", error);
    setFormFeedback(`Error al actualizar: ${error.message}`, true);
  } finally {
    submitExactBtn.disabled = false;
  }
}

// ============================================================================
// Eventos de Interfaz
// ============================================================================
openCaptureBtn.addEventListener("click", openModal);
closeCaptureBtn.addEventListener("click", closeModal);

captureModalEl.addEventListener("click", (event) => {
  if (event.target === captureModalEl) {
    closeModal();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && captureModalEl.classList.contains("is-open")) {
    closeModal();
  }
});

sumFormEl.addEventListener("submit", async (event) => {
  event.preventDefault();
  const parsed = Number.parseInt(amountInputEl.value, 10);
  await addAmount(parsed);
});

setTotalFormEl.addEventListener("submit", async (event) => {
  event.preventDefault();
  const parsed = Number.parseInt(exactTotalInputEl.value, 10);
  await setExactTotal(parsed);
});

quickChipBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const incrementVal = Number.parseInt(btn.dataset.add, 10);
    const currentInput = Number.parseInt(amountInputEl.value, 10) || 0;
    amountInputEl.value = String(currentInput + incrementVal);
    amountInputEl.focus();
  });
});

initDocBannerBtn.addEventListener("click", initializeMetaDocument);
initDocBtn.addEventListener("click", initializeMetaDocument);

celebrateTestBtn.addEventListener("click", () => {
  triggerGrandCelebration();
  showToast("¡Celebración Tangle Teezer 4M!");
});

fullscreenBtn.addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch {
    showToast("Tu navegador no permitió cambiar a pantalla completa.");
  }
});

// ============================================================================
// Motor Visual 1: Fondo Neón 3D + Nebulosa Magenta + Estrellas + Estela Rosa
// ============================================================================
const bgCanvas = document.getElementById("bg-canvas");
const bgCtx = bgCanvas.getContext("2d");

let bgWidth = window.innerWidth;
let bgHeight = window.innerHeight;
let stars = [];

function resizeCanvases() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  bgWidth = window.innerWidth;
  bgHeight = window.innerHeight;

  bgCanvas.width = Math.floor(bgWidth * dpr);
  bgCanvas.height = Math.floor(bgHeight * dpr);
  bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  fxCanvas.width = Math.floor(bgWidth * dpr);
  fxCanvas.height = Math.floor(bgHeight * dpr);
  fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  stars = Array.from({ length: 85 }, () => ({
    x: Math.random() * bgWidth,
    y: Math.random() * bgHeight,
    r: Math.random() * 1.8 + 0.4,
    phase: Math.random() * Math.PI * 2,
    speed: Math.random() * 0.018 + 0.006,
    color: Math.random() > 0.65 ? "#ff8be6" : Math.random() > 0.5 ? "#8cf6ff" : "#fff7dc"
  }));
}

function drawPerspectiveGrid(ctx, w, h, time, intensity) {
  const horizonY = h * 0.68;
  const vanishX = w * 0.5;

  // Resplandor magenta neón en el horizonte (solo se enciende al llegar a 4M)
  if (intensity > 0.01) {
    const horizonGlow = ctx.createRadialGradient(
      vanishX,
      horizonY,
      w * 0.02,
      vanishX,
      horizonY,
      Math.max(w * 0.65, h * 0.58)
    );
    horizonGlow.addColorStop(0, `rgba(255, 52, 198, ${(0.42 * intensity).toFixed(3)})`);
    horizonGlow.addColorStop(0.38, `rgba(145, 22, 130, ${(0.26 * intensity).toFixed(3)})`);
    horizonGlow.addColorStop(0.75, `rgba(42, 8, 65, ${(0.12 * intensity).toFixed(3)})`);
    horizonGlow.addColorStop(1, "rgba(5, 1, 11, 0)");

    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, 0, w, h);

    // Línea brillante neón del horizonte
    const lineGrad = ctx.createLinearGradient(0, horizonY, w, horizonY);
    lineGrad.addColorStop(0, "rgba(255, 68, 212, 0)");
    lineGrad.addColorStop(0.25, `rgba(255, 68, 212, ${(0.35 * intensity).toFixed(3)})`);
    lineGrad.addColorStop(0.5, `rgba(255, 165, 242, ${(0.85 * intensity).toFixed(3)})`);
    lineGrad.addColorStop(0.75, `rgba(88, 244, 255, ${(0.35 * intensity).toFixed(3)})`);
    lineGrad.addColorStop(1, "rgba(88, 244, 255, 0)");

    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w, horizonY);
    ctx.stroke();
  }

  // Rejilla 3D del piso (sutil antes de la meta, neón vibrante al llegar a 4M)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, horizonY, w, h - horizonY);
  ctx.clip();

  const floorLines = 14;
  const scrollOffset = (time * (0.00014 + 0.00022 * intensity)) % 1;
  const gridBoost = 0.25 + 0.95 * intensity;

  for (let i = 0; i < floorLines; i++) {
    const t = (i + scrollOffset) / floorLines;
    const y = horizonY + Math.pow(t, 2.2) * (h - horizonY);
    const alpha = (0.04 + t * 0.22) * gridBoost;
    ctx.strokeStyle =
      intensity > 0.05
        ? `rgba(215, 88, 255, ${alpha.toFixed(3)})`
        : `rgba(155, 140, 185, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const verticalCount = 16;
  for (let i = -verticalCount; i <= verticalCount; i++) {
    const spread = i / verticalCount;
    const bottomX = vanishX + spread * w * 1.45;
    const alpha = Math.max(0.02, 0.22 - Math.abs(spread) * 0.16) * gridBoost;
    ctx.strokeStyle =
      intensity > 0.05
        ? `rgba(190, 95, 255, ${alpha.toFixed(3)})`
        : `rgba(150, 135, 180, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(vanishX + spread * w * 0.14, horizonY);
    ctx.lineTo(bottomX, h);
    ctx.stroke();
  }
  ctx.restore();

  // Rejilla neón superior (solo cuando las luces neón están encendidas)
  if (intensity > 0.01) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h * 0.34);
    ctx.clip();
    for (let i = -10; i <= 10; i++) {
      const spread = i / 10;
      const topX = vanishX + spread * w * 1.3;
      const alpha = Math.max(0.015, 0.12 - Math.abs(spread) * 0.07) * intensity;
      ctx.strokeStyle = `rgba(105, 235, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(vanishX + spread * w * 0.18, h * 0.34);
      ctx.lineTo(topX, 0);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawNeonBeams(ctx, w, h, time, intensity) {
  if (intensity <= 0.01) return;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  const beams = [
    { originX: w * 0.12, originY: h, angle: -0.75 + Math.sin(time * 0.0011) * 0.24, color: "88, 244, 255" },
    { originX: w * 0.88, originY: h, angle: -2.38 + Math.cos(time * 0.0013) * 0.24, color: "255, 68, 212" },
    { originX: w * 0.5, originY: h, angle: -Math.PI * 0.5 + Math.sin(time * 0.0009) * 0.32, color: "196, 92, 255" }
  ];

  const beamLength = Math.hypot(w, h) * 1.15;
  const spreadRad = 0.11;

  for (const b of beams) {
    const endX = b.originX + Math.cos(b.angle) * beamLength;
    const endY = b.originY + Math.sin(b.angle) * beamLength;
    const grad = ctx.createLinearGradient(b.originX, b.originY, endX, endY);
    grad.addColorStop(0, `rgba(${b.color}, ${(0.22 * intensity).toFixed(3)})`);
    grad.addColorStop(0.5, `rgba(${b.color}, ${(0.08 * intensity).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${b.color}, 0)`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(b.originX, b.originY);
    ctx.lineTo(
      b.originX + Math.cos(b.angle - spreadRad) * beamLength,
      b.originY + Math.sin(b.angle - spreadRad) * beamLength
    );
    ctx.lineTo(
      b.originX + Math.cos(b.angle + spreadRad) * beamLength,
      b.originY + Math.sin(b.angle + spreadRad) * beamLength
    );
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawEnergyRibbon(ctx, w, h, time, intensity) {
  if (intensity <= 0.01) return;

  // Estela luminosa neón rosa/magenta (aparece al llegar a 4M)
  const cx = w * 0.34;
  const cy = h * 0.65;
  const rx = Math.min(w * 0.22, 260);
  const ry = Math.min(h * 0.13, 95);
  const pulse = Math.sin(time * 0.0022) * 0.08 + 1;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (let strand = 0; strand < 4; strand++) {
    const offset = strand * 7;
    const alpha = (0.58 - strand * 0.11) * intensity;
    ctx.beginPath();
    for (let step = 0; step <= 60; step++) {
      const a = 0.85 * Math.PI + (step / 60) * 1.05 * Math.PI;
      const wobble = Math.sin(step * 0.18 - time * 0.003 + strand) * 4;
      const x = cx + Math.cos(a) * (rx + offset) * pulse;
      const y = cy + Math.sin(a) * (ry + offset * 0.5) + wobble;
      if (step === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    const grad = ctx.createLinearGradient(cx - rx, cy, cx + rx * 0.6, cy + ry);
    grad.addColorStop(0, "rgba(255, 68, 212, 0)");
    grad.addColorStop(0.35, `rgba(255, 110, 224, ${alpha.toFixed(3)})`);
    grad.addColorStop(0.65, `rgba(255, 225, 248, ${Math.min(1, alpha + 0.25 * intensity).toFixed(3)})`);
    grad.addColorStop(1, "rgba(255, 68, 212, 0)");

    ctx.strokeStyle = grad;
    ctx.lineWidth = 3.2 - strand * 0.55;
    ctx.shadowColor = "rgba(255, 68, 212, 0.85)";
    ctx.shadowBlur = 16;
    ctx.stroke();
  }

  ctx.restore();
}

function drawStars(ctx, time) {
  for (const s of stars) {
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(time * s.speed + s.phase));
    ctx.fillStyle = s.color;
    ctx.globalAlpha = twinkle * 0.85;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ============================================================================
// Motor Visual 2: Confeti Ambiental + Explosiones + Fuegos Artificiales
// ============================================================================
const fxCanvas = document.getElementById("fx-canvas");
const fxCtx = fxCanvas.getContext("2d");

const CONFETTI_COLORS = [
  "#ff44d4",
  "#58f4ff",
  "#ffe066",
  "#ff6b9d",
  "#8f6bff",
  "#4dffb8",
  "#ffffff"
];

class FxEngine {
  constructor() {
    this.particles = [];
    this.ambientBits = [];
    this.initAmbientBits();
  }

  initAmbientBits() {
    this.ambientBits = Array.from({ length: 26 }, () => ({
      offsetX: (Math.random() - 0.5) * 260,
      offsetY: (Math.random() - 0.5) * 90,
      size: Math.random() * 5 + 3.5,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.04,
      bobPhase: Math.random() * Math.PI * 2,
      bobSpeed: Math.random() * 0.002 + 0.0012
    }));
  }

  burstConfetti(originX, originY, count = 65) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 9 + 2.5;
      this.particles.push({
        x: originX + (Math.random() - 0.5) * 40,
        y: originY + (Math.random() - 0.5) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - Math.random() * 4.5,
        gravity: 0.16,
        drag: 0.985,
        size: Math.random() * 7 + 4,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
        life: 1,
        decay: Math.random() * 0.011 + 0.008,
        shape: Math.random() > 0.35 ? "rect" : "circle"
      });
    }
  }

  firework(x, y) {
    const color = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
    const count = 48;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.12;
      const speed = Math.random() * 6.5 + 2.2;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 0.075,
        drag: 0.965,
        size: Math.random() * 3.8 + 2,
        color: Math.random() > 0.3 ? color : "#ffffff",
        rotation: 0,
        vRot: 0,
        life: 1,
        decay: Math.random() * 0.015 + 0.012,
        shape: "spark"
      });
    }
  }

  render(ctx, w, h, time) {
    ctx.clearRect(0, 0, w, h);

    // Confeti ambiental suave flotando en el centro inferior (como en el GIF)
    const centerX = w * 0.5;
    const centerY = h * 0.74;
    for (const bit of this.ambientBits) {
      const x = centerX + bit.offsetX + Math.sin(time * bit.bobSpeed + bit.bobPhase) * 10;
      const y = centerY + bit.offsetY + Math.cos(time * bit.bobSpeed * 1.2 + bit.bobPhase) * 8;
      bit.angle += bit.spin;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(bit.angle);
      ctx.fillStyle = bit.color;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(-bit.size * 0.5, -bit.size * 0.3, bit.size, bit.size * 0.6);
      ctx.restore();
    }

    // Partículas dinámicas de celebración
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.vx *= p.drag;
      p.vy = p.vy * p.drag + p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.vRot;
      p.life -= p.decay;

      if (p.life <= 0 || p.y > h + 40) {
        this.particles.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;

      if (p.shape === "rect") {
        ctx.fillRect(-p.size * 0.5, -p.size * 0.28, p.size, p.size * 0.56);
      } else if (p.shape === "spark") {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

const fxEngine = new FxEngine();

function triggerGrandCelebration() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  fxEngine.burstConfetti(w * 0.5, h * 0.5, 140);
  fxEngine.firework(w * 0.24, h * 0.32);
  setTimeout(() => fxEngine.firework(w * 0.76, h * 0.28), 260);
  setTimeout(() => fxEngine.firework(w * 0.5, h * 0.22), 540);
  setTimeout(() => fxEngine.burstConfetti(w * 0.3, h * 0.55, 80), 680);
  setTimeout(() => fxEngine.burstConfetti(w * 0.7, h * 0.55, 80), 820);
}

function startGoalCelebrationLoop() {
  stopGoalCelebrationLoop();
  goalFireworksInterval = setInterval(() => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    fxEngine.firework(w * (0.2 + Math.random() * 0.6), h * (0.18 + Math.random() * 0.3));
  }, 2400);
}

function stopGoalCelebrationLoop() {
  if (goalFireworksInterval) {
    clearInterval(goalFireworksInterval);
    goalFireworksInterval = null;
  }
}

// Bucle principal de renderizado
function renderLoop(time) {
  const targetIntensity = neonLightsActive ? 1 : 0;
  neonIntensity += (targetIntensity - neonIntensity) * 0.05;
  if (Math.abs(targetIntensity - neonIntensity) < 0.002) {
    neonIntensity = targetIntensity;
  }

  bgCtx.fillStyle = "#05010b";
  bgCtx.fillRect(0, 0, bgWidth, bgHeight);

  drawPerspectiveGrid(bgCtx, bgWidth, bgHeight, time, neonIntensity);
  drawNeonBeams(bgCtx, bgWidth, bgHeight, time, neonIntensity);
  drawStars(bgCtx, time);
  drawEnergyRibbon(bgCtx, bgWidth, bgHeight, time, neonIntensity);

  fxEngine.render(fxCtx, bgWidth, bgHeight, time);

  requestAnimationFrame(renderLoop);
}

// ============================================================================
// Arranque
// ============================================================================
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get("tv") === "1" || urlParams.get("display") === "1") {
  document.body.classList.add("tv-mode");
}

window.addEventListener("resize", resizeCanvases);
resizeCanvases();
requestAnimationFrame(renderLoop);
initFirebase();

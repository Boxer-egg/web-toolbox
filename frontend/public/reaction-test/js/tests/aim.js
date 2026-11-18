import * as storage from "../storage.js";
import { t } from "../i18n.js";

let stage,
  area,
  cleanupFn = null;
let hits = 0,
  misses = 0;
let timer = null,
  raf = null;
let endTime = 0,
  duration = 30000;
let active = false;

let settings = {
  targetSize: 56,
  areaWidth: 800,
  areaHeight: 500,
  targetCount: 1,
};

function ratingLabel(hits) {
  if (hits >= 50) return { text: t("ratingTop"), cls: "rating-top" };
  if (hits >= 40) return { text: t("ratingGood"), cls: "rating-good" };
  if (hits >= 20) return { text: t("ratingAvg"), cls: "rating-avg" };
  return { text: t("ratingBelow"), cls: "rating-below" };
}

function randomPos(rectW, rectH, size) {
  const maxX = rectW - size;
  const maxY = rectH - size;
  return {
    x: Math.random() * maxX,
    y: Math.random() * maxY,
  };
}

function updatePreview() {
  const preview = document.getElementById("aim-preview");
  if (!preview) return;
  preview.innerHTML = "";

  // Scale down for preview if too large
  let pw = settings.areaWidth;
  let ph = settings.areaHeight;
  const scale = Math.min(1, 500 / pw, 360 / ph);
  pw = Math.round(pw * scale);
  ph = Math.round(ph * scale);

  preview.style.width = pw + "px";
  preview.style.height = ph + "px";

  const size = Math.round(settings.targetSize * scale);
  const count = Math.min(settings.targetCount, 4);

  for (let i = 0; i < count; i++) {
    const pos = randomPos(pw, ph, size);
    const el = document.createElement("div");
    el.className = "aim-target";
    el.style.width = size + "px";
    el.style.height = size + "px";
    el.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
    el.style.pointerEvents = "none";
    preview.appendChild(el);
  }
}

function spawnTargets() {
  if (!active) return;
  const count = settings.targetCount;
  const existing = area.querySelectorAll(".aim-target");
  const toSpawn = count - existing.length;
  // Force reflow to ensure layout is computed
  void area.offsetWidth;
  const rectW = area.clientWidth;
  const rectH = area.clientHeight;
  for (let i = 0; i < toSpawn; i++) {
    const pos = randomPos(rectW, rectH, settings.targetSize);
    const el = document.createElement("div");
    el.className = "aim-target";
    el.style.width = settings.targetSize + "px";
    el.style.height = settings.targetSize + "px";
    el.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
    area.appendChild(el);
  }
}

function updateHUD(remaining) {
  let hud = area.querySelector(".info-hud");
  if (!hud) {
    hud = document.createElement("div");
    hud.className = "info-hud";
    area.appendChild(hud);
  }
  hud.innerHTML = `
        <div class="info-hud-item">${t("remaining")} <span>${(remaining / 1000).toFixed(1)}</span> ${t("second")}</div>
        <div class="info-hud-item">${t("hit")} <span>${hits}</span></div>
        <div class="info-hud-item">${t("miss")} <span>${misses}</span></div>
    `;
}

function loop() {
  if (!active) return;
  const remaining = Math.max(0, endTime - performance.now());
  updateHUD(remaining);
  if (remaining <= 0) {
    finish();
    return;
  }
  raf = requestAnimationFrame(loop);
}

function start() {
  hits = 0;
  misses = 0;
  active = true;
  endTime = performance.now() + duration;
  stage.innerHTML = "";
  area = document.createElement("div");
  area.className = "aim-area";
  area.style.width = settings.areaWidth + "px";
  area.style.height = settings.areaHeight + "px";
  area.style.maxWidth = "100%";
  stage.appendChild(area);
  spawnTargets();
  raf = requestAnimationFrame(loop);

  area.addEventListener("mousedown", onClick);
}

function onClick(e) {
  if (!active) return;
  const t = e.target.closest(".aim-target");
  if (t) {
    hits++;
    t.remove();
    spawnTargets();
  } else {
    misses++;
  }
}

function finish() {
  active = false;
  if (raf) {
    cancelAnimationFrame(raf);
    raf = null;
  }
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (area) area.removeEventListener("mousedown", onClick);

  const cps = (hits / (duration / 1000)).toFixed(2);
  const accuracy =
    hits + misses > 0 ? Math.round((hits / (hits + misses)) * 100) : 0;
  const rate = ratingLabel(hits);

  storage.pushHistory("aim", {
    hits,
    misses,
    accuracy,
    cps,
    settings: { ...settings },
  });
  const isNew = storage.setBest("aim", hits);

  stage.innerHTML = `
        <div class="center-stage">
            <div class="stats-row">
                <div class="stat-item"><div class="stat-value">${hits}</div><div class="stat-label">${t("hit")}</div></div>
                <div class="stat-item"><div class="stat-value">${misses}</div><div class="stat-label">${t("miss")}</div></div>
                <div class="stat-item"><div class="stat-value">${accuracy}<span style="font-size:24px; color:var(--text-muted)">%</span></div><div class="stat-label">${t("accuracy")}</div></div>
                <div class="stat-item"><div class="stat-value">${cps}</div><div class="stat-label">${t("cps")}</div></div>
            </div>
            <div class="rating-badge ${rate.cls}">${rate.text}</div>
            ${isNew ? `<div class="new-record">${t("newRecord")}</div>` : ""}
            <div class="best-line">${t("personalBest")}: ${storage.getBest("aim")} ${t("hit")}</div>
            <div style="display:flex; gap:16px; justify-content:center; margin-top:32px;">
                <button class="btn-primary" id="aim-retry">${t("retry")}</button>
                <button class="btn-primary" id="aim-config" style="background:transparent;">${t("reconfig")}</button>
            </div>
        </div>
    `;
  document.getElementById("aim-retry").addEventListener("click", () => start());
  document
    .getElementById("aim-config")
    .addEventListener("click", () => renderIdle());
}

function renderIdle() {
  stage.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "aim-layout";
  wrap.innerHTML = `
        <div class="aim-preview-wrap">
            <div class="aim-preview" id="aim-preview"></div>
            <div class="aim-preview-label">${t("preview")}</div>
        </div>
        <div class="aim-sidebar">
            <div class="big-number">30</div>
            <div class="big-label">${t("aimDesc")}</div>
            ${storage.getBest("aim") != null ? `<div class="best-line">${t("personalBest")}: ${storage.getBest("aim")} ${t("hit")}</div>` : ""}
            <div class="aim-settings">
                <div class="aim-setting-row">
                    <label>${t("targetSize")}</label>
                    <input type="range" id="aim-size" min="20" max="100" value="${settings.targetSize}">
                    <span class="aim-val" id="aim-size-val">${settings.targetSize}px</span>
                </div>
                <div class="aim-setting-row">
                    <label>${t("areaWidth")}</label>
                    <input type="range" id="aim-w" min="400" max="1000" step="50" value="${settings.areaWidth}">
                    <span class="aim-val" id="aim-w-val">${settings.areaWidth}px</span>
                </div>
                <div class="aim-setting-row">
                    <label>${t("areaHeight")}</label>
                    <input type="range" id="aim-h" min="300" max="700" step="50" value="${settings.areaHeight}">
                    <span class="aim-val" id="aim-h-val">${settings.areaHeight}px</span>
                </div>
                <div class="aim-setting-row">
                    <label>${t("targetCount")}</label>
                    <input type="range" id="aim-count" min="1" max="4" value="${settings.targetCount}">
                    <span class="aim-val" id="aim-count-val">${settings.targetCount}${t("targetCountUnit")}</span>
                </div>
            </div>
            <button class="btn-primary" id="aim-start">${t("startTest")}</button>
        </div>
    `;
  stage.appendChild(wrap);

  const bind = (id, key, suffix) => {
    const input = document.getElementById(id);
    const val = document.getElementById(id + "-val");
    input.addEventListener("input", () => {
      settings[key] = parseInt(input.value);
      val.textContent = settings[key] + suffix;
      updatePreview();
    });
  };
  bind("aim-size", "targetSize", "px");
  bind("aim-w", "areaWidth", "px");
  bind("aim-h", "areaHeight", "px");
  bind("aim-count", "targetCount", t("targetCountUnit"));

  updatePreview();
  document.getElementById("aim-start").addEventListener("click", start);
}

export function render(container) {
  stage = container;
  renderIdle();
}

export function cleanup() {
  active = false;
  if (raf) {
    cancelAnimationFrame(raf);
    raf = null;
  }
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (area) area.removeEventListener("mousedown", onClick);
  cleanupFn = null;
}

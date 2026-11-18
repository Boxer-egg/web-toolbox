import * as storage from "../storage.js";
import { t } from "../i18n.js";

let stage,
  cleanupFn = null;
let gridSize = 5;
let totalCells = 25;
let currentNum = 1;
let startTime = 0;
let timer = null;
let active = false;

function ratingLabel(avgMs) {
  if (avgMs < 400) return { text: t("ratingTop"), cls: "rating-top" };
  if (avgMs < 600) return { text: t("ratingGood"), cls: "rating-good" };
  if (avgMs < 900) return { text: t("ratingAvg"), cls: "rating-avg" };
  if (avgMs < 1300) return { text: t("ratingNormal"), cls: "rating-avg" };
  return { text: t("ratingBelow"), cls: "rating-below" };
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildGrid() {
  const nums = shuffle(Array.from({ length: totalCells }, (_, i) => i + 1));
  const wrap = document.createElement("div");
  wrap.className = "sg-wrap";

  const grid = document.createElement("div");
  grid.className = "sg-grid";
  grid.style.gridTemplateColumns = `repeat(${gridSize}, 1fr)`;

  nums.forEach((n) => {
    const cell = document.createElement("div");
    cell.className = "sg-cell";
    cell.textContent = n;
    cell.dataset.num = n;
    cell.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      onCellClick(n, cell);
    });
    grid.appendChild(cell);
  });

  wrap.appendChild(grid);
  return wrap;
}

function onCellClick(n, cell) {
  if (!active) return;
  if (n === currentNum) {
    cell.classList.add("sg-done");
    currentNum++;
    const nextEl = document.getElementById("sg-next");
    if (nextEl) nextEl.textContent = Math.min(currentNum, totalCells);
    if (currentNum > totalCells) {
      finish();
    }
  } else {
    cell.classList.add("sg-wrong");
    setTimeout(() => cell.classList.remove("sg-wrong"), 300);
  }
}

function updateTimer() {
  if (!active) return;
  const elapsed = performance.now() - startTime;
  const el = document.getElementById("sg-timer");
  if (el) el.textContent = (elapsed / 1000).toFixed(2) + "s";
  timer = requestAnimationFrame(updateTimer);
}

function start() {
  active = true;
  currentNum = 1;
  startTime = performance.now();
  stage.innerHTML = "";

  const hud = document.createElement("div");
  hud.className = "sg-hud";
  hud.innerHTML = `
        <div class="sg-hud-item">${t("next")} <span id="sg-next">${currentNum}</span></div>
        <div class="sg-hud-item" id="sg-timer">0.00s</div>
    `;
  stage.appendChild(hud);

  const gridWrap = buildGrid();
  stage.appendChild(gridWrap);

  timer = requestAnimationFrame(updateTimer);
}

function finish() {
  active = false;
  if (timer) {
    cancelAnimationFrame(timer);
    timer = null;
  }
  const elapsed = performance.now() - startTime;
  const avgMs = Math.round(elapsed / totalCells);
  const seconds = (elapsed / 1000).toFixed(2);
  const rate = ratingLabel(avgMs);

  storage.pushHistory("schulte-grid", {
    gridSize,
    totalCells,
    elapsed: Math.round(elapsed),
    avgMs,
  });
  const isNew = storage.setBest("schulte-grid", avgMs, true);

  stage.innerHTML = `
        <div class="center-stage">
            <div class="stats-row">
                <div class="stat-item"><div class="stat-value">${seconds}<span style="font-size:24px; color:var(--text-muted)">s</span></div><div class="stat-label">${t("timeUsed")}</div></div>
                <div class="stat-item"><div class="stat-value">${gridSize}×${gridSize}</div><div class="stat-label">${t("gridSize")}</div></div>
                <div class="stat-item"><div class="stat-value">${avgMs}<span style="font-size:24px; color:var(--text-muted)">ms</span></div><div class="stat-label">${t("avgPerCell")}</div></div>
            </div>
            <div class="rating-badge ${rate.cls}">${rate.text}</div>
            ${isNew ? `<div class="new-record">${t("newRecord")}</div>` : ""}
            <div class="best-line">${t("personalBest")}: ${storage.getBest("schulte-grid")}ms</div>
            <div style="display:flex; gap:16px; justify-content:center; margin-top:32px;">
                <button class="btn-primary" id="sg-retry">${t("retry")}</button>
                <button class="btn-primary" id="sg-config" style="background:transparent;">${t("reconfig")}</button>
            </div>
        </div>
    `;
  document.getElementById("sg-retry").addEventListener("click", () => start());
  document
    .getElementById("sg-config")
    .addEventListener("click", () => renderIdle());
}

function renderIdle() {
  active = false;
  if (timer) {
    cancelAnimationFrame(timer);
    timer = null;
  }
  stage.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "center-stage";
  wrap.innerHTML = `
        <div class="big-number">${gridSize}×${gridSize}</div>
        <div class="big-label">${t("clickInOrder")}</div>
        ${storage.getBest("schulte-grid") != null ? `<div class="best-line">${t("personalBest")}: ${storage.getBest("schulte-grid")}ms</div>` : ""}
        <div class="aim-settings" style="margin-top:24px; margin-bottom:16px;">
            <div class="aim-setting-row">
                <label>${t("gridConfig")}</label>
                <input type="range" id="sg-size" min="3" max="7" value="${gridSize}">
                <span class="aim-val" id="sg-size-val">${gridSize}×${gridSize}</span>
            </div>
        </div>
        <button class="btn-primary" id="sg-start">${t("startTest")}</button>
    `;
  stage.appendChild(wrap);

  const sizeInput = document.getElementById("sg-size");
  const sizeVal = document.getElementById("sg-size-val");
  sizeInput.addEventListener("input", () => {
    gridSize = parseInt(sizeInput.value);
    totalCells = gridSize * gridSize;
    sizeVal.textContent = gridSize + "×" + gridSize;
  });

  document.getElementById("sg-start").addEventListener("click", start);
}

export function render(container) {
  stage = container;
  renderIdle();
}

export function cleanup() {
  active = false;
  if (timer) {
    cancelAnimationFrame(timer);
    timer = null;
  }
  cleanupFn = null;
}

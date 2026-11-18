import * as storage from "../storage.js";
import { t } from "../i18n.js";

let stage,
  cleanupFn = null;
let level = 1;
let startLevelConfig = 1;
let sequence = [];
let userIndex = 0;
let gridSize = 3;
let inputLocked = true;
let timers = [];

function ratingLabel(lvl) {
  if (lvl >= 11) return { text: t("ratingTop"), cls: "rating-top" };
  if (lvl >= 9) return { text: t("ratingGood"), cls: "rating-good" };
  if (lvl >= 7) return { text: t("ratingAvg"), cls: "rating-avg" };
  if (lvl >= 5) return { text: t("ratingNormal"), cls: "rating-avg" };
  return { text: t("ratingBelow"), cls: "rating-below" };
}

function getGridSize(lvl) {
  return Math.min(3 + Math.floor((lvl - 1) / 2), 6);
}

function clearTimers() {
  timers.forEach((t) => clearTimeout(t));
  timers = [];
}

function buildGrid() {
  gridSize = getGridSize(level);
  const cellCount = gridSize * gridSize;
  const count = Math.min(level, cellCount - 1);

  const pool = Array.from({ length: cellCount }, (_, i) => i);
  sequence = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    sequence.push(pool[idx]);
    pool.splice(idx, 1);
  }

  const grid = document.createElement("div");
  grid.className = "memory-grid";
  grid.style.gridTemplateColumns = `repeat(${gridSize}, 80px)`;
  grid.style.gap = "10px";

  for (let i = 0; i < cellCount; i++) {
    const cell = document.createElement("div");
    cell.className = "memory-cell";
    cell.style.width = "80px";
    cell.style.height = "80px";
    cell.dataset.idx = i;
    cell.addEventListener("click", () => onCellClick(i, cell));
    grid.appendChild(cell);
  }
  return grid;
}

function playSequence(grid) {
  inputLocked = true;
  userIndex = 0;
  stage.querySelector(".status-text").textContent = t("watchCarefully");

  sequence.forEach((idx, i) => {
    const tm = setTimeout(
      () => {
        const cell = grid.children[idx];
        if (!cell) return;
        cell.classList.add("active");
        const tm2 = setTimeout(() => cell.classList.remove("active"), 400);
        timers.push(tm2);
      },
      800 + i * 600,
    );
    timers.push(tm);
  });

  const tm = setTimeout(
    () => {
      inputLocked = false;
      stage.querySelector(".status-text").textContent = t("clickInOrder");
    },
    800 + sequence.length * 600 + 200,
  );
  timers.push(tm);
}

function onCellClick(idx, cell) {
  if (inputLocked) return;
  if (idx === sequence[userIndex]) {
    cell.classList.add("active");
    const tm = setTimeout(() => cell.classList.remove("active"), 300);
    timers.push(tm);
    userIndex++;
    if (userIndex >= sequence.length) {
      inputLocked = true;
      const tm = setTimeout(() => {
        level++;
        startLevel();
      }, 600);
      timers.push(tm);
    }
  } else {
    cell.classList.add("error");
    inputLocked = true;
    const tm = setTimeout(() => finish(level), 800);
    timers.push(tm);
  }
}

function startLevel() {
  clearTimers();
  stage.innerHTML = `
        <div class="center-stage">
            <div class="status-text" style="margin-bottom:24px; font-size:18px; color:var(--text-muted)">${t("level")} ${level}</div>
        </div>
    `;
  const center = stage.querySelector(".center-stage");
  const grid = buildGrid();
  center.appendChild(grid);
  playSequence(grid);
}

function finish(finalLevel) {
  clearTimers();
  const rate = ratingLabel(finalLevel);
  storage.pushHistory("visual-memory", { level: finalLevel });
  const isNew = storage.setBest("visual-memory", finalLevel);

  stage.innerHTML = `
        <div class="center-stage">
            <div class="big-number">${finalLevel}</div>
            <div class="big-label">${t("passedLevels")}</div>
            <div class="rating-badge ${rate.cls}">${rate.text}</div>
            ${isNew ? `<div class="new-record">${t("newRecord")}</div>` : ""}
            <div class="best-line">${t("personalBest")}: ${storage.getBest("visual-memory")} ${t("level")}</div>
            <button class="btn-primary" id="vm-retry">${t("retry")}</button>
        </div>
    `;
  document.getElementById("vm-retry").addEventListener("click", () => {
    level = startLevelConfig;
    renderIdle();
  });
}

function renderIdle() {
  level = startLevelConfig;
  stage.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "center-stage";
  wrap.innerHTML = `
        <div class="big-number">${startLevelConfig}</div>
        <div class="big-label">${t("vmStartFrom")} ${startLevelConfig} ${t("vmStartLevel")}</div>
        ${storage.getBest("visual-memory") != null ? `<div class="best-line">${t("personalBest")}: ${storage.getBest("visual-memory")} ${t("level")}</div>` : ""}
        <div class="aim-settings" style="margin-top:24px; margin-bottom:16px;">
            <div class="aim-setting-row">
                <label>${t("startLevelLabel")}</label>
                <input type="range" id="vm-start-level" min="1" max="10" value="${startLevelConfig}">
                <span class="aim-val" id="vm-start-val">${startLevelConfig}</span>
            </div>
        </div>
        <button class="btn-primary" id="vm-start">${t("startTest")}</button>
    `;
  stage.appendChild(wrap);

  const input = document.getElementById("vm-start-level");
  const val = document.getElementById("vm-start-val");
  input.addEventListener("input", () => {
    startLevelConfig = parseInt(input.value);
    val.textContent = startLevelConfig;
    wrap.querySelector(".big-number").textContent = startLevelConfig;
  });

  document.getElementById("vm-start").addEventListener("click", startLevel);
}

export function render(container) {
  stage = container;
  renderIdle();
}

export function cleanup() {
  clearTimers();
  inputLocked = true;
  const grid = stage?.querySelector(".memory-grid");
  if (grid) {
    grid.querySelectorAll(".memory-cell.error").forEach((c) => c.classList.remove("error"));
  }
  cleanupFn = null;
}

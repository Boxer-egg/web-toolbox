import * as storage from "../storage.js";
import { t } from "../i18n.js";

let stage,
  cleanupFn = null;
let level = 1;
let sequence = [];
let userIndex = 0;
let inputLocked = true;
let timers = [];

const GRID_SIZE = 3;
const CELL_COUNT = GRID_SIZE * GRID_SIZE;

function ratingLabel(lvl) {
  if (lvl >= 15) return { text: t("ratingTop"), cls: "rating-top" };
  if (lvl >= 12) return { text: t("ratingGood"), cls: "rating-good" };
  if (lvl >= 9) return { text: t("ratingAvg"), cls: "rating-avg" };
  if (lvl >= 6) return { text: t("ratingNormal"), cls: "rating-avg" };
  return { text: t("ratingBelow"), cls: "rating-below" };
}

function clearTimers() {
  timers.forEach((t) => clearTimeout(t));
  timers = [];
}

function buildGrid() {
  const grid = document.createElement("div");
  grid.className = "seq-grid";
  grid.id = "seq-grid";

  for (let i = 0; i < CELL_COUNT; i++) {
    const cell = document.createElement("div");
    cell.className = "seq-cell";
    cell.dataset.idx = i;
    cell.addEventListener("click", () => onCellClick(i, cell));
    grid.appendChild(cell);
  }
  return grid;
}

function extendSequence() {
  sequence.push(Math.floor(Math.random() * CELL_COUNT));
}

function playSequence(grid) {
  inputLocked = true;
  userIndex = 0;
  const status = stage.querySelector(".seq-status");
  if (status) status.textContent = t("watchCarefully");

  sequence.forEach((idx, i) => {
    const tm = setTimeout(
      () => {
        const cell = grid.children[idx];
        if (!cell) return;
        cell.classList.add("active");
        const tm2 = setTimeout(() => cell.classList.remove("active"), 350);
        timers.push(tm2);
      },
      600 + i * 500,
    );
    timers.push(tm);
  });

  const tm = setTimeout(
    () => {
      inputLocked = false;
      if (status) status.textContent = t("clickInOrder");
    },
    600 + sequence.length * 500 + 200,
  );
  timers.push(tm);
}

function onCellClick(idx, cell) {
  if (inputLocked) return;
  if (idx === sequence[userIndex]) {
    cell.classList.add("active");
    const tm = setTimeout(() => cell.classList.remove("active"), 250);
    timers.push(tm);
    userIndex++;
    if (userIndex >= sequence.length) {
      inputLocked = true;
      const tm = setTimeout(() => {
        level++;
        startLevel();
      }, 500);
      timers.push(tm);
    }
  } else {
    cell.classList.add("error");
    inputLocked = true;
    const tm = setTimeout(() => finish(level), 600);
    timers.push(tm);
  }
}

function startLevel() {
  clearTimers();
  extendSequence();
  stage.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "center-stage";
  wrap.innerHTML = `
        <div class="seq-status" style="margin-bottom:24px; font-size:18px; color:var(--text-muted)">${t("level")} ${level} · ${sequence.length}</div>
    `;
  const grid = buildGrid();
  wrap.appendChild(grid);
  stage.appendChild(wrap);
  playSequence(grid);
}

function finish(finalLevel) {
  clearTimers();
  const rate = ratingLabel(finalLevel);
  storage.pushHistory("sequence", { level: finalLevel });
  const isNew = storage.setBest("sequence", finalLevel);

  stage.innerHTML = `
        <div class="center-stage">
            <div class="big-number">${finalLevel}</div>
            <div class="big-label">${t("passedLevels")}</div>
            <div class="rating-badge ${rate.cls}">${rate.text}</div>
            ${isNew ? `<div class="new-record">${t("newRecord")}</div>` : ""}
            <div class="best-line">${t("personalBest")}: ${storage.getBest("sequence")} ${t("level")}</div>
            <button class="btn-primary" id="seq-retry">${t("retry")}</button>
        </div>
    `;
  document.getElementById("seq-retry").addEventListener("click", () => {
    level = 1;
    sequence = [];
    renderIdle();
  });
}

function renderIdle() {
  level = 1;
  sequence = [];
  stage.innerHTML = `
        <div class="center-stage">
            <div class="big-number">1</div>
            <div class="big-label">${t("clickInOrder")}</div>
            ${storage.getBest("sequence") != null ? `<div class="best-line">${t("personalBest")}: ${storage.getBest("sequence")} ${t("level")}</div>` : ""}
            <button class="btn-primary" id="seq-start">${t("startTest")}</button>
        </div>
    `;
  document.getElementById("seq-start").addEventListener("click", startLevel);
}

export function render(container) {
  stage = container;
  renderIdle();
}

export function cleanup() {
  clearTimers();
  inputLocked = true;
  const grid = stage?.querySelector(".seq-grid");
  if (grid) {
    grid.querySelectorAll(".seq-cell.error").forEach((c) => c.classList.remove("error"));
  }
  cleanupFn = null;
}

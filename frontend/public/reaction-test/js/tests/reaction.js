import { t } from "../i18n.js";
import * as storage from "../storage.js";

let stage,
  box,
  label,
  sub,
  cleanupFn = null;
let state = "idle";
let times = [];
let startTime = 0;
let waitTimer = null;
let currentRound = 0;
const TOTAL_ROUNDS = 5;

function ratingLabel(avg) {
  if (avg < 150) return { text: t("ratingTop"), cls: "rating-top" };
  if (avg < 200) return { text: t("ratingGood"), cls: "rating-good" };
  if (avg < 300) return { text: t("ratingAvg"), cls: "rating-avg" };
  return { text: t("ratingBelow"), cls: "rating-below" };
}

function clearTimers() {
  if (waitTimer) {
    clearTimeout(waitTimer);
    waitTimer = null;
  }
}

function createBox() {
  box = document.createElement("div");
  box.className = "rt-box";
  box.innerHTML = '<div class="rt-label"></div><div class="rt-sub"></div>';
  label = box.querySelector(".rt-label");
  sub = box.querySelector(".rt-sub");
  box.addEventListener("pointerdown", onPress);
  stage.appendChild(box);
}

function onPress(e) {
  if (e.pointerType === "mouse" && e.button !== 0) return;
  press();
}

function onKeyDown(e) {
  if (e.repeat) return;
  if (e.target.closest("button, input, a")) return;
  if (e.code !== "Space" && e.code !== "Enter") return;
  e.preventDefault();
  press();
}

function press() {
  if (state === "idle") {
    startRound();
    return;
  }
  if (state === "finished") return;

  if (state === "waiting") {
    clearTimers();
    state = "idle";
    box.style.backgroundColor = "#ff4d4d";
    label.textContent = t("tooEarly");
    sub.textContent = t("clickRetry");
    return;
  }

  if (state === "ready") {
    const ms = Math.round(performance.now() - startTime);
    times.push(ms);
    currentRound++;
    state = "result";
    box.style.backgroundColor = "var(--surface)";
    label.textContent = ms + " ms";
    sub.textContent =
      currentRound >= TOTAL_ROUNDS ? t("clickFinish") : t("clickContinue");
    return;
  }

  if (state === "result") {
    startRound();
  }
}

function startRound() {
  if (currentRound >= TOTAL_ROUNDS) {
    showResult();
    return;
  }
  state = "waiting";
  box.style.backgroundColor = "#7a1f1f";
  label.textContent = t("pleaseWait");
  sub.textContent = t("round", currentRound + 1, TOTAL_ROUNDS);

  const delay = 2000 + Math.random() * 3000;
  waitTimer = setTimeout(() => {
    box.style.backgroundColor = "#2ecc40";
    startTime = performance.now();
    state = "ready";
  }, delay);
}

function showResult() {
  state = "finished";
  clearTimers();
  stage.innerHTML = "";
  const avg = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
  const best = Math.min(...times);
  const worst = Math.max(...times);
  const rate = ratingLabel(avg);

  storage.pushHistory("reaction", { best, avg, worst, times: [...times] });
  const isNew = storage.setBest("reaction", best, true);

  stage.innerHTML = `
        <div class="center-stage">
            <div class="stats-row">
                <div class="stat-item"><div class="stat-value">${best}<span style="font-size:24px; color:var(--text-muted)">ms</span></div><div class="stat-label">${t("fastest")}</div></div>
                <div class="stat-item"><div class="stat-value">${avg}<span style="font-size:24px; color:var(--text-muted)">ms</span></div><div class="stat-label">${t("average")}</div></div>
                <div class="stat-item"><div class="stat-value">${worst}<span style="font-size:24px; color:var(--text-muted)">ms</span></div><div class="stat-label">${t("slowest")}</div></div>
            </div>
            <div class="rating-badge ${rate.cls}">${rate.text}</div>
            ${isNew ? `<div class="new-record">${t("newRecord")}</div>` : ""}
            <button class="btn-primary" id="rt-retry">${t("retry")}</button>
        </div>
    `;
  document.getElementById("rt-retry").addEventListener("click", () => {
    times = [];
    currentRound = 0;
    state = "idle";
    renderIdle();
  });
}

function renderIdle() {
  stage.innerHTML = "";
  createBox();
  box.style.backgroundColor = "var(--surface)";
  label.textContent = t("clickAnywhere");
  sub.textContent = "";
  const best = storage.getBest("reaction");
  if (best != null) {
    const line = document.createElement("div");
    line.className = "best-line";
    line.textContent = `${t("personalBest")}: ${best} ms`;
    stage.appendChild(line);
  }
}

export function render(container) {
  stage = container;
  renderIdle();
  document.addEventListener("keydown", onKeyDown);
  cleanupFn = () => {
    clearTimers();
    document.removeEventListener("keydown", onKeyDown);
  };
}

export function cleanup() {
  clearTimers();
  if (cleanupFn) {
    cleanupFn();
    cleanupFn = null;
  }
  if (box) {
    box.removeEventListener("pointerdown", onPress);
    box = null;
  }
  label = null;
  sub = null;
  times = [];
  currentRound = 0;
  state = "idle";
}

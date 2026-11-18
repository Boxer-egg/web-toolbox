import { t } from "../i18n.js";
import * as storage from "../storage.js";

let stage,
  cleanupFn = null;
let level = 1;
let digits = [];
let input = "";
let timers = [];
let flashDuration = 125;
let inputLocked = false;

function ratingLabel(bits) {
  if (bits >= 12) return { text: t("ratingTop"), cls: "rating-top" };
  if (bits >= 10) return { text: t("ratingGood"), cls: "rating-good" };
  if (bits >= 8) return { text: t("ratingAvg"), cls: "rating-avg" };
  if (bits >= 6) return { text: t("ratingAvg"), cls: "rating-avg" };
  return { text: t("ratingBelow"), cls: "rating-below" };
}

function clearTimers() {
  timers.forEach((t) => clearTimeout(t));
  timers = [];
}

function generateDigits(count) {
  return Array.from({ length: count }, () => Math.floor(Math.random() * 10));
}

function showFlash() {
  const count = level + 4;
  digits = generateDigits(count);
  input = "";

  const bar = document.getElementById("num-bar");
  if (bar) {
    bar.textContent = digits.join("");
    bar.style.color = "var(--text)";
  }

  const tm = setTimeout(() => {
    if (bar) {
      bar.textContent = "\u00A0";
      bar.style.color = "var(--accent)";
    }
    showInput();
  }, flashDuration);
  timers.push(tm);
}

function showInput() {
  const hint = document.getElementById("nm-hint");
  if (hint) hint.textContent = t("rememberSeq");

  const numpadEl = document.getElementById("nm-numpad");
  if (numpadEl) numpadEl.classList.remove("hide");

  updateInputDisplay();
}

function updateInputDisplay() {
  const bar = document.getElementById("num-bar");
  if (bar) bar.textContent = input || "\u00A0";
}

function onNum(n) {
  if (inputLocked || input.length >= digits.length) return;
  input += n;
  updateInputDisplay();
  if (input.length === digits.length) {
    inputLocked = true;
    check();
  }
}

function onBackspace() {
  if (inputLocked || input.length === 0) return;
  input = input.slice(0, -1);
  updateInputDisplay();
}

function check() {
  const correct = digits.join("");
  if (input === correct) {
    const bar = document.getElementById("num-bar");
    if (bar) bar.style.color = "#2ecc40";
    level++;

    const numpadEl = document.getElementById("nm-numpad");
    if (numpadEl) numpadEl.classList.add("hide");

    const center = stage.querySelector(".center-stage");
    if (center && !document.getElementById("nm-next")) {
      const nextBtn = document.createElement("button");
      nextBtn.className = "btn-primary";
      nextBtn.id = "nm-next";
      nextBtn.textContent = t("next");
      nextBtn.style.marginTop = "24px";
      nextBtn.addEventListener("click", () => startLevel());
      center.appendChild(nextBtn);
    }
  } else {
    showCompare();
  }
}

function showCompare() {
  clearTimers();
  const center = stage.querySelector(".center-stage");
  const correctStr = digits.join("");
  const inputStr = input.padEnd(digits.length, "\u00A0");

  let inputHtml = "";
  for (let i = 0; i < digits.length; i++) {
    const c = inputStr[i];
    const isWrong = i >= input.length || input[i] !== String(digits[i]);
    const cls = isWrong ? "nm-wrong" : "nm-correct";
    inputHtml += `<span class="${cls}">${c}</span>`;
  }

  const bits = level > 1 ? level + 3 : 0;
  const rate = ratingLabel(bits);
  storage.pushHistory("number-memory", { level, digits: bits });
  const isNew = storage.setBest("number-memory", bits);

  center.innerHTML = `
        <div class="status-text" style="margin-bottom:24px; font-size:18px; color:var(--error)">${t("wrongAnswer")}</div>
        <div style="margin-bottom:16px; color:var(--text-muted); font-size:13px;">${t("correctAnswer")}</div>
        <div class="num-bar" style="margin-bottom:32px;">${correctStr}</div>
        <div style="margin-bottom:16px; color:var(--text-muted); font-size:13px;">${t("yourInput")}</div>
        <div class="num-bar" style="margin-bottom:32px;">${inputHtml}</div>
        <div class="rating-badge ${rate.cls}" style="margin-bottom:16px;">${rate.text}</div>
        ${isNew && bits > 0 ? `<div class="new-record">${t("newRecord")}</div>` : ""}
        <div class="best-line" style="margin-bottom:16px;">${t("personalBest")}: ${storage.getBest("number-memory")} ${t("highestBits")}</div>
        <button class="btn-primary" id="nm-retry" style="margin-top:32px;">${t("retry")}</button>
    `;

  document.getElementById("nm-retry").addEventListener("click", () => {
    level = 1;
    renderIdle();
  });
}

function startLevel() {
  inputLocked = false;
  clearTimers();

  const nextBtn = document.getElementById("nm-next");
  if (nextBtn) nextBtn.remove();

  const settings = stage.querySelector(".aim-settings");
  const startBtn = document.getElementById("nm-start");
  if (settings) settings.classList.add("hide");
  if (startBtn) startBtn.classList.add("hide");

  const bar = document.getElementById("num-bar");
  const numpadEl = document.getElementById("nm-numpad");
  const hint = document.getElementById("nm-hint");

  if (bar) {
    bar.textContent = "\u00A0";
    bar.style.color = "var(--text)";
  }
  if (numpadEl) numpadEl.classList.add("hide");
  if (hint) hint.textContent = t("rememberNumbers");

  showFlash();
}

function onKey(e) {
  if (!stage.querySelector("#nm-numpad")) return;
  if (stage.querySelector("#nm-numpad").classList.contains("hide")) return;
  if (e.key >= "0" && e.key <= "9") {
    e.preventDefault();
    onNum(e.key);
  } else if (e.key === "Backspace") {
    e.preventDefault();
    onBackspace();
  } else if (
    e.key === "Enter" &&
    input.length === digits.length &&
    !inputLocked
  ) {
    e.preventDefault();
    inputLocked = true;
    check();
  }
}

function renderIdle() {
  inputLocked = false;
  level = 1;
  stage.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "center-stage";
  wrap.innerHTML = `
        <div class="num-bar" id="num-bar" style="color: var(--text-muted);">00000</div>
        ${storage.getBest("number-memory") != null ? `<div class="best-line">${t("personalBest")}: ${storage.getBest("number-memory")} ${t("highestBits")}</div>` : ""}
        <div class="numpad hide" id="nm-numpad">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="numpad-btn" data-num="${n}">${n}</button>`).join("")}
            <button class="numpad-btn" style="grid-column:2" data-num="0">0</button>
            <button class="numpad-btn" style="grid-column:3" data-action="backspace">⌫</button>
        </div>
        <div style="margin-top:12px; color:var(--text-muted); font-size:13px;" id="nm-hint">${t("rememberNumbers")}</div>
        <div class="aim-settings" style="margin-top:24px; margin-bottom:16px;">
            <div class="aim-setting-row">
                <label>${t("flashDuration")}</label>
                <input type="range" id="nm-duration" min="50" max="500" step="25" value="${flashDuration}">
                <span class="aim-val" id="nm-duration-val">${flashDuration}ms</span>
            </div>
        </div>
        <button class="btn-primary" id="nm-start">${t("startTest")}</button>
    `;
  stage.appendChild(wrap);

  // 绑定 numpad 事件（只绑定一次，元素始终存在）
  wrap.querySelectorAll(".numpad-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.dataset.action;
      if (action === "backspace") onBackspace();
      else onNum(btn.dataset.num);
    });
  });

  const durInput = document.getElementById("nm-duration");
  const durVal = document.getElementById("nm-duration-val");
  durInput.addEventListener("input", () => {
    flashDuration = parseInt(durInput.value);
    durVal.textContent = flashDuration + "ms";
  });

  document.getElementById("nm-start").addEventListener("click", startLevel);
}

export function render(container) {
  stage = container;
  renderIdle();
  document.addEventListener("keydown", onKey);
  cleanupFn = () => document.removeEventListener("keydown", onKey);
}

export function cleanup() {
  clearTimers();
  if (cleanupFn) {
    cleanupFn();
    cleanupFn = null;
  }
}

import * as storage from "../storage.js";
import { t } from "../i18n.js";

let stage,
  area,
  cleanupFn = null;
let active = false;
let raf = null;
let endTime = 0;
const DURATION = 30000;
const TARGET_SIZE = 56;
const RADIUS = TARGET_SIZE / 2;

let targetX = 0,
  targetY = 0;
let velX = 0,
  velY = 0;
let mouseX = -9999,
  mouseY = -9999;
let targetEl = null;
let targetOn = false;
let totalFrames = 0,
  hitFrames = 0;

function ratingLabel(pct) {
  if (pct >= 98) return { text: t("ratingTop"), cls: "rating-top" };
  if (pct >= 95) return { text: t("ratingGood"), cls: "rating-good" };
  if (pct >= 90) return { text: t("ratingAvg"), cls: "rating-avg" };
  if (pct >= 80) return { text: t("ratingNormal"), cls: "rating-avg" };
  return { text: t("ratingBelow"), cls: "rating-below" };
}

function resetTarget() {
  const rect = area.getBoundingClientRect();
  const maxW = rect.width - TARGET_SIZE;
  const maxH = rect.height - TARGET_SIZE;
  targetX = Math.random() * maxW;
  targetY = Math.random() * maxH;
  const speed = 220; // px/s
  const angle = Math.random() * Math.PI * 2;
  velX = Math.cos(angle) * speed;
  velY = Math.sin(angle) * speed;
}

function updateHUD(remaining, pct) {
  let hud = area.querySelector(".info-hud");
  if (!hud) {
    hud = document.createElement("div");
    hud.className = "info-hud";
    area.appendChild(hud);
  }
  hud.innerHTML = `
        <div class="info-hud-item">${t("remaining")} <span>${(remaining / 1000).toFixed(1)}</span> ${t("second")}</div>
        <div class="info-hud-item">${t("accuracy")} <span>${pct.toFixed(1)}</span>%</div>
    `;
}

let lastT = 0;
function loopAcc(now) {
  if (!active) return;
  if (!lastT) lastT = now;
  let dt = (now - lastT) / 1000;
  lastT = now;
  if (dt > 0.05) {
    // clamp lag spikes and sync lastT to avoid time debt accumulating
    lastT = now - 0.05 * 1000;
    dt = 0.05;
  }

  const rect = area.getBoundingClientRect();
  const maxW = rect.width - TARGET_SIZE;
  const maxH = rect.height - TARGET_SIZE;

  targetX += velX * dt;
  targetY += velY * dt;

  if (targetX <= 0) {
    targetX = 0;
    velX = Math.abs(velX);
  }
  if (targetX >= maxW) {
    targetX = maxW;
    velX = -Math.abs(velX);
  }
  if (targetY <= 0) {
    targetY = 0;
    velY = Math.abs(velY);
  }
  if (targetY >= maxH) {
    targetY = maxH;
    velY = -Math.abs(velY);
  }

  if (targetEl) {
    targetEl.style.transform = `translate(${targetX}px, ${targetY}px)`;
  }

  // Check hit
  const centerX = rect.left + targetX + RADIUS;
  const centerY = rect.top + targetY + RADIUS;
  const dist = Math.hypot(mouseX - centerX, mouseY - centerY);
  totalFrames++;
  const on = dist <= RADIUS;
  if (on) hitFrames++;
  if (on !== targetOn && targetEl) {
    targetEl.classList.toggle("on", on);
    targetOn = on;
  }

  const remaining = Math.max(0, endTime - now);
  const pct = totalFrames > 0 ? (hitFrames / totalFrames) * 100 : 0;
  updateHUD(remaining, pct);

  if (remaining <= 0) {
    finish(pct);
    return;
  }
  raf = requestAnimationFrame(loopAcc);
}

function start() {
  active = true;
  totalFrames = 0;
  hitFrames = 0;
  lastT = 0;
  endTime = performance.now() + DURATION;
  stage.innerHTML = "";
  area = document.createElement("div");
  area.className = "track-area";
  stage.appendChild(area);

  const target = document.createElement("div");
  target.className = "track-target";
  area.appendChild(target);
  targetEl = target;
  targetOn = false;

  resetTarget();

  const onMove = (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
  };
  const onLeave = () => {
    mouseX = -9999;
    mouseY = -9999;
  };
  area.addEventListener("mousemove", onMove);
  area.addEventListener("mouseleave", onLeave);
  cleanupFn = () => {
    area.removeEventListener("mousemove", onMove);
    area.removeEventListener("mouseleave", onLeave);
  };

  raf = requestAnimationFrame(loopAcc);
}

function finish(pct) {
  active = false;
  if (raf) {
    cancelAnimationFrame(raf);
    raf = null;
  }
  if (cleanupFn) {
    cleanupFn();
    cleanupFn = null;
  }

  const rounded = Math.round(pct * 10) / 10;
  const rate = ratingLabel(rounded);

  storage.pushHistory("tracking", { accuracy: rounded });
  const isNew = storage.setBest("tracking", rounded);

  stage.innerHTML = `
        <div class="center-stage">
            <div class="big-number">${rounded.toFixed(1)}<span style="font-size:32px; color:var(--text-muted)">%</span></div>
            <div class="big-label">${t("accuracy")}</div>
            <div class="rating-badge ${rate.cls}">${rate.text}</div>
            ${isNew ? `<div class="new-record">${t("newRecord")}</div>` : ""}
            <div class="best-line">${t("personalBest")}: ${storage.getBest("tracking").toFixed(1)}%</div>
            <button class="btn-primary" id="track-retry">${t("retry")}</button>
        </div>
    `;
  document
    .getElementById("track-retry")
    .addEventListener("click", () => renderIdle());
}

function renderIdle() {
  stage.innerHTML = `
        <div class="center-stage">
            <div class="big-number">30</div>
            <div class="big-label">${t("trackIdleDesc")}</div>
            ${storage.getBest("tracking") != null ? `<div class="best-line">${t("personalBest")}: ${storage.getBest("tracking").toFixed(1)}%</div>` : ""}
            <button class="btn-primary" id="track-start">${t("startTest")}</button>
        </div>
    `;
  document.getElementById("track-start").addEventListener("click", start);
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
  if (cleanupFn) {
    cleanupFn();
    cleanupFn = null;
  }
  mouseX = -9999;
  mouseY = -9999;
  targetEl = null;
  targetOn = false;
}

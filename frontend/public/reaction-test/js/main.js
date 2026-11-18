import * as storage from "./storage.js";
import { t, lang } from "./i18n.js";

const app = document.getElementById("app");
let currentModule = null;
let currentCleanup = null;

export const TESTS = {
  reaction: { icon: "⚡", key: "reaction" },
  aim: { icon: "🎯", key: "aim" },
  tracking: { icon: "🖱", key: "tracking" },
  "visual-memory": { icon: "🧩", key: "visual-memory" },
  "number-memory": { icon: "🔢", key: "number-memory" },
  sequence: { icon: "📋", key: "sequence" },
  "schulte-grid": { icon: "🔲", key: "schulte-grid" },
};

const MODULE_PATHS = {
  reaction: "./tests/reaction.js",
  aim: "./tests/aim.js",
  tracking: "./tests/tracking.js",
  "visual-memory": "./tests/visual-memory.js",
  "number-memory": "./tests/number-memory.js",
  sequence: "./tests/sequence.js",
  "schulte-grid": "./tests/schulte-grid.js",
};

const TEST_META = {
  reaction: {
    title: t("reactionTitle"),
    desc: t("reactionDesc"),
  },
  aim: { title: t("aimTitle"), desc: t("aimDescLong") },
  tracking: {
    title: t("trackingTitle"),
    desc: t("trackingDesc"),
  },
  "visual-memory": {
    title: t("vmTitle"),
    desc: t("vmDesc"),
  },
  "number-memory": {
    title: t("nmTitle"),
    desc: t("nmDescLong"),
  },
  sequence: {
    title: t("seqTitle"),
    desc: t("sequenceDesc"),
  },
  "schulte-grid": {
    title: t("sgTitle"),
    desc: t("sgDescLong"),
  },
};

function renderThemeToggle() {
  const existing = document.getElementById("theme-toggle");
  if (existing) existing.remove();
  const wrap = document.createElement("div");
  wrap.id = "theme-toggle";
  wrap.className = "theme-toggle";
  wrap.innerHTML = `
    <span class="theme-dot" data-color="#f0f0f0" style="background:#f0f0f0;border:1px solid #ccc"></span>
    <span class="theme-dot" data-color="#666666" style="background:#666666;border:1px solid #888"></span>
    <span class="theme-dot" data-color="#333333" style="background:#333333;border:1px solid #555"></span>
    <span class="theme-dot" data-color="#080808" style="background:#080808;border:1px solid #444"></span>
  `;
  wrap.querySelectorAll(".theme-dot").forEach((dot) => {
    dot.addEventListener("click", () => applyTheme(dot.dataset.color));
  });
  return wrap;
}

function applyTheme(color) {
  storage.set("theme", color);
  const isDark =
    color === "#666666" || color === "#333333" || color === "#080808";
  document.documentElement.style.setProperty("--bg", color);
  if (isDark) {
    let surface, surfaceHover, border, borderHover;
    if (color === "#666666") {
      surface = "#555555";
      surfaceHover = "#777777";
      border = "#444444";
      borderHover = "#888888";
    } else if (color === "#333333") {
      surface = "#3a3a3a";
      surfaceHover = "#4a4a4a";
      border = "#222222";
      borderHover = "#3a3a3a";
    } else {
      surface = "#111111";
      surfaceHover = "#1a1a1a";
      border = "#222222";
      borderHover = "#3a3a3a";
    }
    document.documentElement.style.setProperty("--surface", surface);
    document.documentElement.style.setProperty("--surface-hover", surfaceHover);
    document.documentElement.style.setProperty("--text", "#e5e5e5");
    document.documentElement.style.setProperty("--text-muted", "#aaaaaa");
    document.documentElement.style.setProperty("--border", border);
    document.documentElement.style.setProperty("--border-hover", borderHover);
  } else {
    document.documentElement.style.setProperty("--surface", "#e8e8e8");
    document.documentElement.style.setProperty("--surface-hover", "#dddddd");
    document.documentElement.style.setProperty("--text", "#111111");
    document.documentElement.style.setProperty("--text-muted", "#666666");
    document.documentElement.style.setProperty("--border", "#dddddd");
    document.documentElement.style.setProperty("--border-hover", "#bbbbbb");
  }
}

function initTheme() {
  const saved = storage.get("theme") || "#080808";
  if (saved === "#1a1a1a" || saved === "#ffffff") {
    storage.set("theme", "#080808");
    applyTheme("#080808");
  } else {
    applyTheme(saved);
  }
}

function renderSidebar(activeKey) {
  const existing = document.getElementById("sidebar");
  if (existing) existing.remove();
  const sidebar = document.createElement("nav");
  sidebar.id = "sidebar";
  sidebar.className = "sidebar";
  sidebar.innerHTML = "";
  for (const [key, info] of Object.entries(TESTS)) {
    const item = document.createElement("a");
    item.className = "sidebar-item" + (key === activeKey ? " active" : "");
    item.href = `#/${key}`;
    item.innerHTML = `<span class="sidebar-icon">${info.icon}</span><span class="sidebar-label">${TEST_META[key].title}</span>`;
    sidebar.appendChild(item);
  }
  sidebar.appendChild(renderThemeToggle());
  app.appendChild(sidebar);
}

function renderHeader(showBack) {
  const existing = app.querySelector("header");
  if (existing) existing.remove();
  const header = document.createElement("header");
  header.innerHTML = `
    <h1><a href="#/">${t("brand")}</a></h1>
    ${showBack ? `<button class="btn-back" id="btn-back">${t("back")}</button>` : ""}
  `;
  app.insertBefore(header, app.firstChild);
  if (showBack) {
    document.getElementById("btn-back").addEventListener("click", () => {
      location.hash = "/";
    });
  }
}

function renderHome() {
  if (currentCleanup) {
    currentCleanup();
    currentCleanup = null;
  }
  currentModule = null;
  app.innerHTML = "";
  renderHeader(false);
  renderSidebar("");

  const container = document.createElement("div");
  container.className = "container";
  container.innerHTML = `
    <div class="page-title">${t("testCollection")}</div>
    <div class="page-desc">${t("testDesc")}</div>
    <div class="grid" id="home-grid"></div>
  `;
  app.appendChild(container);

  const grid = container.querySelector("#home-grid");
  for (const [key, info] of Object.entries(TESTS)) {
    const meta = TEST_META[key];
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `<h3>${meta.title}</h3><p>${meta.desc}</p>`;
    card.addEventListener("click", () => {
      location.hash = `/${key}`;
    });
    grid.appendChild(card);
  }
}

async function loadTest(key) {
  if (!TESTS[key]) {
    location.hash = "/";
    return;
  }
  if (currentCleanup) {
    currentCleanup();
    currentCleanup = null;
  }

  app.innerHTML = "";
  renderHeader(true);
  renderSidebar(key);

  const meta = TEST_META[key];
  const container = document.createElement("div");
  container.className = "container";
  container.innerHTML = `
    <div class="page-title">${meta.title}</div>
    <div class="page-desc">${meta.desc}</div>
    <div class="test-area" id="test-stage"></div>
  `;
  app.appendChild(container);
  const stage = container.querySelector("#test-stage");

  try {
    const mod = await import(MODULE_PATHS[key]);
    currentModule = mod;
    if (mod.cleanup) currentCleanup = mod.cleanup;
    if (mod.render) mod.render(stage);
  } catch (e) {
    console.error(e);
    stage.innerHTML = `<div class="center-stage"><p class="status-text">${t("loadFail")}</p></div>`;
  }
}

function route() {
  const hash = location.hash.replace("#", "") || "/";
  const path = hash.replace(/^\//, "");
  if (!path || path === "/") {
    renderHome();
  } else {
    loadTest(path);
  }
}

initTheme();
window.addEventListener("hashchange", route);
route();

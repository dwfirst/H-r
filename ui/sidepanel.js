"use strict";

const CHANNELS = ["scan", "storage", "net", "pattern"];
const COLORS = {
  scan: ["#c8a2ff", "#9d4edd"],
  storage: ["#c8a2ff", "#6f3a98"],
  net: ["#73e6dc", "#c8a2ff"],
  pattern: ["#78f0b2", "#718cff"]
};
const state = { domain: "", tabId: null, enabled: false, events: [], profile: null, score: 0, status: "NOMINAL", channel: "scan" };
const elements = Object.fromEntries([
  "domain", "active-indicator", "status", "score", "monitor",
  "allow", "block", "reset", "drawer-title", "event-list", "message"
].map((id) => [id, document.getElementById(id)]));

const setMessage = (text = "") => {
  elements.message.textContent = text;
};

const request = async (message) => {
  const result = await chrome.runtime.sendMessage(message);
  if (!result?.ok) throw new Error(result?.error || "Hōr could not complete that action.");
  return result;
};

const activeState = (next) => {
  if (next.tabId !== state.tabId || next.domain !== state.domain) {
    state.events = [];
    state.score = 0;
    state.status = "NOMINAL";
  }
  Object.assign(state, next);
  render();
};

const loadState = async () => {
  try {
    activeState(await request({ type: "GET_STATE" }));
    setMessage("");
  } catch (error) {
    state.domain = "";
    state.tabId = null;
    state.enabled = false;
    state.profile = null;
    state.events = [];
    state.score = 0;
    state.status = "NOMINAL";
    render();
    setMessage(error.message);
  }
};

const feedback = async (action) => {
  try {
    await request({ type: "FEEDBACK", action });
    await loadState();
    setMessage(action === "allow" ? "This site is set to learn with a more tolerant baseline." :
      "This site is set to use stricter anomaly sensitivity.");
  } catch (error) {
    setMessage(error.message);
  }
};

elements.monitor.addEventListener("click", async () => {
  try {
    await request({ type: "SET_MONITORING", enabled: !state.enabled });
    await loadState();
    setMessage(state.enabled ? "Monitoring is active for this tab." : "Monitoring stopped.");
  } catch (error) {
    setMessage(error.message);
  }
});
elements.allow.addEventListener("click", () => feedback("allow"));
elements.block.addEventListener("click", () => feedback("block"));
elements.reset.addEventListener("click", async () => {
  if (!window.confirm("Delete all Hōr profiles and recent events from this browser?")) return;
  try {
    await request({ type: "RESET_DB" });
    await loadState();
    setMessage("Local profile database cleared.");
  } catch (error) {
    setMessage(error.message);
  }
});

document.querySelectorAll(".sphere-card").forEach((card) => {
  card.addEventListener("click", () => {
    state.channel = card.dataset.channel;
    document.getElementById("drawer").hidden = false;
    renderEvents();
    document.querySelectorAll(".sphere-card").forEach((item) =>
      item.classList.toggle("selected", item === card));
  });
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "STATE_UPDATE" && message.tabId === state.tabId) {
    activeState(message);
  }
  if (message?.type === "DB_RESET") loadState();
});
chrome.tabs.onActivated.addListener(loadState);
chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.active) loadState();
});

const formatTime = (timestamp) => new Date(timestamp).toLocaleTimeString([], {
  minute: "2-digit", second: "2-digit"
});

const renderEvents = () => {
  elements["drawer-title"].textContent = `${state.channel.toUpperCase()} EVENTS`;
  const entries = state.events.filter((event) =>
    Date.now() - event.timestamp <= 10_000 &&
    (state.channel === "pattern" || event.category === state.channel))
    .sort((a, b) => b.timestamp - a.timestamp);
  elements["event-list"].replaceChildren();
  if (!entries.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = state.enabled ? "No recent events for this channel." :
      "Enable monitoring to observe this tab.";
    elements["event-list"].append(empty);
    return;
  }
  for (const event of entries) {
    const row = document.createElement("li");
    const time = document.createElement("span");
    time.className = "time";
    time.textContent = formatTime(event.timestamp);
    const description = document.createElement("span");
    description.className = "event";
    const target = event.host ? ` ${event.host}${event.port ? `:${event.port}` : ""}` : "";
    const gesture = ` · user active: ${event.userActive}`;
    description.textContent = `${event.method}${target}${gesture}`;
    row.append(time, description);
    elements["event-list"].append(row);
  }
};

const drawSphere = (canvas, channel, value, events, time) => {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const scale = window.devicePixelRatio || 1;
  const width = Math.round(rect.width * scale);
  const height = Math.round(rect.height * scale);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const context = canvas.getContext("2d");
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, rect.width, rect.height);
  const cx = rect.width / 2;
  const cy = rect.height / 2 + 5;
  const radius = Math.max(12, Math.min(rect.width, rect.height) * 0.37);
  const [bright, dark] = COLORS[channel];
  const recent = events.filter((event) => Date.now() - event.timestamp < 3000);
  const intensity = Math.min(1, Math.max(value, recent.length / 8));

  context.save();
  context.beginPath();
  context.arc(cx, cy, radius, 0, Math.PI * 2);
  context.clip();
  const glow = context.createRadialGradient(cx, cy, 1, cx, cy, radius);
  glow.addColorStop(0, `${bright}${Math.round(22 + intensity * 65).toString(16).padStart(2, "0")}`);
  glow.addColorStop(1, "#08060d00");
  context.fillStyle = glow;
  context.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  if (channel === "scan") {
    for (let i = 0; i < 3; i++) {
      const progress = ((time / 2300 + i / 3) % 1);
      context.beginPath();
      context.arc(cx, cy, radius * progress, 0, Math.PI * 2);
      context.strokeStyle = `${bright}${Math.round((1 - progress) * (75 + intensity * 150)).toString(16).padStart(2, "0")}`;
      context.lineWidth = 1.2;
      context.stroke();
    }
  } else if (channel === "storage") {
    context.strokeStyle = `${dark}88`;
    context.lineWidth = 1;
    for (const fraction of [.35, .68, 1]) {
      context.beginPath();
      context.arc(cx, cy, radius * fraction, 0, Math.PI * 2);
      context.stroke();
    }
    const angle = time / 750;
    const sweep = context.createLinearGradient(cx, cy, cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    sweep.addColorStop(0, `${bright}88`);
    sweep.addColorStop(1, `${bright}00`);
    context.beginPath();
    context.moveTo(cx, cy);
    context.arc(cx, cy, radius, angle - .55, angle);
    context.closePath();
    context.fillStyle = sweep;
    context.fill();
    recent.forEach((event, index) => {
      const a = (event.timestamp % 3000) / 3000 * Math.PI * 2;
      const r = radius * (.25 + ((event.timestamp + index * 71) % 700) / 1000);
      context.beginPath();
      context.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2, 0, Math.PI * 2);
      context.fillStyle = bright;
      context.fill();
    });
  } else if (channel === "net") {
    context.beginPath();
    const points = 48;
    for (let i = 0; i < points; i++) {
      const x = cx - radius + (i / (points - 1)) * radius * 2;
      const nearest = recent.reduce((max, event) =>
        Math.max(max, 1 - Math.abs(time - event.timestamp) / 3000), 0);
      const pulse = i > points - 1 - Math.floor(nearest * 8) ?
        Math.sin(i * 3.4) * nearest * radius * .55 : Math.sin(i * .7 + time / 400) * 2;
      const y = cy - pulse;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.strokeStyle = `${bright}dd`;
    context.lineWidth = 1.5;
    context.shadowColor = bright;
    context.shadowBlur = 7;
    context.stroke();
  } else {
    context.font = "9px Consolas, monospace";
    context.textAlign = "center";
    const glyphs = "01<>[]{}+-*#";
    for (let row = 0; row < 7; row++) {
      const y = cy - radius + ((time / 200 + row * 17) % (radius * 2));
      const alpha = Math.min(1, .2 + intensity + row / 12);
      context.fillStyle = `${bright}${Math.round(alpha * 180).toString(16).padStart(2, "0")}`;
      context.fillText(glyphs[(row * 3 + Math.floor(time / 500)) % glyphs.length], cx - radius * .45, y);
      context.fillText(glyphs[(row * 7 + 4 + Math.floor(time / 700)) % glyphs.length], cx + radius * .4, y - 10);
    }
  }
  context.restore();
  context.beginPath();
  context.arc(cx, cy, radius, 0, Math.PI * 2);
  context.strokeStyle = `${bright}88`;
  context.lineWidth = 1;
  context.stroke();
};

const render = () => {
  elements.domain.textContent = state.domain || "NO ACTIVE SITE";
  elements.status.textContent = state.status || "NOMINAL";
  elements.status.dataset.state = state.status || "NOMINAL";
  elements.score.textContent = Number(state.score || 0).toFixed(2);
  document.getElementById("active-indicator").classList.toggle("active", state.enabled);
  elements.monitor.textContent = state.enabled ? "STOP MONITORING" : "START MONITORING";
  elements.monitor.classList.toggle("on", state.enabled);
  elements.monitor.disabled = !state.domain;
  elements.allow.disabled = !state.domain;
  elements.block.disabled = !state.domain;
  const vector = state.profile?.ewmaVector || {};
  for (const channel of CHANNELS) {
    document.getElementById(`${channel}-value`).textContent =
      Number(channel === "pattern" ? state.score || 0 : vector[channel] || 0).toFixed(2);
  }
  renderEvents();
};

let lastFrame = 0;
let animationFrame = null;
const frame = (timestamp) => {
  animationFrame = requestAnimationFrame(frame);
  if (timestamp - lastFrame < 33) return;
  lastFrame = timestamp;
  document.querySelectorAll(".sphere-card").forEach((card) => {
    const channel = card.dataset.channel;
    const vector = state.profile?.ewmaVector || {};
    drawSphere(card.querySelector("canvas"), channel,
      channel === "pattern" ? state.score || 0 : vector[channel] || 0,
      state.events.filter((event) => event.category === channel), timestamp);
  });
};

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (animationFrame !== null) cancelAnimationFrame(animationFrame);
    animationFrame = null;
  } else {
    lastFrame = 0;
    if (animationFrame === null) animationFrame = requestAnimationFrame(frame);
  }
});
animationFrame = requestAnimationFrame(frame);
loadState();

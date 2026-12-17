"use strict";

importScripts("db.js");

const ALPHA = 0.2;
const WINDOW_MS = 3000;
const EVENT_TTL_MS = 10_000;
const CHANNELS = ["scan", "storage", "net", "pattern"];
const recentByDomain = new Map();
const profileCache = new Map();
const tabState = new Map();
const domainQueues = new Map();

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});

const domainFromUrl = (url) => {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
};

const defaultProfile = (domain) => ({
  domain,
  ewmaVector: { scan: 0, storage: 0, net: 0, pattern: 0 },
  sampleCount: 0,
  trustState: "normal",
  lastUpdated: Date.now()
});

const getProfile = async (domain) => {
  if (!profileCache.has(domain)) {
    profileCache.set(domain, await HorTelemetryDB.get(domain) || defaultProfile(domain));
  }
  return profileCache.get(domain);
};

const sanitizeEvent = (input) => {
  if (!input || !["scan", "storage", "net"].includes(input.category) ||
      typeof input.method !== "string") return null;
  return {
    category: input.category,
    method: input.method.slice(0, 80),
    host: typeof input.host === "string" ? input.host.slice(0, 253) : "",
    port: Number.isInteger(input.port) && input.port >= 0 && input.port <= 65535 ?
      input.port : 0,
    classification: typeof input.classification === "string" ?
      input.classification.slice(0, 32) : "",
    userActive: input.userActive === true,
    timestamp: Date.now()
  };
};

const scorePatterns = (events, now) => {
  const window = events.filter((event) => now - event.timestamp <= WINDOW_MS);
  const scanBurst = window.filter((event) => event.category === "scan").length >= 2;
  const hardware = scanBurst && window.some((event) =>
    /RTCPeerConnection|media\./.test(event.method));
  const silentClipboard = window.some((event) =>
    event.method === "clipboard.readText" && !event.userActive);
  const storageReads = window.filter((event) =>
    event.category === "storage" &&
    /getItem|cookie\.read|clipboard\.readText/.test(event.method));
  const thirdPartyEvents = window.filter((event) =>
    event.category === "net" &&
    ["fetch", "xhr", "websocket"].includes(event.method) &&
    event.classification === "third-party").sort((a, b) => a.timestamp - b.timestamp);
  const firstThirdParty = thirdPartyEvents[0]?.timestamp ?? Infinity;
  const priorStorageReads = storageReads.filter((event) => event.timestamp <= firstThirdParty);
  const followingThirdParty = thirdPartyEvents.filter((event) =>
    event.timestamp >= firstThirdParty);
  const exfiltration = priorStorageReads.length >= 3 && followingThirdParty.length >= 2;
  return {
    score: Math.min(1, (hardware ? 0.45 : 0) +
      (silentClipboard ? 0.75 : 0) + (exfiltration ? 0.7 : 0)),
    signals: { hardware, silentClipboard, exfiltration }
  };
};

const stateFor = (domain, tabId) => {
  const profile = profileCache.get(domain) || defaultProfile(domain);
  const events = (recentByDomain.get(domain) || [])
    .filter((event) => Date.now() - event.timestamp <= EVENT_TTL_MS);
  const tab = tabState.get(tabId) || {};
  return {
    type: "STATE_UPDATE",
    tabId,
    domain,
    enabled: tab.enabled === true,
    profile,
    events,
    score: tab.score || 0,
    status: tab.status || "NOMINAL",
    signals: tab.signals || {}
  };
};

const emitState = (domain, tabId) => {
  chrome.runtime.sendMessage(stateFor(domain, tabId)).catch(() => {});
};

const updateForBatch = async (domain, tabId, events) => {
  const now = Date.now();
  const history = (recentByDomain.get(domain) || [])
    .filter((item) => now - item.timestamp <= EVENT_TTL_MS);
  history.push(...events);
  recentByDomain.set(domain, history);

  const profile = await getProfile(domain);
  const recent = history.filter((event) => now - event.timestamp <= WINDOW_MS);
  const vector = Object.fromEntries(CHANNELS.map((channel) => [
    channel,
    channel === "pattern" ? 0 :
      Math.min(1, recent.filter((event) => event.category === channel).length / 5)
  ]));
  const pattern = scorePatterns(history, now);
  vector.pattern = pattern.score;

  const baseline = profile.ewmaVector;
  const distance = profile.sampleCount < 5 ? 0 : Math.max(...CHANNELS.map((channel) =>
    Math.min(1, Math.abs(vector[channel] - baseline[channel]) /
      Math.max(0.18, baseline[channel] + 0.12))));
  const trustMultiplier = profile.trustState === "trusted" ? 0.65 :
    (profile.trustState === "strict" ? 1.3 : 1);
  const score = Math.min(1, Math.max(distance, pattern.score) * trustMultiplier);
  const status = score >= 0.78 ? "ANOMALY" : score >= 0.42 ? "DRIFT" : "NOMINAL";

  for (const channel of CHANNELS) {
    baseline[channel] = (1 - ALPHA) * baseline[channel] + ALPHA * vector[channel];
  }
  profile.sampleCount += events.length;
  profile.lastUpdated = now;
  await HorTelemetryDB.put(profile);
  profileCache.set(domain, profile);
  tabState.set(tabId, { ...(tabState.get(tabId) || {}), score, status, signals: pattern.signals });
  emitState(domain, tabId);
};

const queueBatch = (domain, tabId, events) => {
  const prior = domainQueues.get(domain) || Promise.resolve();
  const next = prior.then(() => updateForBatch(domain, tabId, events)).catch((error) =>
    console.error("Hōr could not update a domain profile.", error));
  domainQueues.set(domain, next);
};

const activeTab = async () => {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
};

const injectAndStart = async (tabId) => {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["src/content.js"],
    world: "ISOLATED"
  });
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["src/inject.js"],
    world: "MAIN"
  });
  await chrome.tabs.sendMessage(tabId, { type: "SET_MONITORING", enabled: true });
};

const sendTabControl = async (tabId, enabled) => {
  try {
    await chrome.tabs.sendMessage(tabId, { type: "SET_MONITORING", enabled });
  } catch (error) {
    if (!enabled) throw error;
    await injectAndStart(tabId);
  }
};

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type === "TELEMETRY_BATCH") {
    if (!sender.tab?.url || !Number.isInteger(sender.tab.id)) return;
    const domain = domainFromUrl(sender.tab.url);
    if (!domain) return;
    const events = Array.isArray(message.events) ?
      message.events.slice(0, 200).map(sanitizeEvent).filter(Boolean) : [];
    if (events.length) queueBatch(domain, sender.tab.id, events);
    return;
  }

  if (!["GET_STATE", "SET_MONITORING", "FEEDBACK", "RESET_DB"].includes(message?.type)) return;
  (async () => {
    const tab = await activeTab();
    if (!tab?.id) throw new Error("No active browser tab is available.");
    const domain = domainFromUrl(tab.url || "");

    if (message.type === "GET_STATE") {
      if (!domain) throw new Error("The active tab does not have a monitorable website.");
      const profile = await getProfile(domain);
      respond({ ok: true, ...stateFor(domain, tab.id), profile });
      return;
    }

    if (message.type === "SET_MONITORING") {
      if (!domain) throw new Error("The active tab does not have a monitorable website.");
      const enabled = message.enabled === true;
      await sendTabControl(tab.id, enabled);
      tabState.set(tab.id, { ...(tabState.get(tab.id) || {}), enabled });
      emitState(domain, tab.id);
      respond({ ok: true });
      return;
    }

    if (message.type === "FEEDBACK") {
      if (!domain || !["allow", "block"].includes(message.action)) {
        throw new Error("Invalid feedback action or active tab.");
      }
      const profile = await getProfile(domain);
      profile.trustState = message.action === "allow" ? "trusted" : "strict";
      profile.lastUpdated = Date.now();
      await HorTelemetryDB.put(profile);
      profileCache.set(domain, profile);
      emitState(domain, tab.id);
      respond({ ok: true });
      return;
    }

    await Promise.all(domainQueues.values());
    await HorTelemetryDB.clear();
    profileCache.clear();
    recentByDomain.clear();
    domainQueues.clear();
    const monitoring = [...tabState].map(([id, state]) => [id, state.enabled === true]);
    tabState.clear();
    for (const [id, enabled] of monitoring) tabState.set(id, { enabled });
    chrome.runtime.sendMessage({ type: "DB_RESET" }).catch(() => {});
    respond({ ok: true });
  })().catch((error) => respond({ ok: false, error: error.message }));
  return true;
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete") return;
  const domain = domainFromUrl(tab.url || "");
  if (!domain) return;

  getProfile(domain).then(() => {
    if (tabState.get(tabId)?.enabled === true) {
      return injectAndStart(tabId);
    }
    if (tab.active) emitState(domain, tabId);
  }).catch((error) => console.error("Hōr could not initialize the active tab.", error));
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId);
  const domain = domainFromUrl(tab.url || "");
  if (domain) {
    await getProfile(domain);
    emitState(domain, tabId);
  }
});

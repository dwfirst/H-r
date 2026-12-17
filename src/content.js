"use strict";

(() => {
  if (window.__horLoaded) return;
  window.__horLoaded = true;

  let enabled = false;
  const channel = "HOR_TELEMETRY";

  window.addEventListener("message", (event) => {
    if (!enabled || event.source !== window || event.data?.channel !== channel ||
        !Array.isArray(event.data.events)) return;
    chrome.runtime.sendMessage({
      type: "TELEMETRY_BATCH",
      events: event.data.events
    }).catch((error) => console.warn("Hōr could not forward telemetry.", error));
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "SET_MONITORING") {
      enabled = message.enabled === true;
      window.postMessage({ channel, command: enabled ? "START" : "STOP" }, "*");
    }
  });
})();

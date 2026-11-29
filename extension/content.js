// Inject page-context hook, relay events to background
(function () {
  const s = document.createElement("script");
  s.src = chrome.runtime.getURL("inject.js");
  s.async = false;
  (document.head || document.documentElement).appendChild(s);
  s.onload = () => s.remove();

  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.__hor !== 1) return;
    try { chrome.runtime.sendMessage({ type: "hor_event", payload: e.data }); } catch (_) {}
  });
})();
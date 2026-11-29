// WebSocket bridge to local Hor server
const WS_URL = "ws://127.0.0.1:8765";
let ws = null, queue = [], reconnectDelay = 500;

function connect() {
  try { ws = new WebSocket(WS_URL); } catch (_) { return scheduleReconnect(); }
  ws.onopen = () => {
    reconnectDelay = 500;
    while (queue.length) ws.send(queue.shift());
  };
  ws.onclose = () => { ws = null; scheduleReconnect(); };
  ws.onerror = () => { try { ws.close(); } catch (_) {} };
}
function scheduleReconnect() {
  setTimeout(connect, reconnectDelay);
  reconnectDelay = Math.min(reconnectDelay * 2, 8000);
}
function send(obj) {
  const msg = JSON.stringify(obj);
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(msg);
  else { queue.push(msg); if (queue.length > 200) queue.shift(); }
}
connect();

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (!msg || msg.type !== "hor_event") return;
  const p = msg.payload || {};
  send({
    type: p.kind || "event",
    domain: p.domain || (sender.tab && sender.tab.url ? new URL(sender.tab.url).hostname : "—"),
    url: p.url || (sender.tab && sender.tab.url) || "",
    ts: Date.now(),
    detail: p.detail || null
  });
});
// Page-context behavioral hooks -> postMessage {__hor:1, kind, detail}
(function () {
  "use strict";
  const send = (kind, detail) => {
    try {
      window.postMessage({
        __hor: 1, kind, detail: detail || null,
        domain: location.hostname, url: location.href
      }, "*");
    } catch (_) {}
  };
  const safe = (fn) => { try { return fn(); } catch (_) {} };

  // --- localhost / private-port classifier ---
  const isLocalHost = (h) => {
    if (!h) return false;
    if (h === "localhost" || h.endsWith(".localhost")) return true;
    if (h === "[::1]" || h === "::1") return true;
    const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (!m) return false;
    const o = [+m[1], +m[2], +m[3], +m[4]];
    if (o[0] === 127) return true;
    if (o[0] === 10) return true;
    if (o[0] === 192 && o[1] === 168) return true;
    if (o[0] === 172 && o[1] >= 16 && o[1] <= 31) return true;
    if (o[0] === 169 && o[1] === 254) return true;
    return false;
  };
  const parseUrl = (u) => {
    try { return new URL(u, location.href); } catch (_) { return null; }
  };
  const classify = (u) => {
    const url = parseUrl(u);
    if (!url) return null;
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const port = url.port ? +url.port : (url.protocol === "https:" || url.protocol === "wss:" ? 443 : 80);
    const std = (port === 80 || port === 443);
    return { host, port, isLocal: isLocalHost(host), nonStdPort: !std };
  };
  const sendNet = (base, u) => {
    const c = classify(u);
    if (!c) { send(base, { url: String(u) }); return; }
    if (c.isLocal) send("localhost", { url: String(u), host: c.host, port: c.port });
    else if (c.nonStdPort) send("port", { url: String(u), host: c.host, port: c.port });
    else send(base, { url: String(u) });
  };


  // --- fetch ---
  const _fetch = window.fetch;
  if (_fetch) window.fetch = function (...a) {
    safe(() => { const u = String(a[0] && a[0].url || a[0]); sendNet("fetch", u); send("fetch-meta", { method: (a[1] && a[1].method) || "GET" }); });
    return _fetch.apply(this, a);
  };

  // --- XHR ---
  const _open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u, ...r) {
    safe(() => { sendNet("xhr", u); });
    return _open.call(this, m, u, ...r);
  };

  // --- WebSocket ---
  const _WS = window.WebSocket;
  if (_WS) {
    const WS = function (url, protocols) {
      safe(() => { sendNet("ws", url); });
      return protocols ? new _WS(url, protocols) : new _WS(url);
    };
    WS.prototype = _WS.prototype;
    ["CONNECTING","OPEN","CLOSING","CLOSED"].forEach(k => WS[k] = _WS[k]);
    window.WebSocket = WS;
  }

  // --- storage ---
  ["localStorage","sessionStorage"].forEach(name => {
    const store = window[name];
    if (!store) return;
    ["getItem","setItem","removeItem","clear"].forEach(m => {
      const orig = store[m] && store[m].bind(store);
      if (!orig) return;
      store[m] = function (...a) {
        safe(() => send("storage", { store: name, op: m, key: a[0] }));
        return orig(...a);
      };
    });
  });

  // --- cookie ---
  const cookieDesc = Object.getOwnPropertyDescriptor(Document.prototype, "cookie");
  if (cookieDesc) {
    Object.defineProperty(document, "cookie", {
      get() { safe(() => send("cookie", { op: "read" })); return cookieDesc.get.call(document); },
      set(v) { safe(() => send("cookie", { op: "write", size: String(v).length })); return cookieDesc.set.call(document, v); },
      configurable: true
    });
  }

  // --- clipboard ---
  if (navigator.clipboard) {
    ["readText","writeText"].forEach(m => {
      const orig = navigator.clipboard[m] && navigator.clipboard[m].bind(navigator.clipboard);
      if (!orig) return;
      navigator.clipboard[m] = function (...a) {
        safe(() => send("clipboard", { op: m }));
        return orig(...a);
      };
    });
  }

  // --- WebRTC ---
  const _RTC = window.RTCPeerConnection;
  if (_RTC) {
    const RTC = function (...a) {
      safe(() => send("webrtc", { op: "create" }));
      const pc = new _RTC(...a);
      safe(() => {
        const _create = pc.createDataChannel && pc.createDataChannel.bind(pc);
        if (_create) pc.createDataChannel = function (...b) {
          send("webrtc", { op: "dataChannel" }); return _create(...b);
        };
      });
      return pc;
    };
    RTC.prototype = _RTC.prototype;
    window.RTCPeerConnection = RTC;
  }


  // --- Web Workers: report creation only (no script injection) ---
  const _Worker = window.Worker;
  if (_Worker) {
    const W = function (url, opts) {
      safe(() => sendNet("worker", url));
      return opts ? new _Worker(url, opts) : new _Worker(url);
    };
    W.prototype = _Worker.prototype;
    window.Worker = W;
  }

  // --- WebGL fingerprint ---
  safe(() => {
    const proto = (window.WebGLRenderingContext && WebGLRenderingContext.prototype) ||
                  (window.WebGL2RenderingContext && WebGL2RenderingContext.prototype);
    if (!proto) return;
    ["getParameter","getExtension","getSupportedExtensions"].forEach(m => {
      const orig = proto[m];
      if (!orig) return;
      proto[m] = function (...a) { send("webgl", { op: m }); return orig.apply(this, a); };
    });
  });

  // --- media devices ---
  safe(() => {
    const md = navigator.mediaDevices;
    if (!md) return;
    ["enumerateDevices","getUserMedia"].forEach(m => {
      const orig = md[m] && md[m].bind(md);
      if (!orig) return;
      md[m] = function (...a) { send("media", { op: m }); return orig(...a); };
    });
  });

  // --- canvas fingerprint ---
  safe(() => {
    const _toDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function (...a) {
      send("fingerprint", { op: "canvas" }); return _toDataURL.apply(this, a);
    };
  });
})();
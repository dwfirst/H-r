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

  // --- fetch ---
  const _fetch = window.fetch;
  if (_fetch) window.fetch = function (...a) {
    safe(() => send("fetch", { url: String(a[0] && a[0].url || a[0]), method: (a[1] && a[1].method) || "GET" }));
    return _fetch.apply(this, a);
  };

  // --- XHR ---
  const _open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u, ...r) {
    safe(() => send("xhr", { url: String(u), method: m }));
    return _open.call(this, m, u, ...r);
  };

  // --- WebSocket ---
  const _WS = window.WebSocket;
  if (_WS) {
    const WS = function (url, protocols) {
      safe(() => send("ws", { url: String(url) }));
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
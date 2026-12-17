"use strict";

(() => {
  if (window.__horLoaded) return;
  window.__horLoaded = true;

  const CHANNEL = "HOR_TELEMETRY";
  const MAX_BUFFER = 200;
  const buffer = [];
  let enabled = false;

  const safeEmit = (event) => {
    if (!enabled) return;
    if (buffer.length === MAX_BUFFER) buffer.shift();
    buffer.push({
      category: event.category,
      method: event.method,
      host: event.host || "",
      port: Number.isInteger(event.port) ? event.port : 0,
      classification: event.classification || "",
      userActive: Boolean(navigator.userActivation?.isActive),
      timestamp: Date.now()
    });
  };

  const classifyUrl = (input) => {
    try {
      const url = new URL(input, location.href);
      const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
      const port = Number(url.port) ||
        (url.protocol === "https:" || url.protocol === "wss:" ? 443 : 80);
      const local = host === "localhost" || host.endsWith(".localhost") ||
        host === "::1" || host.startsWith("127.") || host.startsWith("10.") ||
        host.startsWith("192.168.") || /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
        host.startsWith("169.254.") || host.startsWith("fe80:") ||
        host.startsWith("fc") || host.startsWith("fd");
      return {
        host,
        port,
        classification: local ? "localhost/private" :
          (port !== 80 && port !== 443 ? "non-standard-port" :
            (host === location.hostname.toLowerCase() ? "standard-external" : "third-party"))
      };
    } catch {
      return { host: "", port: 0, classification: "unparseable" };
    }
  };

  const emitNetwork = (method, input) => {
    const target = classifyUrl(typeof input === "string" ? input :
      input instanceof URL ? input.href : input?.url || "");
    safeEmit({ category: "net", method, ...target });
  };

  const wrapMethod = (object, key, handler) => {
    if (!object) return;
    const original = object[key];
    if (typeof original !== "function") return;
    try {
      object[key] = new Proxy(original, {
        apply(target, thisArg, args) {
          handler(thisArg, args);
          return Reflect.apply(target, thisArg, args);
        }
      });
    } catch {
      // Some browser-provided methods are not replaceable in every context.
    }
  };

  const wrapConstructor = (object, key, handler) => {
    if (!object || typeof object[key] !== "function") return;
    const original = object[key];
    try {
      object[key] = new Proxy(original, {
        construct(target, args, newTarget) {
          handler(args);
          return Reflect.construct(target, args, newTarget);
        }
      });
    } catch {
      // Some browser-provided constructors are not replaceable in every context.
    }
  };

  const cookieDescriptor = Object.getOwnPropertyDescriptor(Document.prototype, "cookie");
  if (cookieDescriptor?.get && cookieDescriptor?.set && cookieDescriptor.configurable) {
    Object.defineProperty(Document.prototype, "cookie", {
      configurable: true,
      enumerable: cookieDescriptor.enumerable,
      get() {
        safeEmit({ category: "storage", method: "cookie.read" });
        return Reflect.apply(cookieDescriptor.get, this, []);
      },
      set(value) {
        safeEmit({ category: "storage", method: "cookie.write" });
        return Reflect.apply(cookieDescriptor.set, this, [value]);
      }
    });
  }

  for (const method of ["getItem", "setItem", "removeItem", "clear"]) {
    wrapMethod(Storage.prototype, method, (store) => {
      let isSessionStorage = false;
      try {
        isSessionStorage = store === window.sessionStorage;
      } catch {
        // Keep the original storage operation working on opaque origins.
      }
      const name = isSessionStorage ? "sessionStorage" : "localStorage";
      safeEmit({ category: "storage", method: `${name}.${method}` });
    });
  }

  wrapMethod(window, "fetch", (_target, args) => emitNetwork("fetch", args[0]));
  if (window.XMLHttpRequest) {
    wrapMethod(XMLHttpRequest.prototype, "open", (_target, args) => emitNetwork("xhr", args[1]));
  }
  wrapConstructor(window, "WebSocket", (args) => emitNetwork("websocket", args[0]));
  wrapConstructor(window, "Worker", (args) => emitNetwork("worker", args[0]));

  if (window.HTMLCanvasElement) {
    wrapMethod(HTMLCanvasElement.prototype, "toDataURL", () =>
      safeEmit({ category: "scan", method: "canvas.toDataURL" }));
    wrapMethod(HTMLCanvasElement.prototype, "toBlob", () =>
      safeEmit({ category: "scan", method: "canvas.toBlob" }));
  }
  if (window.CanvasRenderingContext2D) {
    wrapMethod(CanvasRenderingContext2D.prototype, "getImageData", () =>
      safeEmit({ category: "scan", method: "canvas.getImageData" }));
  }
  for (const contextName of ["WebGLRenderingContext", "WebGL2RenderingContext"]) {
    const context = window[contextName];
    if (context) {
      wrapMethod(context.prototype, "getParameter", () =>
        safeEmit({ category: "scan", method: `${contextName}.getParameter` }));
    }
  }
  if (navigator.mediaDevices) {
    for (const method of ["enumerateDevices", "getUserMedia"]) {
      wrapMethod(navigator.mediaDevices, method, () =>
        safeEmit({ category: "scan", method: `media.${method}` }));
    }
  }
  wrapConstructor(window, "RTCPeerConnection", () =>
    safeEmit({ category: "scan", method: "RTCPeerConnection" }));
  if (navigator.clipboard) {
    for (const method of ["readText", "writeText"]) {
      wrapMethod(navigator.clipboard, method, () =>
        safeEmit({ category: "storage", method: `clipboard.${method}` }));
    }
  }

  const flush = () => {
    if (enabled && buffer.length) {
      window.postMessage({ channel: CHANNEL, events: buffer.splice(0) }, "*");
    }
  };
  window.addEventListener("message", (event) => {
    if (event.source !== window || event.data?.channel !== CHANNEL) return;
    if (event.data.command === "START") enabled = true;
    if (event.data.command === "STOP") {
      enabled = false;
      buffer.length = 0;
    }
  });
  window.setInterval(flush, 300);
})();

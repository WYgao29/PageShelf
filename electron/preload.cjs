function isAppOrigin(origin) {
  return origin === "pageshelf://app" || origin === "http://127.0.0.1:5173";
}

// The preview shell shares local reading history, but it has no desktop API.
if (process.isMainFrame && isAppOrigin(location.origin) &&
    (location.pathname === "/" || location.pathname === "/index.html")) {
  installDesktopBridge();
} else if (process.sandboxed && process.contextIsolated && window.parent === window.top &&
    location.protocol === "pageshelf:" && location.host === "source" &&
    /^\/[^/]+\/original$/.test(location.pathname)) {
  installScrollTracker();
}

function installDesktopBridge() {
  const { contextBridge, ipcRenderer } = require("electron");

  const INVOKE = "pageshelf:invoke";
  const EVENT = "pageshelf:event";
  const EVENTS = new Set(["scan-progress", "library-changed", "worker-status", "command", "external-link"]);

  function invoke(method, params) {
    return ipcRenderer.invoke(INVOKE, { method, params });
  }

  contextBridge.exposeInMainWorld("pageshelf", {
    invoke,
    on(eventName, callback) {
      if (!EVENTS.has(eventName) || typeof callback !== "function")
        throw new Error("事件无效");
      const listener = (_event, message) => {
        if (message && message.event === eventName) callback(message.payload);
      };
      ipcRenderer.on(EVENT, listener);
      return () => ipcRenderer.removeListener(EVENT, listener);
    },
    pickFolder() {
      return invoke("system.chooseFolder", {});
    },
    revealInFinder(target) {
      return invoke("system.reveal", target);
    },
    openTrash() {
      return invoke("system.openTrash", {});
    },
    openOriginal(itemId, fileId) {
      return invoke("window.openOriginal", { itemId, fileId });
    },
    openExternal(url, confirmed) {
      return invoke("system.openExternal", { url, confirmed });
    },
  });

  const BACKGROUND_CHANNEL = "pageshelf:window-background";
  const CHROME_CHANNEL = "pageshelf:chrome";
  let watchingTheme = false;

  function applyTitlebar(mode) {
    if ((mode !== "inset" && mode !== "hidden") || !document.documentElement) return;
    document.documentElement.dataset.titlebar = mode;
  }

  function publishAppearance() {
    if (!document.documentElement) return;
    const appearance = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    ipcRenderer.send(BACKGROUND_CHANNEL, appearance);
  }

  function installChrome() {
    const root = document.documentElement;
    if (!root) return;
    root.dataset.platform = process.platform;
    if (!root.dataset.titlebar) applyTitlebar(process.platform === "darwin" ? "inset" : "hidden");
    publishAppearance();
    if (watchingTheme) return;
    watchingTheme = true;
    new MutationObserver(publishAppearance).observe(root, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", installChrome, { once: true });
  } else {
    installChrome();
  }

  ipcRenderer.on(CHROME_CHANNEL, (_event, payload) => {
    applyTitlebar(payload && payload.titlebar);
  });
}

// This runs in Electron's isolated preload world. No desktop API is installed
// in a source frame. A port belongs to one document and carries only geometry.
function installScrollTracker() {
  window.addEventListener("message", function connect(event) {
    if (event.source !== window.parent || !isAppOrigin(event.origin) ||
        event.data?.type !== "pageshelf:original-progress" || event.data.src !== location.href ||
        event.ports.length !== 1 || document.contentType !== "text/html") return;
    window.removeEventListener("message", connect);
    const port = event.ports[0];
    let panel = null;
    let indices = null;
    let lastTop = 0;
    let lastInner = 0;
    let position = event.data;

    // Some archives scroll a panel instead of the document. Keep child
    // indices only, never text, element IDs, attributes or HTML.
    function pathFor(node) {
      const path = [];
      while (node !== document.documentElement) {
        if (!node?.parentElement || path.length === 64) return null;
        path.push(Array.prototype.indexOf.call(node.parentElement.children, node));
        node = node.parentElement;
      }
      return path.reverse();
    }

    function report() {
      const top = Math.max(0, window.scrollY);
      const length = (document.scrollingElement || document.documentElement).scrollHeight - window.innerHeight;
      const progress = { top, length: Math.max(0, length) };
      if (panel?.isConnected && indices?.length && panel.scrollTop > 0) {
        progress.inner = { path: indices, top: panel.scrollTop, length: panel.scrollHeight - panel.clientHeight };
      }
      port.postMessage(progress);
    }

    function onScroll(event) {
      if (event.target instanceof Element && event.target !== panel) {
        // Resetting a previous panel during restore can emit a late scroll.
        if (!event.target.scrollTop) return;
        panel = event.target;
        indices = pathFor(panel);
      } else if (lastTop === window.scrollY && lastInner === (panel?.scrollTop || 0)) {
        return;
      }
      lastTop = window.scrollY;
      lastInner = panel?.scrollTop || 0;
      report();
    }

    function restore() {
      if (!window.innerHeight) {
        window.addEventListener("resize", restore, { once: true });
        return;
      }
      const { top, inner } = position;
      window.scrollTo({ top, behavior: "instant" });
      indices = inner?.path || null;
      const next = indices?.reduce((node, index) => node?.children[index], document.documentElement);
      if (panel && !next) panel.scrollTo({ top: 0, behavior: "instant" });
      panel = next || null;
      if (panel) panel.scrollTo({ top: inner.top, behavior: "instant" });
      // Remember the actual, possibly clamped offset so a different viewport
      // cannot echo its programmatic scroll back to the other windows.
      lastTop = window.scrollY;
      lastInner = panel?.scrollTop || 0;
      window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    }

    port.onmessage = ({ data }) => {
      position = data;
      restore();
    };
    requestAnimationFrame(restore);
    window.addEventListener("pagehide", () => port.close(), { once: true });
  });
}

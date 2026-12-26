import type { Route } from "./router";

const KEY = "ui.readingProgress.v1";
type Target = { item: string; view: Route["view"]; fileId: string; version: string };
type InnerPosition = { path: number[]; top: number };
export type Position = Target & { top: number; percent: number; inner?: InnerPosition; changedAt?: number };

const same = (a: Target, b: Target) =>
  a.item === b.item && a.view === b.view && a.fileId === b.fileId;
const offset = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;
function validInner(value: InnerPosition) {
  return value && offset(value.top) && Array.isArray(value.path) && value.path.length > 0 &&
    value.path.length <= 64 && value.path.every(n => Number.isSafeInteger(n) && n >= 0);
}

export function positions(): Position[] {
  try {
    const values = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(values)) return [];
    return values.filter(p => p && typeof p.item === "string" &&
      ["reader", "markdown", "original"].includes(p.view) &&
      typeof p.fileId === "string" && typeof p.version === "string" &&
      offset(p.top) && offset(p.percent) && p.percent <= 100 &&
      (p.changedAt === undefined || offset(p.changedAt)) &&
      (p.inner === undefined || validInner(p.inner))).slice(0, 60);
  } catch { return []; }
}

function write(values: Position[]) {
  try { localStorage.setItem(KEY, JSON.stringify(values.slice(0, 60))); }
  catch { /* Reading works when preferences are unavailable. */ }
}

export function forgetArticle(item: string) {
  write(positions().filter(record => record.item !== item));
}

function startProgress(target: Target, follow?: (value: Position) => void, fallback?: Target) {
  const values = positions();
  const saved = values.find(p => same(p, target) && p.version === target.version) ??
    (fallback && values.find(p => same(p, fallback) && p.version === target.version));
  const record: Position = { ...target, top: saved?.top ?? 0, percent: saved?.percent ?? 0,
    inner: saved?.inner, changedAt: saved?.changedAt };
  // A frame might still be loading. Never replace a saved position with
  // the scroll offset of its (usually empty) outer container.
  write([record, ...values.filter(p => !same(p, target))]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  function receive(event: StorageEvent) {
    if (event.key !== KEY || !follow) return;
    // Read the current value, not a queued event from an older scroll.
    const entry = positions().find(p => same(p, target));
    if (!entry || entry.version !== target.version) {
      clearTimeout(timer);
      timer = undefined;
      return;
    }
    if ((entry.changedAt ?? 0) <= (record.changedAt ?? 0)) return;
    clearTimeout(timer);
    timer = undefined;
    record.top = entry.top;
    record.percent = entry.percent;
    record.inner = entry.inner;
    record.changedAt = entry.changedAt;
    follow(record);
  }
  if (follow) window.addEventListener("storage", receive);
  function persist() {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    const latest = positions();
    // A successful trash operation or an updated file invalidates this session.
    const current = latest.find(p => same(p, target));
    if (current?.version === target.version && (current.changedAt ?? 0) <= (record.changedAt ?? 0)) {
      write([record, ...latest.filter(p => !same(p, target))]);
    }
  }
  function update(top: number, length: number, inner?: InnerPosition) {
    top = Math.max(0, top);
    const percent = length > 0 ? Math.min(100, Math.round(100 * (inner?.top ?? top) / length)) : 0;
    if (!inner && !record.inner && top === record.top && percent === record.percent) return;
    record.top = top;
    record.inner = inner;
    record.percent = percent;
    if (follow) {
      // Compare scroll times, not flush times. A delayed close or a slower
      // window must never overwrite a newer movement in another window.
      record.changedAt = performance.timeOrigin + performance.now();
      timer ??= setTimeout(persist, 60);
    } else {
      clearTimeout(timer);
      timer = setTimeout(persist, 180);
    }
  }
  function stop() {
    window.removeEventListener("storage", receive);
    persist();
  }
  return { record, update, persist, stop };
}

export function trackPosition(node: HTMLElement, target: Target) {
  const progress = startProgress(target);
  node.scrollTop = progress.record.top;
  function capture() {
    progress.update(node.scrollTop, node.scrollHeight - node.clientHeight);
  }
  function onHide() { capture(); progress.persist(); }
  onHide();
  node.addEventListener("scroll", capture, { passive: true });
  window.addEventListener("pagehide", onHide);
  return () => {
    node.removeEventListener("scroll", capture);
    window.removeEventListener("pagehide", onHide);
    progress.stop();
  };
}

export function trackOriginalPosition(frame: HTMLIFrameElement, target: Target) {
  let port: MessagePort | undefined;
  // Short articles can fall back to the original under the reader tab.
  // Seed from their pre-0.2.2 record if they have no original progress yet.
  const progress = startProgress({ ...target, view: "original" },
    ({ top, inner }) => port?.postMessage({ top, inner }), target.view === "reader" ? target : undefined);
  function connect() {
    if (!frame.contentWindow) return;
    port?.close();
    const { port1, port2 } = new MessageChannel();
    port = port1;
    port1.onmessage = ({ data }) => {
      if (port !== port1 || !offset(data?.top) || !offset(data.length)) return;
      const { top, length, inner } = data;
      if (inner === undefined) progress.update(top, length);
      else if (validInner(inner) && offset(inner.length)) {
        progress.update(top, inner.length, { path: inner.path, top: inner.top });
      }
    };
    // The empty sandbox gives the document an opaque origin. Transfer a
    // private port to this frame only and stop accepting it on navigation.
    const { top, inner } = progress.record;
    frame.contentWindow.postMessage({ type: "pageshelf:original-progress", src: frame.src, top, inner }, "*", [port2]);
  }
  frame.addEventListener("load", connect);
  window.addEventListener("pagehide", progress.persist);
  return () => {
    frame.removeEventListener("load", connect);
    window.removeEventListener("pagehide", progress.persist);
    port?.close();
    port = undefined;
    progress.stop();
  };
}

import { describe, expect, it, vi } from "vitest";
import { forgetArticle, positions, trackOriginalPosition, trackPosition } from "./progress";

describe("local reading history", () => {
  const initial = { item: "entry", fileId: "file", view: "reader" as const, version: "first" };
  it("restores a position only for the matching file, view and version", () => {
    const node = document.createElement("div");
    const stop = trackPosition(node, initial);
    node.scrollTop = 500; node.dispatchEvent(new Event("scroll")); stop();
    for (const patch of [{ fileId: "other" }, { view: "markdown" as const }, { item: "another" }]) {
      const finish = trackPosition(node, { ...initial, ...patch });
      expect(node.scrollTop).toBe(0); finish();
    }
    trackPosition(node, initial)();
    expect(node.scrollTop).toBe(500);
    const end = trackPosition(node, { ...initial, version: "second" });
    expect(node.scrollTop).toBe(0);
    forgetArticle(initial.item); end();
    expect(positions().some(value => value.item === initial.item)).toBe(false);
  });

  it("handles corrupt storage, flushes on window exit and caps stored history", () => {
    localStorage.setItem("ui.readingProgress.v1", "{");
    expect(positions()).toEqual([]);
    const node = document.createElement("div");
    for (let i = 0; i < 64; ++i) trackPosition(node, { ...initial, item: String(i) })();
    const stop = trackPosition(node, initial);
    node.scrollTop = 340;
    window.dispatchEvent(new Event("pagehide"));
    expect(positions()).toHaveLength(60);
    expect(positions()[0].top).toBe(340);
    stop();
  });

  it("keeps saved progress during load, ignores old frame messages and flushes the active port", () => {
    const target = { ...initial, view: "original" as const };
    const frame = document.createElement("iframe");
    document.body.appendChild(frame);
    const ports: { onmessage?: (event: { data: unknown }) => void; close: () => void }[] = [];
    vi.stubGlobal("MessageChannel", class {
      port1 = { close: vi.fn() };
      port2 = {};
      constructor() { ports.push(this.port1); }
    });
    const send = vi.spyOn(frame.contentWindow!, "postMessage").mockImplementation(() => {});
    localStorage.setItem("ui.readingProgress.v1", JSON.stringify([{ ...target, top: 700, percent: 35 }]));
    const stop = trackOriginalPosition(frame, target);
    try {
      expect(positions()[0].top).toBe(700);
      frame.dispatchEvent(new Event("load"));
      expect(send.mock.calls[0][0]).toMatchObject({ top: 700 });
      ports[0].onmessage!({ data: { top: 800, length: 2000 } });
      frame.dispatchEvent(new Event("load"));
      expect(ports[0].close).toHaveBeenCalledOnce();
      expect(send.mock.calls[1][0]).toMatchObject({ top: 800 });
      ports[1].onmessage!({ data: { top: 210, length: 500, inner: { path: [1, 4], top: 320, length: 800 } } });
      ports[0].onmessage!({ data: { top: 0, length: 0 } });
      for (const data of [
        { top: NaN, length: 30 }, { top: 5, length: -4 },
        { top: 0, length: 20, inner: { path: [-1], top: 4, length: 10 } },
        { top: 0, length: 20, inner: { path: Array(65).fill(1), top: 4, length: 10 } },
      ]) ports[1].onmessage!({ data });
      window.dispatchEvent(new Event("pagehide"));
      expect(positions()[0]).toEqual({ ...target, top: 210, percent: 40, changedAt: expect.any(Number), inner: { path: [1, 4], top: 320 } });
      forgetArticle(target.item);
      ports[1].onmessage!({ data: { top: 50, length: 100 } });
    } finally {
      stop();
      vi.unstubAllGlobals();
      frame.remove();
    }
    expect(ports[1].close).toHaveBeenCalledOnce();
    expect(positions()).toEqual([]);
  });

  it("never rewrites a new revision from an older session", () => {
    const target = { ...initial, view: "original" as const };
    const node = document.createElement("div");
    const stale = trackPosition(node, target);
    node.scrollTop = 200;
    node.dispatchEvent(new Event("scroll"));
    const updated = trackOriginalPosition(document.createElement("iframe"), { ...target, version: "new" });
    stale();
    expect(positions()[0]).toMatchObject({ top: 0, version: "new" });
    updated();
  });

  it("follows only a newer matching scroll, cancels a pending save and disconnects on close", () => {
    const key = "ui.readingProgress.v1";
    const frame = document.createElement("iframe");
    document.body.appendChild(frame);
    const port = { onmessage: null as null | ((event: { data: unknown }) => void), postMessage: vi.fn(), close: vi.fn() };
    vi.stubGlobal("MessageChannel", class { port1 = port; port2 = {}; });
    const send = vi.spyOn(frame.contentWindow!, "postMessage").mockImplementation(() => {});
    const saved = { ...initial, top: 190, percent: 15 };
    localStorage.setItem(key, JSON.stringify([saved]));
    const stop = trackOriginalPosition(frame, initial);
    const target = { ...saved, view: "original", changedAt: performance.timeOrigin + performance.now() + 1000 };
    const publish = (patch: object) => {
      localStorage.setItem(key, JSON.stringify([{ ...target, ...patch }]));
      window.dispatchEvent(new StorageEvent("storage", { key }));
    };
    try {
      frame.dispatchEvent(new Event("load"));
      expect(send.mock.calls[0][0]).toMatchObject({ top: 190 });
      port.onmessage!({ data: { top: 270, length: 1000 } });
      const inner = { path: [1, 2], top: 315 };
      publish({ top: 300, inner });
      window.dispatchEvent(new Event("pagehide"));
      expect(positions()[0]).toMatchObject({ top: 300, inner });
      expect(port.postMessage).toHaveBeenCalledWith({ top: 300, inner });
      publish({ changedAt: target.changedAt - 1 });
      publish({ fileId: "other", changedAt: target.changedAt + 1 });
      publish({ version: "second", changedAt: target.changedAt + 2 });
      publish({ changedAt: "not a timestamp" });
      expect(port.postMessage).toHaveBeenCalledOnce();
    } finally {
      stop();
      vi.unstubAllGlobals();
      frame.remove();
    }
    publish({ top: 0, changedAt: target.changedAt + 3 });
    expect(port.postMessage).toHaveBeenCalledOnce();
    localStorage.removeItem(key);
  });
});

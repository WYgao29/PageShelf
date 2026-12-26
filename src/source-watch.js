import { constants, watch } from "node:fs";
import { access, stat } from "node:fs/promises";
import path from "node:path";
import { contains, EXTENSIONS, rootAvailable } from "./roots.js";

// One recursive subscription per enabled root. Notifications are hints only.
// Reuse the incremental scanner for validation, ownership and rename handling.
export function watchSources({
  registry, dataDir, onChange, onStatus, subscribe = watch,
  quietMs = 350, probeMs = 12000, maxWaitMs = 2000,
}) {
  const entries = new Map();
  let closed = false;
  const live = entry => !closed && entries.get(entry.id) === entry;
  function closeEntry(entry) {
    entries.delete(entry.id);
    clearTimeout(entry.timer);
    entry.watcher?.close();
  }
  function schedule(entry) {
    if (!live(entry)) return;
    entry.started ??= Date.now();
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => {
      entry.started = null;
      if (live(entry)) onChange(entry.id);
    }, Math.min(quietMs, Math.max(0, entry.started + maxWaitMs - Date.now())));
    entry.timer.unref?.();
  }
  function start(entry) {
    if (!entry.available || !live(entry)) return;
    const failed = () => {
      if (!live(entry)) return;
      entry.watcher?.close();
      entry.watcher = null;
      if (!entry.failed) {
        entry.failed = true;
        onStatus();
      }
    };
    try {
      const watcher = subscribe(entry.folder, { recursive: true, persistent: false }, (event, filename) => {
        if (!live(entry)) return;
        const root = registry.get(entry.id);
        if (!root || !rootAvailable(root)) return;
        if (filename) {
          const file = path.resolve(entry.folder, String(filename));
          if ((contains(entry.folder, dataDir) && contains(dataDir, file)) || root.excludes.some(dir => contains(dir, file, root.caseSensitive))) return;
          if (event === "change" && file !== entry.folder && !EXTENSIONS.has(path.extname(file).toLowerCase())) return;
        }
        schedule(entry);
      });
      entry.watcher = watcher;
      watcher.on("error", failed);
      if (entry.failed) {
        entry.failed = false;
        schedule(entry);
      }
    } catch { failed(); }
  }
  function sync() {
    if (closed) return;
    const roots = registry.list().filter(root => root.enabled !== false);
    for (const entry of entries.values()) {
      const root = roots.find(value => value.id === entry.id);
      if (!root || entry.folder !== (root.realPath || root.path) || entry.ino !== root.ino || entry.dev !== root.dev ||
          entry.available !== rootAvailable(root)) closeEntry(entry);
    }
    for (const root of roots) {
      if (entries.has(root.id)) continue;
      const entry = { id: root.id, folder: root.realPath || root.path, ino: root.ino, dev: root.dev, available: rootAvailable(root) };
      entries.set(entry.id, entry);
      start(entry);
    }
  }
  // A directory can disappear with its watch or be replaced at the same path.
  // Probe just the root, not the library contents, while waiting for it to return.
  async function probe(entry) {
    if (entry.checking) return;
    entry.checking = true;
    try {
      const root = registry.get(entry.id);
      if (!root) return;
      const info = await stat(root.path).catch(() => null);
      const accessible = info?.isDirectory() && await access(root.path, constants.R_OK | constants.X_OK)
        .then(() => true, () => false);
      if (!live(entry)) return;
      if (entry.available !== Boolean(accessible) ||
          (accessible && (info.ino !== entry.ino || info.dev !== entry.dev))) {
        schedule(entry);
      } else if (entry.failed && entry.available) start(entry);
    } finally { entry.checking = false; }
  }
  const timer = setInterval(() => { for (const entry of entries.values()) void probe(entry); }, probeMs);
  timer.unref?.();
  return {
    sync,
    failed: id => Boolean(entries.get(id)?.failed),
    close() {
      closed = true;
      clearInterval(timer);
      for (const entry of entries.values()) closeEntry(entry);
    },
  };
}

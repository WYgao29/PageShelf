import assert from "node:assert/strict";
import test from "node:test";
import { EventEmitter } from "node:events";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import path from "node:path";
import { withTempFixture } from "./helpers/fixture.js";
import { createLibraryHost } from "../electron/backend/host.js";

async function waitFor(predicate) {
  for (let i = 0; i < 120; ++i) {
    if (await predicate()) return;
    await delay(50);
  }
  assert.fail("timed out waiting for " + predicate);
}

test("recursive watch follows create, edit, rename, removal and a returning root", async () => {
  await withTempFixture(async tmp => {
    const dir = path.join(tmp, "source"), nested = path.join(dir, "folder");
    const file = path.join(nested, "file.md");
    await mkdir(nested, { recursive: true });
    const host = await createLibraryHost({ dataDir: path.join(tmp, "data"), watchOptions: { quietMs: 40, probeMs: 150 } });
    const search = async q => (await host.call("items.search", { query: { q } })).items;
    try {
      await host.call("roots.add", { path: dir });
      await host.library.scheduler.waitForIdle();
      await writeFile(file, "# 创建样本\n\n只有第一版");
      await waitFor(async () => (await search("第一版")).length === 1);
      await writeFile(file, "# 修改样本\n\n最新内容");
      await waitFor(async () => (await search("最新内容")).length === 1);
      assert.equal((await search("第一版")).length, 0);
      await rename(file, path.join(nested, "new.md"));
      await waitFor(async () => (await search("最新内容"))[0]?.relativePath === "folder/new");
      await rename(path.join(nested, "new.md"), path.join(tmp, "saved.md"));
      await waitFor(async () => (await search("最新内容")).length === 0);
      await rename(dir, dir + "-offline");
      await waitFor(async () => (await host.call("roots.list", {})).roots[0].state.status === "missing");
      await mkdir(dir);
      await writeFile(path.join(dir, "restored.md"), "# 恢复目录");
      await waitFor(async () => (await search("恢复目录")).length === 1);
    } finally { await host.close(); }
  });
});

test("watch failure leaves manual scan available, excludes owned subtrees and closes on disable or relocation", async () => {
  await withTempFixture(async tmp => {
    const original = path.join(tmp, "folder"), child = path.join(original, "nested"), relocated = path.join(tmp, "new");
    await mkdir(child, { recursive: true }); await mkdir(relocated);
    let fail = true;
    const watchers = [];
    function subscribe(folder, options, notify) {
      if (fail) throw Error("watch unavailable");
      const watcher = Object.assign(new EventEmitter(), {
        folder, notify, closed: false, close() { this.closed = true; },
      });
      watchers.push(watcher); return watcher;
    }
    const host = await createLibraryHost({ dataDir: path.join(tmp, "data"), watchOptions: { quietMs: 25, probeMs: 150, subscribe } });
    try {
      const { root: parent } = await host.call("roots.add", { path: original });
      await host.library.scheduler.waitForIdle();
      assert.match((await host.call("roots.list", {})).roots[0].state.message, /自动更新/);
      await writeFile(path.join(original, "manual.md"), "# 手动扫描");
      await host.call("roots.rescan", { id: parent.id });
      await host.library.scheduler.waitForIdle();
      assert.equal((await host.call("items.search", { query: {} })).total, 1);
      fail = false;
      await waitFor(() => watchers.length === 1);
      await delay(75);
      const { root } = await host.call("roots.add", { path: child });
      await host.library.scheduler.waitForIdle();
      const queued = [], enqueue = host.library.scheduler.enqueue;
      host.library.scheduler.enqueue = (id, options) => { queued.push(id); return enqueue(id, options); };
      for (let i = 0; i < 8; ++i) {
        watchers[0].notify("change", "nested/article.md");
        watchers[1].notify("change", "article.md");
      }
      await delay(80); await host.library.scheduler.waitForIdle();
      assert.deepEqual(queued, [root.id]);
      await host.call("roots.update", { id: root.id, enabled: false });
      assert.equal(watchers[1].closed, true);
      await host.call("roots.update", { id: parent.id, path: relocated });
      assert.equal(watchers[0].closed, true);
      assert.ok(watchers.at(-1).folder.endsWith("/new"));
      await host.call("roots.remove", { id: parent.id });
      assert.ok(watchers.every(entry => entry.closed));
    } finally { await host.close(); }
  });
});

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createLibraryHost } from "../electron/backend/host.js";

// Optional argument points to a local export of the revision being compared.
const baseline = process.argv[2];
const temporary = await mkdtemp(path.join(os.tmpdir(), "pageshelf-bench-"));
const hosts = [];
const roots = [];
const iterations = 5;
const comparable = value => JSON.parse(JSON.stringify(value, (key, field) =>
  ["score", "tookMs", "lastScan"].includes(key) ? undefined : field));
const median = values => Number(values.sort((a, b) => a - b)[Math.floor(values.length / 2)].toFixed(2));
try {
  for (let r = 0; r < 6; ++r) {
    const dir = path.join(temporary, "source-" + r);
    await mkdir(dir);
    roots.push({ id: "root-" + r, label: "资料" + r, path: dir, order: r, enabled: true, options: { series: "auto" }, addedAt: "2026-01-01T00:00:00Z" });
    for (let offset = 0; offset < 500; offset += 50) {
      await Promise.all(Array.from({ length: 50 }, (_, i) => {
        const n = 500 * r + offset + i;
        const name = "课程" + Math.floor(n / 10) + "_" + (n % 10 + 1) + "_课题" + n + ".md";
        return writeFile(path.join(dir, name), "# 课题" + n + "\n\n" + "研究问题和证据收集，设计方法。".repeat(100) + n);
      }));
    }
  }
  async function start(factory, name) {
    const dataDir = path.join(temporary, name);
    await mkdir(dataDir);
    await writeFile(path.join(dataDir, "config.json"), JSON.stringify({ version: 2, roots, ui: {} }));
    const host = await factory({ dataDir });
    hosts.push({ host, name });
    await host.library.scheduler.waitForIdle();
    const snapshot = host.library.getSnapshot();
    assert.equal(snapshot.items.length, 3000);
    assert.equal(snapshot.series.length, 300);
    return snapshot.series[0].itemIds[4];
  }
  if (baseline) await start((await import(pathToFileURL(path.resolve(baseline, "electron/backend/host.js")))).createLibraryHost, "before");
  const id = await start(createLibraryHost, "current");
  const cases = [
    ["roots.list", "roots.list", {}],
    ["items.get", "items.get", { id }],
    ["items.source", "items.source", { id, format: "markdown" }],
    ...[["common", "证据", 0], ["page2", "证据", 100], ["title", "课题2", 0], ["browse", "", 0], ["absent", "不存在的词", 0]]
      .map(([name, q, offset]) => [name, "items.search", { query: { q, offset, limit: 100 } }]),
  ];
  const results = {};
  for (const [label, method, params] of cases) {
    const samples = Object.fromEntries(hosts.map(({ name }) => [name, []]));
    let reference;
    for (let i = 0; i <= iterations; i++) {
      for (const { host, name } of (i % 2 ? [...hosts].reverse() : hosts)) {
        const start = performance.now();
        const value = await host.call(method, params);
        if (i) samples[name].push(performance.now() - start);
        else {
          const fields = comparable(value);
          if (reference) assert.deepEqual(fields, reference, "response mismatch for " + label);
          reference = fields;
        }
      }
    }
    results[label] = Object.fromEntries(Object.entries(samples).map(([name, values]) => [name, median(values)]));
  }
  console.log(JSON.stringify({ node: process.version, cpu: os.cpus()[0]?.model, iterations, medianMs: results }, null, 2));
} finally {
  await Promise.all(hosts.map(({ host }) => host.close()));
  await rm(temporary, { recursive: true, force: true });
}

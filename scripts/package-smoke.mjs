import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { mkdtemp, writeFile, rm, access, readFile, realpath } from "node:fs/promises";
import { promisify } from "node:util";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verifyBundle } from "./package-manifest.mjs";
import { shellAuditErrors } from "../shared/shell-audit.js";

const exec = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const release = process.env.PAGESHELF_RELEASE_DIR || path.join(root, "release");
const appPath = path.resolve(process.env.PAGESHELF_APP_PATH || path.join(release, "PageShelf-darwin-arm64/PageShelf.app"));
const manifest = await verifyBundle(appPath);
const bundleVersion = (await exec("/usr/libexec/PlistBuddy", ["-c", "Print :CFBundleShortVersionString", path.join(appPath, "Contents/Info.plist")])).stdout.trim();
assert.equal(bundleVersion, manifest.version);
console.log("MANIFEST_OK", Object.keys(manifest.files).length, "entries", manifest.version, manifest.commit || "local", manifest.dirty ? "dirty" : "");
await access(path.join(appPath, "Contents/Resources/app/electron/preload.cjs"));
const plist = await exec("/usr/libexec/PlistBuddy", ["-c", "Print :CFBundleIdentifier", path.join(appPath, "Contents/Info.plist")]);
assert.equal(plist.stdout.trim(), "com.wayne.pageshelf");
const iconName = (await exec("/usr/libexec/PlistBuddy", ["-c", "Print :CFBundleIconFile", path.join(appPath, "Contents/Info.plist")])).stdout.trim();
const iconHash = bytes => createHash("sha256").update(bytes).digest("hex");
assert.equal(iconHash(await readFile(path.join(appPath, "Contents/Resources", iconName))), iconHash(await readFile(path.join(root, "build/icon.icns"))));
await access(path.join(appPath, "Contents/Resources/app/dist/licenses/Inter-LICENSE.txt"));
await access(path.join(appPath, "Contents/Resources/app/dist/licenses/SpaceGrotesk-OFL.txt"));

const data = await mkdtemp(path.join(os.tmpdir(), "pageshelf-package-"));
await writeFile(path.join(data, "config.json"), JSON.stringify({ version: 2, roots: [], ui: {} }));
const env = { ...process.env, HTML_LIBRARY_DATA_DIR: data, PAGESHELF_SMOKE: "1" };
delete env.ELECTRON_RUN_AS_NODE; delete env.PAGESHELF_DEV; delete env.PAGESHELF_SCAN_SMOKE;
const launchServices = process.argv.includes("--launch-services");
const stdoutFile = path.join(data, "launch.stdout.log");
const stderrFile = path.join(data, "launch.stderr.log");
const args = launchServices ? ["-n", "-W", "-a", appPath, "--env", "HTML_LIBRARY_DATA_DIR=" + data, "--env", "PAGESHELF_SMOKE=1", "--env", "PAGESHELF_DEV=0", "--env", "PAGESHELF_SCAN_SMOKE=0", "-o", stdoutFile, "--stderr", stderrFile] : [];
const child = spawn(launchServices ? "/usr/bin/open" : path.join(appPath, "Contents/MacOS/PageShelf"), args, { env, stdio: ["ignore", "pipe", "pipe"] });
let output = "";
let errors = "";
let launcherErrors = "";
let mainPid = null;
child.stdout.on("data", chunk => { output += chunk; });
child.stderr.on("data", chunk => { launcherErrors += chunk; errors += chunk; });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function alive(pid) { try { process.kill(pid, 0); return true; } catch { return false; } }
try {
  const start = Date.now();
  while (!output.includes("SMOKE_PIDS ") && !output.includes("SMOKE_FAIL ") && Date.now() - start < 45000 && child.exitCode === null) {
    await delay(100);
    if (launchServices) {
      output = await readFile(stdoutFile, "utf8").catch(() => "");
      errors = launcherErrors + await readFile(stderrFile, "utf8").catch(() => "");
    }
  }
  const pidLine = output.split("\n").find(line => line.startsWith("SMOKE_PIDS "));
  const [, main, worker] = (pidLine || "").split(/\s+/).map(Number);
  if (Number.isInteger(main) && main > 1) mainPid = main;
  assert.ok(!output.includes("SMOKE_FAIL "), output);
  assert.ok(mainPid && worker, "missing process identities: " + errors);
  const layoutLine = output.split("\n").find(line => line.startsWith("SMOKE_LAYOUT "));
  assert.ok(layoutLine, "packaged UI failed to load: " + output + errors);
  assert.deepEqual(shellAuditErrors(JSON.parse(layoutLine.slice("SMOKE_LAYOUT ".length))), []);
  const buildLine = output.split("\n").find(line => line.startsWith("SMOKE_BUILD "));
  assert.ok(buildLine, "missing running build identity");
  const running = JSON.parse(buildLine.slice("SMOKE_BUILD ".length));
  assert.equal(await realpath(running.executable), await realpath(path.join(appPath, "Contents/MacOS/PageShelf")));
  assert.equal(running.version, manifest.version);
  assert.equal(running.rendererVersion, manifest.version);
  assert.equal(running.commit, manifest.commit);
  console.log("RUNNING_BUILD_OK", JSON.stringify({ ...running, main, worker }));
  const processes = (await exec("ps", ["-axo", "pid=,ppid="])).stdout.trim().split("\n").map(line => line.trim().split(/\s+/).map(Number));
  const pids = new Set([main]);
  let added = true;
  while (added) { added = false; for (const [pid, parent] of processes) if (pids.has(parent) && !pids.has(pid)) { pids.add(pid); added = true; } }
  assert.ok(pids.has(worker), "worker is not a child of the packaged app");
  for (const pid of pids) {
    let listeners = "";
    try { listeners = (await exec("lsof", ["-nP", "-a", "-p", String(pid), "-iTCP", "-sTCP:LISTEN"])).stdout; }
    catch (error) { if (error.code !== 1) throw error; }
    assert.equal(listeners.trim(), "", `process ${pid} listens on TCP: ${listeners}`);
  }
  process.kill(main, "SIGTERM");
  const ending = Date.now();
  while ([...pids].some(alive) && Date.now() - ending < 6000) await delay(100);
  assert.deepEqual([...pids].filter(alive), [], "packaged app left child processes running");
  assert.ok(!errors.includes("WORKER_STOPPED"), errors);
  console.log((launchServices ? "LAUNCH_SERVICES_SMOKE_OK" : "PACKAGE_SMOKE_OK") + " 6 layouts; bundle com.wayne.pageshelf; " + pids.size + " processes without listeners; all exited; no screenshots");
} finally {
  if (mainPid && alive(mainPid)) process.kill(mainPid, "SIGKILL");
  if (child.exitCode === null) child.kill("SIGKILL");
  await rm(data, { recursive: true, force: true });
}

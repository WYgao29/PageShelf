import assert from "node:assert/strict";
import { mkdir, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { writeManifest, verifyBundle } from "../scripts/package-manifest.mjs";
import { withTempFixture } from "./helpers/fixture.js";

test("package verification compares the revision, resource bytes, file list and links", async () => {
  await withTempFixture(async app => {
    const root = path.join(app, "Contents/Resources/app");
    const dist = path.join(root, "dist");
    await mkdir(dist, { recursive: true });
    const build = { version: "1.0.1", commit: "local-revision", dirty: false };
    await writeFile(path.join(root, "package.json"), JSON.stringify({ version: build.version }));
    await writeFile(path.join(dist, "build-info.json"), JSON.stringify(build));
    const file = path.join(dist, "ui.js");
    await writeFile(file, "abc");
    await symlink("ui.js", path.join(dist, "shortcut"));
    await assert.rejects(writeManifest(app, { ...build, commit: "older" }, "45"));
    const manifest = await writeManifest(app, build, "45");
    assert.equal(manifest.files["Contents/Resources/app/dist/shortcut"].link, "ui.js");
    assert.deepEqual(await verifyBundle(app), manifest);
    await writeFile(file, "xyz");
    await assert.rejects(verifyBundle(app), /资源/);
    await writeFile(file, "abc");
    await writeFile(path.join(dist, "extra"), "unexpected");
    await assert.rejects(verifyBundle(app), /资源/);
  });
});

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readdir, readFile, readlink, writeFile } from "node:fs/promises";
import path from "node:path";

const manifestPath = "Contents/Resources/PageShelf-build.json";
const metadataPath = "Contents/Resources/app/dist/build-info.json";

export async function fileHash(file) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

async function inventory(app) {
  const files = {};
  // Include the runtime and the icon. Record symlink targets without following them.
  async function visit(relative) {
    const children = await readdir(path.join(app, relative), { withFileTypes: true });
    for (const entry of children.sort((a, b) => a.name.localeCompare(b.name, "en"))) {
      const name = path.join(relative, entry.name);
      const file = path.join(app, name);
      if (name === manifestPath) continue;
      if (entry.isDirectory()) await visit(name);
      else if (entry.isSymbolicLink()) files[name] = { link: await readlink(file) };
      else if (entry.isFile()) files[name] = { sha256: await fileHash(file) };
      else throw new Error("无法记录应用资源 " + name);
    }
  }
  await visit("");
  return files;
}

export async function writeManifest(app, expected, electronVersion) {
  const build = JSON.parse(await readFile(path.join(app, metadataPath), "utf8"));
  assert.deepEqual(build, expected, "源代码或版本已变化，请重新构建");
  const manifest = { ...build, electronVersion, files: await inventory(app) };
  await writeFile(path.join(app, manifestPath), JSON.stringify(manifest, null, 2) + "\n");
  return manifest;
}

export async function verifyBundle(app) {
  const manifest = JSON.parse(await readFile(path.join(app, manifestPath), "utf8"));
  const build = JSON.parse(await readFile(path.join(app, metadataPath), "utf8"));
  const pkg = JSON.parse(await readFile(path.join(app, "Contents/Resources/app/package.json"), "utf8"));
  assert.equal(pkg.version, build.version, "应用与界面版本不一致");
  const { files, electronVersion, ...identity } = manifest;
  assert.deepEqual(identity, build, "清单与实际构建不一致");
  assert.deepEqual(await inventory(app), files, "应用资源与构建清单不一致");
  return manifest;
}

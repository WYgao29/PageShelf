import { packager } from "@electron/packager";
import { readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { readBuildInfo } from "./build-info.ts";
import { fileHash, writeManifest } from "./package-manifest.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const electron = JSON.parse(await readFile(path.join(root, "node_modules/electron/package.json"), "utf8"));
const appPackage = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const out = path.resolve(process.env.PAGESHELF_RELEASE_DIR || path.join(root, "release"));
const paths = await packager({
  dir: root, out, name: "PageShelf",
  ...(process.env.ELECTRON_ZIP_DIR ? { electronZipDir: process.env.ELECTRON_ZIP_DIR } : {}),
  platform: "darwin", arch: "arm64", electronVersion: electron.version,
  appBundleId: "com.wayne.pageshelf", appVersion: appPackage.version,
  appCategoryType: "public.app-category.productivity",
  icon: path.join(root, "build/icon.icns"), overwrite: true,
  asar: false, prune: false,
  ignore: filename => {
    const relative = (filename.startsWith(root + path.sep) ? path.relative(root, filename) : filename.replace(/^[/\\]+/, "")).replaceAll(path.sep, "/");
    if (!relative) return false;
    return !(relative === "package.json" || relative === "electron" || relative === "electron/preload.cjs" || relative === "dist" || relative.startsWith("dist/") || relative === "dist-electron" || relative.startsWith("dist-electron/")) || relative.endsWith(".map");
  },
});
for (const output of paths) {
  const app = path.join(output, "PageShelf.app");
  const manifest = await writeManifest(app, readBuildInfo(root), electron.version);
  const base = "PageShelf-" + manifest.version + "-macOS-arm64";
  const archive = path.join(out, base + ".zip");
  execFileSync("/usr/bin/ditto", ["-c", "-k", "--keepParent", "--norsrc", app, archive]);
  const zip = { filename: path.basename(archive), sha256: await fileHash(archive) };
  await writeFile(path.join(out, base + ".manifest.json"), JSON.stringify({ ...manifest, zip }, null, 2) + "\n");
  console.log("PACKAGED", app, manifest.version, manifest.commit || "local", manifest.dirty ? "dirty" : "");
  console.log("ARCHIVE", archive, zip.sha256);
}

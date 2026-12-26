import { execFileSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";

export function readBuildInfo(root = process.cwd()) {
  const { version } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as { version: string };
  const git = (...args: string[]) => execFileSync("git", args, {
    cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
  }).trim();
  // A source export may be unpacked inside an unrelated Git repository.
  try {
    if (realpathSync(git("rev-parse", "--show-toplevel")) === realpathSync(root)) {
      const commit = git("rev-parse", "--verify", "HEAD");
      const changes = git("status", "--porcelain", "--", "src", "shared", "src-ui", "electron",
        "build/brand", "scripts", "package.json", "package-lock.json", "vite.config.ts", "tsconfig.*.json");
      return { version, commit, dirty: Boolean(changes) };
    }
  } catch { /* Git metadata is optional for local source exports. */ }
  return { version, commit: null, dirty: false };
}

function logicalPath(value) {
  const parts = [];
  for (const part of value.replace(/\\/g, "/").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!parts.length) return null;
      parts.pop();
    } else parts.push(part);
  }
  return parts.join("/").normalize("NFC").replace(/\.md$/i, "");
}

export function createWikilinkResolver(item, items = []) {
  const folder = item.relativePath.slice(0, item.relativePath.lastIndexOf("/") + 1);
  const byPath = new Map(), byName = new Map();
  function add(index, key, entry) {
    index.set(key, index.has(key) ? null : entry);
  }
  for (const candidate of items) {
    if (candidate.rootId !== item.rootId) continue;
    const key = candidate.relativePath.normalize("NFC");
    add(byPath, key, candidate);
    add(byName, key.split("/").at(-1), candidate);
  }
  return target => {
    const clean = target.trim().replace(/\.md$/i, "").normalize("NFC");
    const local = logicalPath(folder + clean);
    if (!clean || !local) return { status: "missing" };
    let entry = byPath.get(local);
    if (entry === undefined) entry = clean.includes("/") || clean.includes("\\")
      ? byPath.get(logicalPath(clean)) : byName.get(clean);
    return entry ? { status: "resolved", item: entry }
      : { status: entry === null ? "ambiguous" : "missing" };
  };
}

export function resolveWikilink(target, item, items = []) {
  return createWikilinkResolver(item, items)(target);
}

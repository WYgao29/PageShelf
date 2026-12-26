import { isItemId } from "./pageshelf-contract.js";

export function previewTarget(item, fileId, version) {
  const validId = value => typeof value === "string" && /^[a-f0-9]{12}$/.test(value);
  if (!isItemId(item) || !validId(fileId) || !validId(version)) return null;
  return {
    item, fileId, version,
    sourceUrl: "pageshelf://source/" + encodeURIComponent(item) + "/original?fileId=" + fileId,
  };
}

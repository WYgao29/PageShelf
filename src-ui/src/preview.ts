import { previewTarget } from "../../shared/preview.js";
import { trackOriginalPosition } from "./progress";

// Only identifiers from the main process belong in the fragment. Never
// accept a document URL, filesystem path or HTML from the caller.
const params = new URLSearchParams(location.hash.slice(1));
const target = previewTarget(params.get("item"), params.get("fileId"), params.get("version"));
if (!target) {
  document.body.textContent = "无法打开原网页，请从资料库重新打开。";
} else {
  const { item, fileId, version, sourceUrl } = target;
  const frame = document.createElement("iframe");
  frame.id = "original-frame";
  frame.title = "原网页";
  frame.sandbox.value = "";
  frame.referrerPolicy = "no-referrer";
  frame.src = sourceUrl;
  const stop = trackOriginalPosition(frame, { item, fileId, version, view: "original" });
  window.addEventListener("pagehide", stop, { once: true });
  document.body.append(frame);
}

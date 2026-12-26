import { useRef, useState } from "react";
import { Dialog } from "./components/dialog";
import { invoke, type ItemDetail } from "./items";
import { errorMessage } from "./library";
import { useLibrary } from "./library-context";
import { forgetArticle } from "./progress";
import { useRoute } from "./router";

export function TrashDialog({ detail, onClose }: { detail: ItemDetail; onClose: () => void }) {
  const library = useLibrary();
  const { navigate } = useRoute();
  const [files, setFiles] = useState(detail.files);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [partial, setPartial] = useState(false);
  async function trash() {
    if (pending.current || library.snapshot.readOnly) return;
    pending.current = true; setBusy(true); setError("");
    try {
      type Moved = { changed?: false; trashed: string[]; failed: { path: string; message: string }[] };
      const result = await invoke<Moved | { changed: true; files: ItemDetail["files"] }>("items.trash", {
        id: detail.item.id, confirm: true, versions: files.map(file => file.version),
      });
      if (result.changed) {
        const differences = [
          ...result.files.filter(f => !files.some(old => old.path === f.path)).map(f => "新增 " + f.filename),
          ...files.filter(f => !result.files.some(now => now.path === f.path)).map(f => "移除 " + f.filename),
          ...result.files.filter(f => files.some(old => old.path === f.path && old.version !== f.version)).map(f => "变更 " + f.filename),
        ];
        setStale(true);
        setError(["文件已变化，本次没有移动文件。请关闭弹窗后重新核对清单。", ...differences].join("\n"));
        return;
      }
      if (result.failed.length) {
        setPartial(true);
        setFiles(current => current.filter(file => result.failed.some(failure => failure.path === file.path)));
        setError("部分文件未能移入废纸篓，以下文件仍保留：\n" + result.failed.map(file => file.path + "：" + file.message).join("\n"));
        library.toast("部分文件未能移入废纸篓", true);
      } else {
        forgetArticle(detail.item.id);
        onClose(); navigate({ item: detail.next?.id || detail.prev?.id || "" });
        library.toast("已移入废纸篓，可在访达中放回原处", false, { label: "打开废纸篓", run: async () => { try { await library.openTrash(); } catch (reason) { library.toast(errorMessage(reason), true); } } });
      }
    } catch (reason) { setError(errorMessage(reason)); }
    finally { pending.current = false; setBusy(false); }
  }
  return <Dialog title="移入废纸篓？" onClose={() => { if (!pending.current) onClose(); }} autoFocusSelector="[data-trash-cancel]" footer={<>
    <button type="button" data-trash-cancel disabled={busy} onClick={onClose}>取消</button>
    <button type="button" className="button-danger" disabled={busy || stale || library.snapshot.readOnly} onClick={() => void trash()}>{busy ? "正在移动…" : partial ? "重试剩余文件" : "移入废纸篓"}</button>
  </>}><p>{stale ? "原确认清单" : "“" + detail.item.title + "”的以下文件将移入 macOS 废纸篓，可在访达中放回原处。"}</p><ul className="file-list">{files.map(file => <li key={file.path}>{file.path} · {file.size} 字节</li>)}</ul>{error ? <p role="alert" className="danger-text">{error}</p> : null}</Dialog>;
}

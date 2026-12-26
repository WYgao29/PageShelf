import { useEffect, useState } from "react";
import { Dialog } from "./components/dialog";
import { invoke, type ItemDetail } from "./items";
import { positions, type Position } from "./progress";
import { parseRoute, useRoute } from "./router";
import { useLibrary } from "./library-context";

type Entry = { position: Position; title: string; root: string; source: string; rootId: string; updated: boolean };

export function RecentDialog({ onClose }: { onClose: () => void }) {
  const { navigate } = useRoute();
  const { catalogEpoch, busy } = useLibrary();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      const seen = new Set<string>();
      const records = positions().filter(p => {
        if (seen.has(p.item)) return false;
        seen.add(p.item); return true;
      });
      const available: Entry[] = [];
      for (const position of records) {
        if (cancelled || available.length === 12) break;
        try {
          const { item, files } = await invoke<ItemDetail>("items.get", { id: position.item });
          const file = files.find(f => f.fileId === position.fileId);
          if (!file) continue;
          available.push({ position, title: item.title, root: item.rootLabel, source: file.filename,
            rootId: item.rootId, updated: file.version !== position.version });
        } catch { /* Disabled and unavailable sources are omitted. */ }
      }
      if (!cancelled) setEntries(available);
    }
    void load();
    return () => { cancelled = true; };
  }, [catalogEpoch]);
  return <Dialog title="最近阅读" onClose={onClose}>
    {!entries || (!entries.length && busy) ? <p role="status">正在读取历史记录…</p> :
      !entries.length ? <p>打开资料后，可以在这里继续阅读。</p> :
        <div className="recent-list">{entries.map(({ position, title, root, rootId, source, updated }) =>
          <button type="button" key={position.item} onClick={() => {
            navigate({ ...parseRoute(), browseSort: undefined, rootId, scope: "root", item: position.item,
              fileId: position.fileId, view: position.view });
            onClose();
          }}>
            <strong>{title}</strong>
            <span>{root} · {source}</span>
            <span>{updated ? "文件已更新" : position.view === "original"
              ? (position.percent ? `原文 · 已读 ${position.percent}%` : "原文")
              : position.percent ? "已读 " + position.percent + "%" : "从头阅读"}</span>
          </button>)}</div>}
  </Dialog>;
}

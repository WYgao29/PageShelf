import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnchoredPanel } from "./components/anchored-panel";
import { Icon } from "./components/icons";
import { Dialog } from "./components/dialog";
import { Menu } from "./components/menu";
import { invoke, type ItemDetail } from "./items";
import { errorMessage, formatDate } from "./library";
import { useLibrary } from "./library-context";
import { buildReader, type Reading, type WikiLink } from "./reader/pipeline.js";
import { createFind } from "./reader/find.js";
import { createToc } from "./reader/toc.js";
import { trackOriginalPosition, trackPosition } from "./progress";
import { TrashDialog } from "./trash-dialog";
import { useRoute } from "./router";

type Bytes = { body: string | Uint8Array; headers: Record<string, string> };
const decode = (body: Bytes["body"]) => typeof body === "string" ? body : new TextDecoder().decode(body);
const FONTS = [15, 17, 19, 21];
function readFont() { try { const size = Number(localStorage.getItem("ui.readerFont")); return FONTS.includes(size) ? size : 17; } catch { return 17; } }

export function Reader() {
  const { route, navigate, jumpRequest } = useRoute();
  const jumped = useRef<typeof jumpRequest>(null);
  const library = useLibrary();
  const [detail, setDetail] = useState<ItemDetail | null>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [skeleton, setSkeleton] = useState(false);
  const [retry, setRetry] = useState(0);
  const [font, setFont] = useState(readFont);
  const [hit, setHit] = useState(0);
  const [matches, setMatches] = useState<{ article: HTMLElement; query: string; find: Reading["find"] } | null>(null);
  const loadedVersion = useRef("");
  const resolvedLinks = useRef<WikiLink[]>([]);
  const [active, setActive] = useState("");
  const [trashDetail, setTrashDetail] = useState<ItemDetail | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [menu, setMenu] = useState<{ kind: "font" | "actions"; x: number; y: number; target: HTMLElement } | null>(null);
  const articleHost = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const originalFrame = useRef<HTMLIFrameElement>(null);
  const toc = useRef<ReturnType<typeof createToc> | null>(null);
  const readingKey = useRef("");
  const itemId = route.item;
  const view = route.view;
  const query = route.q;
  const find = matches && matches.article === reading?.article && matches.query === query ? matches.find : null;
  const positionKey = itemId + ":" + view + ":" + (route.fileId || "");
  function selectedFile(value: ItemDetail) {
    const md = view === "markdown" || (!value.item.formats.html && !value.item.formats.mhtml);
    const chosen = value.files.find(file => file.fileId === route.fileId && (file.format === "markdown") === md);
    const primary = md ? value.item.formats.markdown : value.item.formats.html || value.item.formats.mhtml;
    return chosen || value.files.find(file => file.fileId === primary?.fileId);
  }
  const currentFile = detail && selectedFile(detail);
  const webFileId = currentFile?.format !== "markdown" ? currentFile?.fileId : undefined;

  useLayoutEffect(() => {
    if (document.activeElement?.id === "reader-pane") scroll.current?.focus({ preventScroll: true });
  }, [itemId, loading]);

  useEffect(() => {
    document.documentElement.style.setProperty("--reader-font", `var(--fs-reading-${FONTS.indexOf(font) + 1})`);
    try { localStorage.setItem("ui.readerFont", String(font)); } catch { /* 字号仍在本次会话生效。 */ }
  }, [font]);
  useEffect(() => { setMenu(null); setInfoOpen(false); }, [itemId, view, query, route.fileId]);
  useEffect(() => {
    let cancelled = false;
    setError("");
    if (!itemId || readingKey.current !== positionKey) {
      loadedVersion.current = "";
      setDetail(null); setReading(null); setSource(null);
      setLoading(Boolean(itemId));
    }
    if (!itemId) return;
    void (async () => {
      try {
        const received = await invoke<ItemDetail>("items.get", { id: itemId });
        if (cancelled) return;
        if (!received?.item?.formats) throw new Error("条目不存在");
        setDetail(received);
        const pureMd = !received.item.formats.html && !received.item.formats.mhtml;
        if (view === "markdown" && (pureMd || !received.item.formats.markdown)) { navigate({ view: "reader" }, true); return; }
        const markdown = pureMd || (view === "markdown" && !!received.item.formats.markdown);
        const file = selectedFile(received);
        const fileId = file?.fileId;
        const links = markdown && view !== "original" && file?.hasLinks
          ? await invoke<WikiLink[]>("items.resolveLinks", { id: itemId, fileId }) : [];
        if (cancelled) return;
        const revision = JSON.stringify([positionKey, file?.version, received.item.title, retry, links]);
        if (revision === loadedVersion.current) return;
        setReading(null); setSource(null);
        if (view === "original" && !pureMd) {
          readingKey.current = positionKey; loadedVersion.current = revision;
          return;
        }
        setLoading(true);
        const response = await invoke<Bytes>(markdown ? "items.source" : "items.document", { id: itemId, ...(fileId ? { fileId } : {}), ...(markdown ? { format: "markdown" } : {}) });
        if (cancelled) return;
        const content = decode(response.body);
        if (view === "original" && pureMd) {
          readingKey.current = positionKey; loadedVersion.current = revision;
          setSource(content); return;
        }
        const built = await buildReader({ item: received.item, ...(markdown ? { markdown: content } : { html: content }), links });
        if (cancelled) return;
        readingKey.current = positionKey;
        loadedVersion.current = revision;
        resolvedLinks.current = links;
        setReading(built);
      } catch (reason) {
        if (!cancelled) {
          loadedVersion.current = "";
          setReading(null); setDetail(null);
          setError(errorMessage(reason, "正文加载失败"));
        }
      }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [itemId, view, positionKey, retry, library.catalogEpoch, navigate]);

  useLayoutEffect(() => {
    setHit(0);
    if (!reading?.article || !query) { setMatches(null); return; }
    const finder = createFind({ article: reading.article, query, onChange: setHit });
    setMatches({ article: reading.article, query, find: finder });
    return () => finder.destroy();
  }, [reading, query]);

  useEffect(() => {
    if (!loading) { setSkeleton(false); return; }
    const timer = setTimeout(() => setSkeleton(true), 200);
    return () => clearTimeout(timer);
  }, [loading]);
  useLayoutEffect(() => {
    // A new route can render before its article has finished loading.
    if (readingKey.current !== positionKey || !reading?.article || !articleHost.current || !scroll.current) return;
    const node = scroll.current;
    articleHost.current.replaceChildren(reading.article);
    toc.current = createToc({ article: reading.article, scrollContainer: node, onActive: setActive });
    return () => {
      toc.current?.destroy(); toc.current = null;
    };
  }, [reading, positionKey]);

  useLayoutEffect(() => {
    if (loading || error || !currentFile || !scroll.current || readingKey.current !== positionKey) return;
    if (view !== "original" && !reading) return;
    const target = { item: itemId, view, fileId: currentFile.fileId, version: currentFile.version };
    if (originalFrame.current) {
      scroll.current.scrollTop = 0;
      return trackOriginalPosition(originalFrame.current, target);
    }
    return trackPosition(scroll.current, target);
  }, [positionKey, itemId, view, currentFile?.version, currentFile?.fileId, reading, source, error, loading]);

  useLayoutEffect(() => {
    if (!jumpRequest || jumped.current === jumpRequest || jumpRequest.item !== itemId ||
        readingKey.current !== positionKey || !find || !reading?.article) return;
    jumped.current = jumpRequest;
    if (find.total) find.next(0);
  }, [jumpRequest, itemId, positionKey, find, reading]);

  const pureMd = detail && !detail.item.formats.html && !detail.item.formats.mhtml;
  const webFiles = detail?.files.filter(file => file.format !== "markdown") || [];
  const views: [typeof view, string][] = [["reader", "阅读视图"], ["original", pureMd ? "源文本" : "原网页"], ...(!pureMd && detail?.item.formats.markdown ? [["markdown", "Markdown"] as [typeof view, string]] : [])];
  useEffect(() => {
    const command = (event: Event) => {
      const name = (event as CustomEvent<string>).detail;
      if (name === "next-hit") find?.next(1);
      if (name === "previous-hit") find?.next(-1);
      if (name === "previous-article" && detail?.prev) navigate({ item: detail.prev.id });
      if (name === "next-article" && detail?.next) navigate({ item: detail.next.id });
      if (name === "cycle-view" && detail) navigate({ view: views[(views.findIndex(value => value[0] === view) + 1) % views.length][0] });
    };
    window.addEventListener("pageshelf-command", command);
    return () => window.removeEventListener("pageshelf-command", command);
  }, [find, detail, navigate, view, views]);

  function openMenu(event: React.MouseEvent<HTMLButtonElement>, kind: "font" | "actions") {
    const target = event.currentTarget; const rect = target.getBoundingClientRect();
    setMenu({ kind, target, x: rect.left, y: rect.bottom });
  }
  async function action(id: string) {
    if (!detail) return;
    try {
      const target = currentFile ? { fileId: currentFile.fileId } : {};
      if (id === "original") await window.pageshelf?.openOriginal(detail.item.id, webFileId);
      else if (id === "reveal") await window.pageshelf?.revealInFinder({ itemId: detail.item.id, ...target });
      else if (id === "copy") { await invoke("system.copyItemPath", { id: detail.item.id, ...target }); library.toast("路径已复制"); }
      else if (id.startsWith("read-")) navigate({ fileId: id.slice(5), view: "reader" });
      else if (id === "info") setInfoOpen(true);
      else if (id === "trash" && !library.snapshot.readOnly) setTrashDetail(detail);
      else if (id.startsWith("download-")) {
        const file = detail.files.find(value => value.fileId === id.slice(9));
        if (!file) throw new Error("原文件不存在");
        const result = await invoke<{ cancelled: boolean }>("system.saveItem", { id: detail.item.id, format: file.format, fileId: file.fileId });
        if (!result.cancelled) library.toast("原文件已保存");
      }
    } catch (reason) { library.toast(errorMessage(reason), true); }
  }
  async function onArticleClick(event: React.MouseEvent) {
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>("a");
    if (!link) return;
    event.preventDefault();
    const wiki = link.dataset.wikilink;
    if (wiki) {
      const target = resolvedLinks.current.find(link => link.id === wiki);
      if (target) navigate({ item: wiki, view: target.view || "reader", fileId: undefined });
      return;
    }
    const href = link.getAttribute("href") || "";
    if (href.startsWith("#")) { toc.current?.jump(href.slice(1)); return; }
    if (!/^https?:\/\//i.test(href)) return;
    const accepted = await library.confirm({ title: "打开外部链接？", message: "将在默认浏览器中打开：\n" + href, confirmLabel: "打开链接" });
    if (accepted) try { await window.pageshelf?.openExternal(href, true); } catch (reason) { library.toast(errorMessage(reason), true); }
  }

  if (!itemId) return <div className="empty-state"><span className="empty-symbol" aria-hidden="true"><Icon name="library" /></span><h2>选择一篇资料</h2><p>正文、目录和系列导航会在这里展开。</p><p>j / k 选择 · Enter 打开 · / 搜索</p><button type="button" onClick={() => document.querySelector<HTMLInputElement>("#search-input")?.focus()}>搜索资料</button></div>;
  if (error) return <div className="empty-state" role="alert"><h2>正文加载失败</h2><p>{error}</p><button onClick={() => setRetry(value => value + 1)}>重试</button></div>;
  return <>
    <div className="reader-toolbar" aria-label="阅读工具栏">
      <div role="tablist" aria-label="阅读视图" className="view-tabs">{views.map(([value, label], index) => <button type="button" key={value} role="tab" aria-selected={view === value} tabIndex={view === value ? 0 : -1} data-view={value} onClick={() => navigate({ view: value })} onKeyDown={event => { if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return; event.preventDefault(); const next = (index + (event.key === "ArrowRight" ? 1 : views.length - 1)) % views.length; navigate({ view: views[next][0] }); event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus(); }}>{label}</button>)}</div>
      <AnchoredPanel
        key={positionKey + "?" + query}
        className="toc-control"
        label="本页目录"
        disabled={!reading?.toc.length}
        trigger={<><Icon name="series" /><span>目录</span></>}
      >
        <nav className="toc-links" aria-label="本页目录">
          {reading?.toc.map(heading => <button
            type="button"
            key={heading.id}
            data-level={heading.level}
            aria-current={heading.id === active ? "location" : undefined}
            onClick={() => toc.current?.jump(heading.id)}
          >{heading.text}</button>)}
        </nav>
      </AnchoredPanel>
      <button type="button" className="icon-button" title="调整正文字号" aria-label="调整正文字号" aria-expanded={menu?.kind === "font"} onClick={event => openMenu(event, "font")}>Aa</button>
      <button type="button" className="icon-button" title="文章操作" aria-label="文章操作" aria-expanded={menu?.kind === "actions"} disabled={!detail} onClick={event => openMenu(event, "actions")}><Icon name="more" /></button>
    </div>
    {query && find ? <div className="reader-hits"><span>{find.total ? (hit || 0) + "/" + find.total + " 处正文命中" : "当前正文没有可定位的匹配"}</span><button type="button" aria-label="上一个正文命中" disabled={!find.total} onClick={() => find?.next(-1)}>↑</button><button type="button" aria-label="下一个正文命中" disabled={!find.total} onClick={() => find?.next(1)}>↓</button></div> : null}
    <div ref={scroll} className="reader-scroll" tabIndex={0} aria-label="正文滚动区" aria-busy={loading}>
      {loading ? skeleton ? <div className="skeleton-row" aria-label="正在加载正文"><span /><span /><span /></div> : <p className="loading-label" role="status">正在加载正文…</p> : source !== null ? <pre className="source-text">{source}</pre> : (view === "original" && !pureMd) || reading?.status === "fallback" ? <>
        {reading?.status === "fallback" ? <div className="fallback-banner" role="status">正文抽取失败：{reading.reason}。已显示原网页。<button type="button" onClick={() => setRetry(value => value + 1)}>重试阅读视图</button></div> : null}
        {detail?.item.id === itemId && readingKey.current === positionKey && <iframe
          key={positionKey + ":" + currentFile?.version}
          ref={originalFrame} id="original-frame" className="original-frame"
          title={(detail.item.title || "资料") + " 原网页"} sandbox="" referrerPolicy="no-referrer"
          src={`pageshelf://source/${encodeURIComponent(itemId)}/original${webFileId ? '?fileId=' + webFileId : ''}`}
        />}
      </> : detail && reading?.article ? <div className="article-column">
        <header className="article-header"><p className="article-meta"><button className="text-button" onClick={() => library.selectRoot(detail.item.rootId)}>{detail.item.rootLabel}</button>{detail.item.series ? <> › <button className="text-button" onClick={() => library.selectSeries(detail.item.rootId, detail.item.series!.key, detail.item.series!.name)}>{detail.item.series.name}</button></> : null}</p><h1>{detail.item.title}</h1><p className="article-meta">{[detail.item.author, formatDate(detail.item.updatedAt), `约 ${detail.item.readingMinutes} 分钟`, ...detail.item.tags].filter(Boolean).join(" · ")}</p></header>
        <div ref={articleHost} onClick={event => void onArticleClick(event)} />
        {detail.series ? <nav className="series-navigation" aria-label="系列篇目"><span>{detail.series.name} · 共 {detail.series.total} 篇</span><div><button type="button" data-prev-item={detail.prev?.id || ""} disabled={!detail.prev} onClick={() => detail.prev && navigate({ item: detail.prev.id })}>← {detail.prev?.title || "已经是第一篇"}</button><button type="button" data-next-item={detail.next?.id || ""} disabled={!detail.next} onClick={() => detail.next && navigate({ item: detail.next.id })}>{detail.next?.title || "已经是最后一篇"} →</button></div></nav> : null}
      </div> : null}
    </div>
    {trashDetail ? <TrashDialog detail={trashDetail} onClose={() => setTrashDetail(null)} /> : null}
    {infoOpen && detail ? <Dialog title="条目信息" onClose={() => setInfoOpen(false)}><p>{detail.item.title}</p><ul className="file-list">{detail.files.map(file => <li key={file.path}>{file.format} · {file.path} · {file.size} 字节</li>)}</ul></Dialog> : null}
    {menu ? <Menu {...menu} returnFocus={menu.target} onClose={() => setMenu(null)} items={menu.kind === "font" ? FONTS.map(size => ({ kind: "item" as const, id: String(size), label: `${size} px${font === size ? " ✓" : ""}` })) : [{ kind: "item", id: "original", label: "在新窗口打开原网页" }, { kind: "item", id: "reveal", label: "在访达中显示" }, { kind: "item", id: "copy", label: "复制本地路径" }, { kind: "item", id: "info", label: "条目信息" }, ...(webFiles.length > 1 ? webFiles.map(file => ({ kind: "item" as const, id: "read-" + file.fileId, label: "阅读 " + file.filename + (currentFile === file ? " ✓" : "") })) : []), ...(detail?.files || []).map(file => ({ kind: "item" as const, id: "download-" + file.fileId, label: "下载 " + (detail!.files.some(other => other !== file && other.format === file.format) ? file.filename : file.format.toUpperCase() + " 原文件") })), { kind: "separator" }, { kind: "item", id: "trash", label: "移入废纸篓…", danger: true, disabled: library.snapshot.readOnly }]} onSelect={id => menu.kind === "font" ? setFont(Number(id)) : void action(id)} /> : null}
  </>;
}

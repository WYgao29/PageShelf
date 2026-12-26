import { useCallback, useEffect, useRef, useState } from "react";
import emptyLogo from "../assets/brand/pageshelf-logo.svg";
import emptyLogoDark from "../assets/brand/pageshelf-logo-dark.svg";
import { AnchoredPanel } from "./components/anchored-panel";
import { Icon } from "./components/icons";
import { SelectField } from "./components/select-field";
import { Menu, closeOpenMenu } from "./components/menu";
import { errorMessage, formatDate, selectionLabel } from "./library";
import { useLibrary } from "./library-context";
import { invoke, mergePage, searchQuery, searchTextPatch, type Item, type SearchResult } from "./items";
import { useRoute, type Route } from "./router";

const FORMAT_LABELS: Record<string, string> = {
  html: "HTML（含 MHTML）",
  mhtml: "MHTML",
  markdown: "Markdown",
};
const KIND_LABELS: Record<string, string> = { series: "系列", single: "单篇" };

function matchLabel(item: Item) {
  const match = item.match;
  if (!match) return "";
  if (match.field !== "body") return ({ title: "标题匹配", series: "系列匹配", tags: "标签匹配", path: "路径匹配" } as Record<string, string>)[match.field];
  const format = match.format === "markdown" ? "Markdown" : match.format?.toUpperCase();
  return (format || "") + " 正文命中 " + item.hits + " 处";
}

export function Highlight({ text, ranges = [] }: { text: string; ranges?: [number, number][] }) {
  const parts: React.ReactNode[] = [];
  let end = 0;
  for (const [start, stop] of ranges) {
    if (start < end || stop <= start || stop > text.length) continue;
    parts.push(text.slice(end, start), <mark key={start}>{text.slice(start, stop)}</mark>);
    end = stop;
  }
  parts.push(text.slice(end));
  return <>{parts}</>;
}

export function ItemList() {
  const { route, navigate, openMatch } = useRoute();
  const library = useLibrary();
  const [draft, setDraft] = useState(route.q);
  const [resultQuery, setResultQuery] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [skeleton, setSkeleton] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<{ x: number; y: number; item: Item; target: HTMLElement } | null>(null);
  const serial = useRef(0);
  const loadedCount = useRef(100);
  const pending = useRef(false);
  const afterSearch = useRef<{ query: string; open: boolean } | null>(null);
  const query = JSON.stringify(searchQuery(route));
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => { setDraft(route.q); }, [route.q]);
  useEffect(() => {
    if (draft === route.q) return;
    const timer = setTimeout(() => navigate(searchTextPatch(route, draft), true), 150);
    return () => clearTimeout(timer);
  }, [draft, navigate, route]);
  useEffect(() => { closeOpenMenu(); }, [route]);

  const fetchPage = useCallback(async (reset: boolean, current: SearchResult | null = null) => {
    if (!reset && pending.current) return;
    const generation = reset ? ++serial.current : serial.current;
    pending.current = true;
    setLoading(true); setError("");
    try {
      const params = JSON.parse(query);
      // A background rescan should not discard pages the reader already opened.
      const target = reset ? loadedCount.current : 100;
      let refreshed: SearchResult | null = reset ? null : current;
      let remaining = target;
      do {
        const offset: number = refreshed?.items.length || 0;
        const limit = Math.min(remaining, 500);
        const page = await invoke<SearchResult>("items.search", {
          query: { ...params, limit, offset },
        });
        if (generation !== serial.current) return;
        if (!Array.isArray(page.items) || !Array.isArray(page.groups)) throw new Error("资料列表无效");
        refreshed = refreshed ? mergePage(refreshed, page) : page;
        remaining -= limit;
        if (page.items.length < limit || refreshed.items.length <= offset || refreshed.items.length >= refreshed.total) break;
      } while (remaining > 0);
      loadedCount.current = Math.max(100, Math.ceil(refreshed.items.length / 100) * 100);
      setResult(refreshed);
      setResultQuery(params.q);
    } catch (reason) { if (generation === serial.current) setError(errorMessage(reason, "无法读取资料")); }
    finally { if (generation === serial.current) { pending.current = false; setLoading(false); } }
  }, [query]);
  useEffect(() => { loadedCount.current = 100; setResult(null); setExpanded(new Set()); }, [query]);
  useEffect(() => {
    void fetchPage(true);
    return () => { serial.current++; pending.current = false; };
  }, [fetchPage, library.catalogEpoch]);
  useEffect(() => {
    if (!loading) { setSkeleton(false); return; }
    const timer = setTimeout(() => setSkeleton(true), 200);
    return () => clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    const request = afterSearch.current;
    if (!request || request.query !== query || loading || pending.current) return;
    if (!error && (!result || resultQuery !== route.q)) return;
    afterSearch.current = null;
    if (error || draft !== route.q || document.activeElement !== searchRef.current) return;
    const row = document.querySelector<HTMLElement>('.item-row[aria-selected="true"]') || document.querySelector<HTMLElement>(".item-row");
    if (!row) return;
    if (!request.open) { row.focus(); return; }
    row.click();
    (document.querySelector<HTMLElement>(".reader-scroll") || document.getElementById("reader-pane"))?.focus({ preventScroll: true });
  }, [loading, query, result, resultQuery, draft, route.q, error]);

  const root = library.snapshot.roots.find(value => value.id === route.rootId);
  const scopeLabel = route.q && route.scope === "all" ? "全部来源" : selectionLabel(library.selection, library.snapshot.roots, library.seriesName);
  const filters: { key: string; label: string; clear: Partial<Route> }[] = [];
  if (route.q && route.scope === "root") filters.push({ key: "scope", label: "当前目录", clear: { scope: "all" } });
  if (route.fmt) filters.push({ key: "fmt", label: FORMAT_LABELS[route.fmt], clear: { fmt: "" } });
  if (route.kind) filters.push({ key: "kind", label: KIND_LABELS[route.kind], clear: { kind: "" } });
  if (route.folder) filters.push({ key: "folder", label: route.folder, clear: { folder: "" } });
  const filtered = Boolean(route.q || filters.length);
  const emptyTitle = library.error ? "无法读取来源" : !library.loaded || loading ? "正在读取资料…" : !library.snapshot.roots.length ? "从一个文件夹开始" : library.busy ? "正在扫描资料…" : root && (!root.enabled || !["ok", "warning", "scanning"].includes(root.state.status)) ? root.enabled ? "目录不可用" : "目录已停用" : filtered ? "没有找到匹配内容" : "这个目录还没有资料";

  function clearSearch() {
    afterSearch.current = null;
    setDraft("");
    navigate(searchTextPatch(route, ""), true);
    searchRef.current?.focus();
  }

  function recoverEmptyList() {
    if (library.error) void library.reload();
    else if (filters.length) navigate(Object.assign({}, ...filters.map(filter => filter.clear)));
    else if (route.q) clearSearch();
    else if (root && !root.enabled) void library.updateRoot(root.id, { enabled: true });
    else if (!root) library.openManager({ focusAdd: true });
    else library.openManager(["ok", "warning", "scanning"].includes(root.state.status) ? {} : { relocateId: root.id });
  }

  function row(item: Item) {
    const title = item.highlights?.find(value => value.field === "title");
    const body = item.highlights?.find(value => value.field === "body");
    const excerpt = <span className="item-excerpt"><Highlight text={body?.text || item.excerpt || "暂无摘要"} ranges={body?.ranges} /></span>;
    return <button type="button" key={item.id} role="option" aria-selected={route.item === item.id} className="item-row" data-item-id={item.id} title={item.relativePath}
      onClick={event => {
        if (event.metaKey || event.ctrlKey) void window.pageshelf?.openOriginal(item.id, item.match?.fileId).catch(reason => library.toast(errorMessage(reason), true));
        else if (route.q && item.match) openMatch({
          item: item.id, fileId: item.match.fileId === (item.formats.html || item.formats.mhtml || item.formats.markdown)?.fileId ? undefined : item.match.fileId,
          view: item.match.format === "markdown" && (item.formats.html || item.formats.mhtml) ? "markdown" : "reader",
        });
        else navigate({ item: item.id });
      }}
      onContextMenu={event => { event.preventDefault(); setMenu({ x: event.clientX, y: event.clientY, item, target: event.currentTarget }); }}>
      <span className="item-title"><Highlight text={item.title} ranges={title?.ranges} /></span>
      {route.q ? excerpt : null}
      <span className="item-meta"><span className="item-source" title={item.rootLabel}>{item.rootLabel}</span><span className="item-format">{Object.keys(item.formats).filter(key => item.formats[key as keyof Item["formats"]]).map(key => key === "markdown" ? "MD" : key.toUpperCase()).join(" / ")}</span><span className="item-date">{formatDate(item.updatedAt)}</span>{route.q && item.match ? <span className="item-hits" title={item.match.filename}>{matchLabel(item)}</span> : null}</span>
      {!route.q ? excerpt : null}
    </button>;
  }
  const byId = new Map(result?.items.map(item => [item.id, item]));
  const rows = result?.groups.length ? result.groups.map(group => {
    const key = group.kind + ":" + group.rootId + ":" + group.seriesKey;
    const ids = expanded.has(key) ? group.itemIds : group.itemIds.slice(0, 6);
    return <div role="group" aria-label={group.label} key={key}>
      <div className="group-heading"><strong>{group.label}</strong><span>{group.itemIds.length} 篇</span></div>
      {ids.map(id => byId.get(id)).filter((item): item is Item => !!item).map(row)}
      {group.itemIds.length > 6 ? <button className="expand-group" type="button" onClick={() => setExpanded(current => { const next = new Set(current); next.has(key) ? next.delete(key) : next.add(key); return next; })}>{expanded.has(key) ? "收起系列" : `展开其余 ${group.itemIds.length - 6} 篇`}</button> : null}
    </div>;
  }) : result?.items.map(row);

  return <>
    <header className="pane-header list-toolbar">
      <div className="search-box"><Icon name="search" /><input
        ref={searchRef} id="search-input" type="search" aria-label="搜索资料"
        placeholder="搜索标题、正文、标签…" maxLength={500} value={draft}
        onChange={event => { afterSearch.current = null; setDraft(event.target.value); }}
        onBlur={() => { afterSearch.current = null; }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || event.defaultPrevented) return;
          if ((event.key === "Enter" || (event.key === "ArrowDown" && !event.altKey && !event.ctrlKey && !event.metaKey))
              && (draft !== route.q || loading || pending.current || resultQuery !== route.q)) {
            event.preventDefault();
            const patch = searchTextPatch(route, draft);
            afterSearch.current = { query: JSON.stringify(searchQuery({ ...route, ...patch })), open: event.key === "Enter" };
            if (draft !== route.q) navigate(patch, true);
            return;
          }
          if (event.key === "Escape" && !event.defaultPrevented && !event.nativeEvent.isComposing && (draft || route.q)) {
            event.preventDefault();
            clearSearch();
          }
        }}
      />
        {draft ? <button type="button" className="icon-button" aria-label="清空搜索" onClick={clearSearch}><Icon name="close" /></button> : <kbd>⌘K</kbd>}
      </div>
    </header>
    <div className="list-controls">
      <div className="result-line">
        <div className="result-summary">
          <p className="status-line" title={scopeLabel} data-nav-kind={library.selection.kind} data-nav-root={route.rootId} data-nav-series={route.seriesKey}>{scopeLabel}</p>
          <span className="result-count" role="status">{loading ? "正在搜索…" : (result?.total || 0) + " 篇"}</span>
        </div>
        <AnchoredPanel className="filter-control" label="筛选" trigger={<>筛选{filters.length ? <span className="filter-count">{filters.length}</span> : null}</>}>
          <div className="filter-fields" role="group" aria-label="筛选条件">
            <SelectField label="搜索范围" value={route.scope} onChange={value => navigate({ scope: value as "all" | "root" })}><option value="all">全部目录</option><option value="root" disabled={!route.rootId}>当前目录</option></SelectField>
            <SelectField label="格式" value={route.fmt} onChange={value => navigate({ fmt: value })}><option value="">全部格式</option>{Object.entries(FORMAT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField>
            <SelectField label="类型" value={route.kind} onChange={value => navigate({ kind: value })}><option value="">全部类型</option>{Object.entries(KIND_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField>
          </div>
        </AnchoredPanel>
        <SelectField compact label="排序" value={route.sort} onChange={value => navigate({ sort: value })}><option value="updated">最近更新</option><option value="title">标题</option><option value="series">系列顺序</option><option value="relevance">相关度</option></SelectField>
      </div>
      {filters.length ? <div className="active-filters" role="group" aria-label="已应用筛选">
        {filters.map(filter => <button type="button" key={filter.key} aria-label={"移除筛选 " + filter.label} title={filter.label} onClick={event => {
          event.currentTarget.closest(".list-controls")?.querySelector<HTMLButtonElement>(".filter-control > button")?.focus();
          navigate(filter.clear);
        }}><span>{filter.label}</span><Icon name="close" /></button>)}
      </div> : null}
    </div>
    <div id="list-rows" className="list-scroll" data-query={resultQuery} role="listbox" aria-label="文章结果" aria-busy={loading} onScroll={event => { const node = event.currentTarget; if (result && result.items.length < result.total && node.scrollHeight - node.scrollTop - node.clientHeight < 160) void fetchPage(false, result); }}>
      {error ? <div className="empty-state" role="alert"><h2>资料加载失败</h2><p>{error}</p><button onClick={() => void fetchPage(true)}>重试</button></div> : result?.items.length ? rows : skeleton ? <div aria-label="正在加载资料" className="list-skeleton">{[1, 2, 3, 4].map(index => <div className="skeleton-row" key={index}><span /><span /><span /></div>)}</div> : <div className="empty-state">{!library.snapshot.roots.length ? <><img className="empty-logo empty-logo-light" src={emptyLogo} alt="" /><img className="empty-logo empty-logo-dark" src={emptyLogoDark} alt="" /></> : <span className="empty-symbol" aria-hidden="true"><Icon name="search" /></span>}<h2>{emptyTitle}</h2><p>{library.error || (route.q ? `查询“${route.q}”。支持空格 AND、"短语"、-排除词。` : root?.state.message || "支持 HTML、MHTML 和 Markdown。")}</p>{!loading ? <button onClick={recoverEmptyList}>{library.error ? "重试" : filters.length ? "清除筛选" : route.q ? "清空搜索" : root && !root.enabled ? "启用目录" : root ? "管理目录" : "添加目录"}</button> : null}</div>}
      {result && result.items.length < result.total ? <button type="button" className="load-more" disabled={loading} onClick={() => void fetchPage(false, result)}>{loading ? "正在加载…" : "加载更多（100 篇）"}</button> : null}
    </div>
    {menu ? <Menu x={menu.x} y={menu.y} returnFocus={menu.target} onClose={() => setMenu(null)} items={[{ kind: "item", id: "original", label: "在新窗口打开原网页" }, { kind: "item", id: "reveal", label: "在访达中显示" }, { kind: "item", id: "copy", label: "复制路径" }]} onSelect={id => {
      const action = id === "original" ? window.pageshelf?.openOriginal(menu.item.id, menu.item.match?.fileId) : id === "reveal" ? window.pageshelf?.revealInFinder({ itemId: menu.item.id, fileId: menu.item.match?.fileId }) : invoke("system.copyItemPath", { id: menu.item.id, fileId: menu.item.match?.fileId });
      void action?.catch(reason => library.toast(errorMessage(reason), true));
    }} /> : null}
  </>;
}

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile, readFile, access, realpath, rename } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron, expect } from "@playwright/test";
import { html } from "../test/helpers/fixture.js";
import { mhtmlWithImage } from "../test/helpers/mhtml-image.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const temporary = await mkdtemp(path.join(os.tmpdir(), "pageshelf-e2e-"));
const data = path.join(temporary, "data");
const source = path.join(temporary, "source");
await mkdir(data); await mkdir(source);
await mkdir(path.join(source, "assets")); await mkdir(path.join(source, "notes"));
const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQEBAI3CrcUAAAAASUVORK5CYII=", "base64");
await writeFile(path.join(source, "assets/pixel.png"), pixel);
await writeFile(path.join(source, "assets/my image.png"), pixel);
await writeFile(path.join(temporary, "outside.png"), pixel);
await writeFile(path.join(source, "notes/child.md"), "# 嵌套笔记\n\n![相邻本地图](../assets/pixel.png)\n\n[[../alpha|配对笔记]] [[target|后续笔记]]");
await writeFile(path.join(data, "config.json"), JSON.stringify({ version: 2, roots: [], ui: {} }));
await writeFile(path.join(source, "alpha.html"), html("HTML 样例"));
await writeFile(path.join(source, "alpha.htm"), html("旧版文件", "旧版专用文字。".repeat(75)));
await writeFile(path.join(source, "alpha.md"), "# HTML 样例\n\n## Markdown 备用\n这是另一种 Markdown 正文。");
const legacyHtml = Buffer.from('<html><head><meta charset="windows-1252"><title>Café export sample</title></head><body><article><h1>Café export sample</h1><p>' + "Original archived text. ".repeat(40) + "</p></article></body></html>", "latin1");
await writeFile(path.join(source, "legacy.html"), legacyHtml);
await writeFile(path.join(source, "archive.mhtml"), mhtmlWithImage("MHTML 样例"));
await writeFile(path.join(source, "note.md"), "# Markdown 样例\n\n## 小节\n短笔记，证据与**方法**。\n\n![外部](https://example.test/blocked.png)\n![本地图](assets/pixel.png)\n![空格本地图](assets/my%20image.png)\n\n配置 API_KEY 后启动。\n\n```sh\nnpm run frobnicate\n```\n\n[前往目标](#target)\n\n<h2 id=\"target\">文内跳转目标</h2>\n");
await writeFile(path.join(source, "inline.md"), "# 图文混排样例\n\n开头文字 ![行内图](assets/pixel.png) 结尾文字\n\n![独立图](assets/pixel.png)");
await writeFile(path.join(source, "multi.html"), html("多格式元数据", "元数据。".repeat(2000) + "最后的定位段落"));
await writeFile(path.join(source, "multi.mhtml"), mhtmlWithImage("多格式元数据", "独有的归档正文。".repeat(60) + '<span style="display:block;height:3000px"></span>'));
await writeFile(path.join(source, "multi.md"), "# 多格式元数据\n\nMarkdown 备用正文。");
await writeFile(path.join(source, "short.html"), html("短文样例", '<span id="scroll-panel" style="display:block;overflow:auto;height:140px">短文<span style="display:block;height:1650px"></span></span>'));
await writeFile(path.join(source, "evil.html"), html("恶意样例", "正文证据。".repeat(80)) + '<h2>恶意样例原文</h2><script>globalThis.__xss = 1; fetch("https://example.test/evil")</script><img src="https://example.test/evil.png" onerror="globalThis.__xss=1"><a href="https://example.test/article">原文外链</a>');

const fixtureItemCount = 9;
const env = { ...process.env, HTML_LIBRARY_DATA_DIR: data, PAGESHELF_TEST: "1", PAGESHELF_TEST_TRASH: "1" };
delete env.ELECTRON_RUN_AS_NODE; delete env.PAGESHELF_DEV; delete env.PAGESHELF_SMOKE;
let application = await _electron.launch({ args: [root], cwd: root, env, timeout: 30000 });
let page = await application.firstWindow();
page.setDefaultTimeout(15000);
// Keep tests from overwriting the user's clipboard.
await application.evaluate(({ clipboard }) => {
  let text = "";
  clipboard.writeText = value => { text = value; };
  clipboard.readText = () => text;
});
let passed = 0;
async function check(name, test) {
  await test(); passed++; console.log("PASS " + name);
}
const originalBody = (win = page) => win.frameLocator("#original-frame").locator("body");
const originalTop = (win = page) => originalBody(win).evaluate(() => window.scrollY);
const scrollOriginal = async (top, win = page) => {
  await originalBody(win).evaluate((_body, y) => window.scrollTo({ top: y, behavior: "instant" }), top);
  await expect.poll(() => originalTop(win)).toBe(top);
};
const showOriginal = () => page.getByRole("tab", { name: "原网页", exact: true }).click();
const showReader = () => page.getByRole("tab", { name: "阅读视图", exact: true }).click();
async function openPreview(trigger = async () => {
  await page.getByLabel("文章操作", { exact: true }).click();
  await page.getByRole("menuitem", { name: "在新窗口打开原网页" }).click();
}) {
  const ready = application.waitForEvent("window");
  await trigger();
  const preview = await ready;
  preview.setDefaultTimeout(8000);
  const frame = preview.locator("#original-frame");
  await expect(frame).toHaveAttribute("sandbox", "");
  await expect(frame).toHaveAttribute("src", /^pageshelf:\/\/source\/[^/]+\/original\?fileId=[a-f0-9]{12}$/);
  assert.ok(preview.url().startsWith("pageshelf://app/preview.html#"));
  const access = () => ({ bridge: typeof window.pageshelf, node: typeof window.require, process: typeof window.process });
  const unavailable = { bridge: "undefined", node: "undefined", process: "undefined" };
  assert.deepEqual(await preview.evaluate(access), unavailable);
  await expect(originalBody(preview)).not.toBeEmpty();
  assert.deepEqual(await originalBody(preview).evaluate(access), unavailable);
  assert.equal(await originalBody(preview).evaluate(() => window.origin), "null");
  assert.equal(await frame.evaluate(node => node.contentDocument === null), true);
  return preview;
}
async function closePreview(preview) {
  // Playwright's page.close() destroys the target without a native
  // close or pagehide event. Exercise the path used by the window button.
  const win = await application.browserWindow(preview);
  await win.evaluate(window => window.close());
  await expect.poll(() => preview.isClosed()).toBe(true);
}
async function restart() {
  await application.close();
  application = await _electron.launch({ args: [root], cwd: root, env, timeout: 30000 });
  page = await application.firstWindow();
  page.setDefaultTimeout(15000);
}
async function open(title) {
  await page.getByRole("searchbox", { name: "搜索资料" }).fill(title);
  await expect(page.locator("#list-rows")).toHaveAttribute("data-query", title);
  await expect(page.locator("#list-rows")).toHaveAttribute("aria-busy", "false");
  await page.getByRole("option", { name: new RegExp("^" + title + " ") }).click();
}
try {
  await application.evaluate(({ session }) => {
    globalThis.__externalRequests = [];
    session.defaultSession.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (details, callback) => {
      globalThis.__externalRequests.push(details.url); callback({ cancel: true });
    });
  });
  await check("the narrow layout exposes source actions in its sidebar dialog", async () => {
    await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(960, 900));
    await expect(page.locator(".app-shell")).toHaveAttribute("data-sidebar", "collapsed");
    const toggle = page.getByRole("button", { name: "折叠或显示侧栏" });
    await toggle.click();
    const drawer = page.getByRole("dialog", { name: "来源目录" });
    await expect(drawer.getByRole("button", { name: "添加来源目录" })).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 900));
    await expect(page.locator(".app-shell")).toHaveAttribute("data-sidebar", "open");
  });
  await check("production custom-protocol shell and native-folder preflight", async () => {
    assert.ok(page.url().startsWith("pageshelf://app/"));
    await page.getByRole("button", { name: "添加来源目录" }).click();
    const manager = page.getByRole("dialog", { name: "目录管理" });
    await manager.getByLabel("目录路径", { exact: true }).fill(source);
    await manager.getByLabel("新目录显示名").fill("验收夹具");
    await expect(manager.locator("#add-root")).toBeEnabled();
    await manager.locator("#add-root").click();
    await manager.getByRole("button", { name: "完成", exact: true }).click();
    await expect(page.locator(".item-row")).toHaveCount(fixtureItemCount);
  });
  await check("the native About command shows the packaged version and source revision", async () => {
    const build = JSON.parse(await readFile(path.join(root, "dist/build-info.json"), "utf8"));
    await application.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById("about").click());
    const dialog = page.getByRole("dialog", { name: "关于 PageShelf" });
    await expect(dialog).toContainText("版本 " + build.version);
    await expect(dialog).toContainText(build.commit ? "构建提交 " + build.commit.slice(0, 12) : "本地源码构建");
    assert.equal(await application.evaluate(({ app }) => app.getVersion()), build.version);
    assert.equal((await dialog.innerText()).includes("含未提交改动"), build.dirty);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
  await check("filters remain discoverable and clearing search restores browse order", async () => {
    const search = page.getByRole("searchbox", { name: "搜索资料" });
    const filter = page.getByRole("button", { name: "筛选", exact: true });
    const sort = page.getByRole("combobox", { name: "排序" });
    await expect(page.getByRole("combobox", { name: "格式" })).toHaveCount(0);
    await filter.click();
    await page.getByRole("combobox", { name: "格式" }).selectOption("markdown");
    const chip = page.getByRole("button", { name: "移除筛选 Markdown" });
    await expect(chip).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(filter).toBeFocused();
    await expect(page.getByRole("group", { name: "筛选条件" })).toHaveCount(0);
    await sort.selectOption("title");
    await search.fill("证据");
    await expect(page.locator("#list-rows")).toHaveAttribute("data-query", "证据");
    await expect(sort).toHaveValue("relevance");
    await page.getByRole("button", { name: "清空搜索" }).click();
    await expect(sort).toHaveValue("title");
    await expect(chip).toBeVisible();
    await search.fill("方法");
    await expect(page.locator("#list-rows")).toHaveAttribute("data-query", "方法");
    await page.locator(".item-row").first().focus();
    await page.keyboard.press("Escape");
    await expect(sort).toHaveValue("title");
    await expect(chip).toBeVisible();
    await chip.click();
    await expect(filter).toBeFocused();
    await expect(chip).toHaveCount(0);
    await expect(page.locator(".item-row")).toHaveCount(fixtureItemCount);
    const first = page.locator(".item-row").first();
    const second = page.locator(".item-row").nth(1);
    await first.click();
    await first.focus();
    await page.keyboard.press("j");
    await expect(second).toBeFocused();
    await expect(first).toHaveAttribute("aria-selected", "true");
    await expect(second).toHaveAttribute("aria-selected", "false");
    await page.keyboard.press("Enter");
    await expect(second).toHaveAttribute("aria-selected", "true");
    await sort.selectOption("updated");
  });
  await check("immediate Enter waits for the correct format, skip link preserves history, no match keeps focus", async () => {
    const search = page.getByRole("searchbox");
    await search.fill("另一种");
    await search.press("Enter");
    await expect(page.locator(".reading-article")).toContainText("另一种 Markdown 正文");
    await expect(page.locator(".item-hits")).toHaveText("Markdown 正文命中 1 处");
    await expect(page.locator(".reader-scroll")).toBeFocused();
    const previous = await page.evaluate(() => [location.hash, history.length]);
    await page.locator(".skip-link").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".reader-scroll")).toBeFocused();
    assert.deepEqual(await page.evaluate(() => [location.hash, history.length]), previous);
    await search.fill("完全没有这种文章");
    await search.press("Enter");
    await expect(page.getByText("没有找到匹配内容")).toBeVisible();
    await expect(search).toBeFocused();
    await search.fill("旧版专用文字");
    await search.press("ArrowDown");
    await expect(page.locator(".item-row")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator(".reading-article")).toContainText("旧版专用文字");
    await page.getByRole("tab", { name: "原网页", exact: true }).click();
    await expect(page.frameLocator("#original-frame").locator("body")).toContainText("旧版专用文字");
    await page.getByRole("tab", { name: "阅读视图", exact: true }).click();
    await page.getByLabel("文章操作", { exact: true }).click();
    await page.getByRole("menuitem", { name: "复制本地路径" }).click();
    const canonical = await realpath(path.join(source, "alpha.htm"));
    await expect.poll(() => application.evaluate(({ clipboard }) => clipboard.readText())).toBe(canonical);
    for (const name of ["alpha.htm", "alpha.html"]) {
      const saved = path.join(temporary, name);
      await application.evaluate(({ dialog }, file) => {
        dialog.showSaveDialog = async options => { globalThis.__default = options.defaultPath; return { canceled: false, filePath: file }; };
      }, saved);
      await page.getByLabel("文章操作", { exact: true }).click();
      await page.getByRole("menuitem", { name: "下载 " + name, exact: true }).click();
      await expect.poll(async () => { try { return (await readFile(saved)).equals(await readFile(path.join(source, name))); } catch { return false; } }).toBe(true);
      assert.equal(await application.evaluate(() => globalThis.__default), name);
    }
  });
  await check("HTML extracted article, headings and hit navigation", async () => {
    await open("HTML 样例");
    await expect(page.locator(".reading-article")).toContainText("证据应当可复核");
    const toc = page.getByRole("button", { name: "本页目录", exact: true });
    await toc.click();
    const contents = page.getByRole("navigation", { name: "本页目录" });
    await contents.getByRole("button", { name: "研究问题" }).click();
    await expect(contents).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(toc).toBeFocused();
    await expect(page.getByRole("searchbox")).toHaveValue("HTML 样例");
    await page.getByRole("searchbox").fill("证据");
    await expect(page.locator(".reader-hit").first()).toBeVisible();
    await page.getByLabel("下一个正文命中").click();
    await expect(page.locator(".current-hit").first()).toBeVisible();
  });
  await check("editing the query and rescanning unchanged sources preserve the article and scroll", async () => {
    await open("多格式元数据");
    await expect(page.locator(".article-header")).toContainText("多格式元数据");
    await page.evaluate(() => {
      globalThis.__article = document.querySelector(".reading-article");
      document.querySelector(".reader-scroll").scrollTop = 510;
    });
    await page.getByRole("searchbox").fill("元数据");
    await expect(page.locator(".reader-hit")).toHaveCount(2000);
    await page.evaluate(() => new Promise(resolve => {
      const off = window.pageshelf.on("library-changed", event => {
        if (event.reason === "scan") { off(); resolve(); }
      });
      void window.pageshelf.invoke("scan.all", {});
    }));
    await expect(page.locator("#list-rows")).toHaveAttribute("aria-busy", "false");
    assert.equal(await page.evaluate(() => globalThis.__article === document.querySelector(".reading-article")), true);
    assert.ok(await page.locator(".reader-scroll").evaluate(node => Math.abs(node.scrollTop - 510) < 3));
    await open("HTML 样例");
    await expect(page.locator(".article-header")).toContainText("HTML 样例");
  });
  await check("opening results targets the first visible match and distinguishes a sibling MHTML", async () => {
    const search = page.getByRole("searchbox");
    await search.fill("最后的定位段落");
    await search.press("Enter");
    await expect(page.locator(".current-hit")).toHaveText("最后的定位段落");
    await expect(page.locator(".current-hit")).toBeInViewport();
    await expect(page.locator(".reader-hits")).toContainText("1/1 ");
    await search.fill("独有的归档正文");
    await expect(page.locator(".item-hits")).toHaveText("MHTML 正文命中 60 处");
    await page.locator(".item-row").click();
    await expect(page.locator(".reader-hits")).toContainText("1/60 ");
    await expect(page.locator(".reading-article")).toContainText("独有的归档正文");
    await page.getByRole("tab", { name: "原网页", exact: true }).click();
    await expect(page.frameLocator("#original-frame").locator("body")).toContainText("独有的归档正文");
    await page.getByLabel("文章操作", { exact: true }).click();
    await page.getByRole("menuitem", { name: "阅读 multi.html", exact: true }).click();
    await expect(page.locator(".reading-article")).toContainText("最后的定位段落");
    await open("HTML 样例");
    await expect(page.locator(".article-header")).toContainText("HTML 样例");
  });
  await check("all three views and toolbars fit at three widths in both themes", async () => {
    await page.getByRole("tab", { name: "Markdown", exact: true }).click();
    await expect(page.locator(".reading-article")).toContainText("另一种 Markdown 正文");
    await expect(page.getByRole("tablist", { name: "阅读视图", exact: true }).getByRole("tab")).toHaveCount(3);
    for (const width of [1440, 1280, 960]) {
      await application.evaluate(({ BrowserWindow }, width) => BrowserWindow.getAllWindows()[0].setContentSize(width, 900), width);
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
      for (const [label, theme] of [["亮色", "light"], ["暗色", "dark"]]) {
        await page.getByRole("radio", { name: label, exact: true }).click();
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        const geometry = await page.evaluate(() => {
          const toolbar = document.querySelector(".reader-toolbar").getBoundingClientRect();
          const children = [...document.querySelector(".reader-toolbar").children].map(child => child.getBoundingClientRect());
          return { search: document.querySelector(".search-box").getBoundingClientRect().width, reader: document.querySelector("#reader-pane").getBoundingClientRect().width,
            tabs: document.querySelector(".view-tabs").getBoundingClientRect().height, fits: children.every(child => child.left >= toolbar.left && child.right <= toolbar.right && child.top >= toolbar.top && child.bottom <= toolbar.bottom), rootOverflow: document.documentElement.scrollWidth > innerWidth };
        });
        assert.ok(geometry.search >= 240 && geometry.reader >= 480 && geometry.tabs === 32 && geometry.fits && !geometry.rootOverflow, JSON.stringify({ width, theme, geometry }));
        const contrast = await page.evaluate(() => {
          const style = getComputedStyle(document.documentElement);
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 1;
          const context = canvas.getContext("2d", { willReadFrequently: true });
          const color = (...tokens) => {
            context.clearRect(0, 0, 1, 1);
            for (const token of tokens) {
              context.fillStyle = style.getPropertyValue(token).trim();
              context.fillRect(0, 0, 1, 1);
            }
            return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
          };
          const luminance = values => {
            const rgb = values.map(value => value / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
            return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
          };
          const ratio = (text, background) => (Math.max(text, background) + .05) / (Math.min(text, background) + .05);
          const text = luminance(color("--text-3"));
          return ["--bg", "--surface", "--surface-sunken", "--sidebar-bg"].flatMap(token => {
            const background = luminance(color(token));
            const selected = luminance(color(token, "--surface-selected"));
            return [ratio(text, background), ratio(text, selected), ratio(luminance(color("--status-waiting")), background)];
          });
        });
        assert.ok(contrast.every(ratio => ratio >= 4.5), JSON.stringify({ theme, contrast }));
      }
    }
    await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 900));
    await page.getByRole("radio", { name: "跟随系统", exact: true }).click();
    await page.getByRole("tab", { name: "阅读视图", exact: true }).click();
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => {
    globalThis.__motionSamples = [];
    const seen = new WeakSet();
    globalThis.__motionObserver = new MutationObserver(() => {
      for (const element of document.querySelectorAll(".menu, dialog[open]")) {
        if (seen.has(element)) continue;
        seen.add(element);
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (!element.isConnected) return;
          globalThis.__motionSamples.push({ kind: element.matches(".menu") ? "menu" : "dialog", input: document.documentElement.dataset.input,
            animations: element.getAnimations().map(animation => ({ property: animation.transitionProperty, duration: animation.effect.getTiming().duration })),
            transform: getComputedStyle(element).transform, origin: getComputedStyle(element).transformOrigin });
        }));
      }
    });
    globalThis.__motionObserver.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
  });
  await check("pointer overlays have short compositor transitions and anchored menu origins", async () => {
    await page.getByLabel("文章操作", { exact: true }).click();
    await expect.poll(() => page.evaluate(() => globalThis.__motionSamples.filter(sample => sample.kind === "menu").length)).toBeGreaterThan(0);
    const menu = await page.evaluate(() => globalThis.__motionSamples.filter(sample => sample.kind === "menu").at(-1));
    assert.equal(menu.input, "pointer");
    assert.ok(menu.animations.some(animation => animation.property === "transform" && animation.duration === 160), JSON.stringify(menu));
    assert.ok(menu.animations.every(animation => ["transform", "opacity"].includes(animation.property)), JSON.stringify(menu));
    const position = await page.getByRole("menu").evaluate(menu => ({ box: menu.getBoundingClientRect().toJSON(), origin: getComputedStyle(menu).transformOrigin }));
    assert.ok(position.box.left >= 15 && position.box.right <= 1440 - 15 && position.box.width <= 280, JSON.stringify(position));
    await page.getByRole("menuitem", { name: "条目信息" }).click();
    await expect.poll(() => page.evaluate(() => globalThis.__motionSamples.filter(sample => sample.kind === "dialog").length)).toBeGreaterThan(0);
    const dialog = await page.evaluate(() => globalThis.__motionSamples.filter(sample => sample.kind === "dialog").at(-1));
    assert.equal(dialog.input, "pointer");
    assert.deepEqual(dialog.animations.map(animation => animation.property).sort(), ["opacity", "transform"]);
    assert.ok(dialog.animations.every(animation => animation.duration === 200), JSON.stringify(dialog));
    await page.getByRole("button", { name: "关闭弹窗" }).click();
  });
  await check("directory disclosure reverses smoothly and keyboard toggles stay immediate", async () => {
    const toggle = page.locator(".sidebar .chevron").first();
    const icon = toggle.locator(".icon");
    if (await toggle.getAttribute("aria-expanded") === "true") await toggle.click();
    await icon.evaluate(async node => { await Promise.all(node.getAnimations().map(animation => animation.finished.catch(() => {}))); });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    const opening = await icon.evaluate(node => node.getAnimations().map(animation => ({ property: animation.transitionProperty, duration: animation.effect.getTiming().duration })));
    assert.ok(opening.some(animation => animation.property === "transform" && animation.duration === 160), JSON.stringify(opening));
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await icon.evaluate(async node => { await Promise.all(node.getAnimations().map(animation => animation.finished.catch(() => {}))); });
    assert.equal(await icon.evaluate(node => getComputedStyle(node).transform), "none");
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    assert.equal(await icon.evaluate(node => node.getAnimations().length), 0);
    assert.equal(await page.locator(".sidebar .series-list").first().evaluate(node => node.getAnimations().length), 0);
  });
  await check("keyboard commands open overlays instantly without animation", async () => {
    await page.keyboard.press("Shift+m");
    const dialog = page.getByRole("dialog", { name: "目录管理" });
    await expect(dialog).toBeVisible();
    assert.equal(await page.locator("html").getAttribute("data-input"), "keyboard");
    assert.equal(await dialog.evaluate(node => node.getAnimations().length), 0);
    assert.equal(await dialog.evaluate(node => getComputedStyle(node).transitionDuration), "0s");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });
  await check("live scan progress stays within its track and follows input modality", async () => {
    await page.getByRole("button", { name: "添加来源目录" }).click();
    assert.equal(await page.getByRole("dialog", { name: "目录管理" }).evaluate(node => getComputedStyle(node).transform), "none");
    const rootId = await page.evaluate(async () => (await window.pageshelf.invoke("roots.list")).roots[0].id);
    const progress = page.locator(".progress > span");
    const update = async (done, total) => {
      await application.evaluate(({ BrowserWindow }, { rootId, done, total }) => {
        BrowserWindow.getAllWindows()[0].webContents.send("pageshelf:event", { event: "scan-progress", payload: { running: [{ rootId, files: { done, total } }], queued: [] } });
      }, { rootId, done, total });
      await expect(page.locator('.manager-status [data-scan-progress]')).toHaveAttribute("data-scan-progress", `${done}/${total}`);
    };
    const settledRatio = () => progress.evaluate(async node => {
      await Promise.all(node.getAnimations().map(animation => animation.finished.catch(() => {})));
      return node.getBoundingClientRect().width / node.parentElement.getBoundingClientRect().width;
    });
    await update(2, 10);
    assert.ok(Math.abs(await settledRatio() - .2) < .01);
    await update(8, 10);
    const animations = await progress.evaluate(node => node.getAnimations().map(animation => ({ property: animation.transitionProperty, duration: animation.effect.getTiming().duration })));
    assert.ok(animations.some(animation => animation.property === "transform" && animation.duration === 160), JSON.stringify(animations));
    assert.ok(Math.abs(await settledRatio() - .8) < .01);
    await page.keyboard.press("Tab");
    await update(12, 10);
    assert.equal(await progress.evaluate(node => node.getAnimations().length), 0);
    assert.equal(await settledRatio(), 1);
    await update(1, 0);
    assert.equal(await settledRatio(), 0);
    await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send("pageshelf:event", { event: "scan-progress", payload: { running: [], queued: [] } }));
    await page.keyboard.press("Escape");
  });
  await check("reduced motion keeps pointer overlays free of movement", async () => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const button = page.getByLabel("文章操作", { exact: true });
    const box = await button.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    assert.equal(await button.evaluate(node => getComputedStyle(node).transform), "none");
    await page.mouse.up();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    const animations = await menu.evaluate(node => node.getAnimations().map(animation => ({ property: animation.transitionProperty, duration: animation.effect.getTiming().duration })));
    assert.ok(animations.every(animation => animation.property === "opacity" && animation.duration <= 100), JSON.stringify(animations));
    assert.equal(await menu.evaluate(node => getComputedStyle(node).transform), "none");
    await page.keyboard.press("Escape");
    const toggle = page.locator(".sidebar .chevron").first();
    await toggle.click();
    assert.equal(await toggle.locator(".icon").evaluate(node => node.getAnimations().length), 0);
    await page.getByRole("button", { name: "添加来源目录" }).click();
    const dialog = page.getByRole("dialog", { name: "目录管理" });
    await expect(dialog).toBeVisible();
    assert.equal(await dialog.evaluate(node => getComputedStyle(node).transform), "none");
    assert.ok(await dialog.evaluate(node => node.getAnimations().every(animation => animation.transitionProperty === "opacity")));
    await page.keyboard.press("Escape");
    await page.emulateMedia({ reducedMotion: null });
  });
  await page.evaluate(() => globalThis.__motionObserver.disconnect());
  await check("all three original-page entry points open a restricted application window", async () => {
    await open("HTML 样例");
    async function verify(trigger) {
      const original = await openPreview(trigger);
      await expect(originalBody(original)).toContainText("HTML 样例");
      await closePreview(original);
    }
    await verify(() => page.getByRole("option", { name: /^HTML 样例 / }).click({ modifiers: ["Meta"] }));
    await verify(async () => { await page.getByRole("option", { name: /^HTML 样例 / }).click({ button: "right" }); await page.getByRole("menuitem", { name: "在新窗口打开原网页" }).click(); });
    await verify(async () => { await page.getByLabel("文章操作", { exact: true }).click(); await page.getByRole("menuitem", { name: "在新窗口打开原网页" }).click(); });
  });
  await check("MHTML decoded through worker and reader", async () => {
    await open("MHTML 样例"); await expect(page.locator(".reading-article")).toContainText("证据应当可复核");
    await expect.poll(() => page.locator('.reading-article img[alt="归档图片"]').evaluate(image => image.naturalWidth)).toBe(1);
    await page.getByRole("tab", { name: "原网页", exact: true }).click();
    await expect.poll(() => page.frameLocator("#original-frame").locator('img[alt="归档图片"]').evaluate(image => image.naturalWidth)).toBe(1);
    await page.getByRole("tab", { name: "阅读视图", exact: true }).click();
  });
  await check("Markdown short-note reading and raw source text", async () => {
    await open("Markdown 样例"); await expect(page.locator(".reading-article")).toContainText("短笔记");
    await expect(page.locator(".image-placeholder")).toContainText("外部图片未加载");
    await expect.poll(() => page.locator('img[alt="本地图"]').evaluate(image => image.naturalWidth)).toBe(1);
    await expect.poll(() => page.locator('img[alt="空格本地图"]').evaluate(image => image.naturalWidth)).toBe(1);
    for (const q of ["frobnicate", "API_KEY"]) {
      assert.equal(await page.evaluate(async q => (await window.pageshelf.invoke("items.search", { query: { q } })).total, q), 1);
      await page.getByRole("searchbox").fill(q);
      await expect(page.locator("#list-rows")).toHaveAttribute("data-query", q);
      await expect(page.locator(".reader-hits")).toContainText("0/1 处正文命中");
      await page.getByRole("searchbox").press("Enter");
      await expect(page.getByLabel("正文滚动区", { exact: true })).toBeFocused();
      await page.keyboard.press("n");
      await expect(page.getByRole("searchbox")).toHaveValue(q);
      await expect(page.locator(".reader-hits")).toContainText("1/1 处正文命中");
      await expect(page.locator(".current-hit")).toHaveText(q);
    }
    const targetId = await page.getByRole("link", { name: "前往目标" }).getAttribute("href");
    assert.ok(targetId?.startsWith("#"));
    await expect(page.locator('.reading-article [id]').filter({ hasText: "文内跳转目标" })).toHaveAttribute("id", targetId.slice(1));
    await page.getByRole("link", { name: "前往目标" }).click();
    await expect(page.getByRole("heading", { name: "文内跳转目标" })).toBeVisible();
    await page.getByRole("tab", { name: "源文本", exact: true }).click();
    await expect(page.locator(".source-text")).toContainText("证据与**方法**");
    await page.getByRole("tab", { name: "阅读视图", exact: true }).click();
  });
  await check("inline images keep surrounding text on one line while standalone images remain centered", async () => {
    await open("图文混排样例");
    const inline = page.locator('.reading-article img[alt="行内图"]');
    const standalone = page.locator('.reading-article img[alt="独立图"]');
    await expect(inline).toHaveJSProperty("naturalWidth", 1);
    await expect(standalone).toHaveJSProperty("naturalWidth", 1);
    const flow = await inline.evaluate(image => {
      const paragraph = image.closest("p");
      const text = [...paragraph.childNodes].filter(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
      return { display: getComputedStyle(image).display, tops: text.map(node => {
        const range = document.createRange(); range.selectNodeContents(node); return range.getBoundingClientRect().top;
      }) };
    });
    assert.equal(flow.display, "inline", JSON.stringify(flow));
    assert.equal(flow.tops.length, 2);
    assert.ok(Math.abs(flow.tops[0] - flow.tops[1]) < 1, JSON.stringify(flow));
    const centered = await standalone.evaluate(image => {
      const imageBox = image.getBoundingClientRect(); const paragraph = image.closest("p").getBoundingClientRect();
      return { display: getComputedStyle(image).display, offset: imageBox.left + imageBox.width / 2 - (paragraph.left + paragraph.width / 2) };
    });
    assert.equal(centered.display, "block");
    assert.ok(Math.abs(centered.offset) < 1, JSON.stringify(centered));
  });
  await check("multi-format metadata preserves its source and stays inside the narrowest list", async () => {
    const splitter = page.locator("#split-list");
    const previous = Number(await splitter.getAttribute("aria-valuenow"));
    await splitter.focus();
    for (let width = previous; width > 320; width -= 16) await page.keyboard.press("ArrowLeft");
    await expect(splitter).toHaveAttribute("aria-valuenow", "320");
    await page.getByRole("searchbox").fill("元数据");
    await expect(page.locator("#list-rows")).toHaveAttribute("data-query", "元数据");
    const row = page.getByRole("option", { name: /^多格式元数据 / });
    await expect(row).toBeVisible();
    await expect(row.locator(".item-format")).toHaveText("HTML / MHTML / MD");
    await expect(row.locator(".item-hits")).toHaveText(/命中 \d{4,} 处/);
    for (const theme of ["亮色", "暗色"]) {
      await page.getByRole("radio", { name: theme, exact: true }).click();
      const bounds = await row.locator(".item-meta").evaluate(meta => ({
        width: meta.clientWidth, scrollWidth: meta.scrollWidth,
        sourceWidth: meta.querySelector(".item-source").getBoundingClientRect().width,
        outside: [...meta.children].some(child => { const box = child.getBoundingClientRect(); const parent = meta.getBoundingClientRect(); return box.left < parent.left - 1 || box.right > parent.right + 1; })
      }));
      assert.ok(bounds.sourceWidth >= 48, JSON.stringify(bounds));
      assert.ok(bounds.scrollWidth <= bounds.width + 1 && !bounds.outside, JSON.stringify(bounds));
    }
    await splitter.focus();
    for (let width = 320; width < previous; width += 16) await page.keyboard.press("ArrowRight");
    await page.getByRole("radio", { name: "跟随系统", exact: true }).click();
  });
  await check("nested Markdown images load within the root and reject escaping paths", async () => {
    await open("嵌套笔记");
    await expect.poll(() => page.locator('img[alt="相邻本地图"]').evaluate(image => image.naturalWidth)).toBe(1);
    const escaped = await page.evaluate(async () => {
      const id = new URLSearchParams(location.hash.split("?")[1]).get("item");
      try { await window.pageshelf.invoke("items.asset", { id, path: "../../outside.png" }); return "allowed"; }
      catch { return "denied"; }
    });
    assert.equal(escaped, "denied");
  });
  await check("returning to a long article restores its session position across articles and views", async () => {
    await open("多格式元数据");
    await expect(page.locator(".reading-article")).toContainText("元数据。");
    await page.getByRole("searchbox").fill("");
    await expect(page.locator("#list-rows")).toHaveAttribute("data-query", "");
    await expect(page.locator(".item-row")).toHaveCount(fixtureItemCount);
    const reader = page.getByLabel("正文滚动区", { exact: true });
    await expect(reader).toHaveAttribute("aria-busy", "false");
    await reader.evaluate(node => { node.scrollTop = 500; });
    await expect.poll(() => reader.evaluate(node => node.scrollTop)).toBe(500);
    await page.getByRole("option", { name: /^Markdown 样例 / }).click();
    await expect(page.locator(".reading-article")).toContainText("短笔记");
    await page.getByRole("option", { name: /^多格式元数据 / }).click();
    await expect(page.locator(".reading-article")).toContainText("元数据。");
    await expect(reader).toHaveAttribute("aria-busy", "false");
    await expect.poll(() => reader.evaluate(node => node.scrollTop)).toBe(500);
    await page.getByRole("tab", { name: "原网页", exact: true }).click();
    await expect(page.locator("#original-frame")).toBeVisible();
    await page.getByRole("tab", { name: "阅读视图", exact: true }).click();
    await expect(page.locator(".reading-article")).toContainText("元数据。");
    await expect.poll(() => reader.evaluate(node => node.scrollTop)).toBe(500);
  });
  await check("original HTML and sibling MHTML remember independent positions across views and articles", async () => {
    await showOriginal();
    await expect(originalBody()).toContainText("最后的定位段落");
    await scrollOriginal(860);
    await showReader();
    await expect.poll(() => page.locator(".reader-scroll").evaluate(node => node.scrollTop)).toBe(500);
    await showOriginal();
    await expect.poll(originalTop).toBe(860);
    async function switchFile(filename) {
      await page.getByLabel("文章操作", { exact: true }).click();
      await page.getByRole("menuitem", { name: "阅读 " + filename, exact: true }).click();
      await expect(page.locator(".reading-article")).toBeVisible();
      await showOriginal();
    }
    await switchFile("multi.mhtml");
    await expect(originalBody()).toContainText("独有的归档正文");
    await expect.poll(originalTop).toBe(0);
    await scrollOriginal(420);
    await switchFile("multi.html");
    await expect.poll(originalTop).toBe(860);
    await switchFile("multi.mhtml");
    await expect.poll(originalTop).toBe(420);
    const archive = await openPreview();
    await expect(originalBody(archive)).toContainText("独有的归档正文");
    await expect.poll(() => originalTop(archive)).toBe(420);
    await switchFile("multi.html");
    await expect.poll(originalTop).toBe(860);
    await scrollOriginal(480, archive);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ui.readingProgress.v1"))[0]?.top)).toBe(480);
    assert.equal(await originalTop(), 860);
    await closePreview(archive);
    await open("HTML 样例");
    await page.getByRole("button", { name: "最近阅读" }).click();
    const recent = page.getByRole("dialog", { name: "最近阅读" });
    await expect(recent.getByRole("button", { name: /multi.mhtml/ })).toContainText(/原文 · 已读 [1-9]\d*%/);
    await recent.getByRole("button", { name: /multi.mhtml/ }).click();
    await expect.poll(originalTop).toBe(480);
    await switchFile("multi.html");
    await showReader();
    await expect(page.locator(".reading-article")).toContainText("最后的定位段落");
  });
  await check("embedded original and two previews follow the last scroll, including zero, without moving the reader", async () => {
    await showOriginal();
    await expect.poll(originalTop).toBe(860);
    const first = await openPreview();
    await expect.poll(() => originalTop(first)).toBe(860);
    await scrollOriginal(925, first);
    await expect.poll(originalTop).toBe(925);
    const second = await openPreview();
    await expect.poll(() => originalTop(second)).toBe(925);
    await scrollOriginal(720);
    await expect.poll(() => originalTop(first)).toBe(720);
    await expect.poll(() => originalTop(second)).toBe(720);
    // A shorter viewport can scroll further down the same file. The other
    // window should stop at its limit without sending that offset back.
    await (await application.browserWindow(second)).evaluate(win => win.setContentSize(960, 640));
    const limit = win => originalBody(win).evaluate(() => document.scrollingElement.scrollHeight - window.innerHeight);
    const end = await limit(first);
    await expect.poll(() => limit(second)).toBeGreaterThan(end + 50);
    await scrollOriginal(end + 50, second);
    await expect.poll(() => originalTop(first)).toBe(end);
    assert.equal(await originalTop(second), end + 50);
    await scrollOriginal(0, second);
    await expect.poll(() => originalTop(first)).toBe(0);
    await expect.poll(originalTop).toBe(0);
    await scrollOriginal(655, second);
    await closePreview(second);
    await expect.poll(originalTop).toBe(655);
    await expect.poll(() => originalTop(first)).toBe(655);
    await scrollOriginal(860, first);
    await expect.poll(originalTop).toBe(860);
    await closePreview(first);
    await showReader();
    await expect.poll(() => page.locator(".reader-scroll").evaluate(node => node.scrollTop)).toBe(500);
  });
  await check("short HTML falls back to a functioning sandbox iframe", async () => {
    await open("短文样例");
    await expect(page.locator(".fallback-banner")).toContainText("不足 200 字");
    await expect(page.locator("iframe")).toHaveAttribute("sandbox", "");
    await expect(page.frameLocator("iframe").locator("body")).toContainText("短文");
  });
  await check("fallback original pages restore a nested scrolling area", async () => {
    const panel = page.frameLocator("#original-frame").locator("#scroll-panel");
    await panel.evaluate(node => { node.scrollTop = 370; });
    await expect.poll(() => panel.evaluate(node => node.scrollTop)).toBe(370);
    await open("HTML 样例");
    await expect(page.locator(".article-header")).toContainText("HTML 样例");
    await open("短文样例");
    await expect.poll(() => panel.evaluate(node => node.scrollTop)).toBe(370);
    const preview = await openPreview();
    const other = preview.frameLocator("#original-frame").locator("#scroll-panel");
    await expect.poll(() => other.evaluate(node => node.scrollTop)).toBe(370);
    await other.evaluate(node => { node.scrollTop = 583; });
    await expect.poll(() => panel.evaluate(node => node.scrollTop)).toBe(583);
    await panel.evaluate(node => { node.scrollTop = 0; });
    await expect.poll(() => other.evaluate(node => node.scrollTop)).toBe(0);
    await closePreview(preview);
  });
  await check("hostile HTML never executes scripts or accesses the desktop bridge", async () => {
    await open("恶意样例");
    await expect(page.locator(".reading-article")).toBeVisible();
    await page.getByRole("tab", { name: "原网页", exact: true }).click();
    await expect(page.frameLocator("iframe").locator("body")).toContainText("恶意样例原文");
    const frame = page.frames().find(value => value.url().startsWith("pageshelf://source/"));
    assert.ok(frame, "source frame missing");
    assert.deepEqual(await frame.evaluate(() => ({
      xss: globalThis.__xss || 0, bridge: typeof window.pageshelf, node: typeof require,
      process: typeof window.process, buffer: typeof window.Buffer, origin: window.origin,
    })), { xss: 0, bridge: "undefined", node: "undefined", process: "undefined", buffer: "undefined", origin: "null" });
    assert.equal(await page.locator("#original-frame").evaluate(frame => frame.contentDocument === null), true);
    assert.equal(await page.evaluate(() => globalThis.__xss || 0), 0);
    const preview = await openPreview();
    await expect(originalBody(preview)).toContainText("恶意样例原文");
    assert.equal(await originalBody(preview).evaluate(() => globalThis.__xss || 0), 0);
    await closePreview(preview);
  });
  await check("source iframe links require confirmation before opening a browser", async () => {
    await application.evaluate(({ shell }) => { globalThis.__openedExternal = []; shell.openExternal = async url => { globalThis.__openedExternal.push(url); }; });
    await page.frameLocator("iframe").getByRole("link", { name: "原文外链" }).click();
    const dialog = page.getByRole("dialog", { name: "打开外部链接？" });
    await expect(dialog).toBeVisible(); assert.deepEqual(await application.evaluate(() => globalThis.__openedExternal), []);
    await dialog.getByRole("button", { name: "打开链接" }).click();
    await expect.poll(() => application.evaluate(() => globalThis.__openedExternal)).toEqual(["https://example.test/article"]);
    await expect(dialog).toBeHidden();
  });
  await check("native menu and keyboard accelerator fire once", async () => {
    const ids = await application.evaluate(({ Menu }) => ["focus-search", "back", "forward", "next-item", "manage-roots"].map(id => Boolean(Menu.getApplicationMenu().getMenuItemById(id))));
    assert.deepEqual(ids, [true, true, true, true, true]);
    await application.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById("focus-search").click());
    await expect(page.getByRole("searchbox")).toBeFocused();
    await page.keyboard.press("Meta+k"); await expect(page.getByRole("searchbox")).toBeFocused();
    await page.evaluate(() => { document.activeElement.blur(); });
    const before = await page.locator(".app-shell").getAttribute("data-sidebar");
    await page.keyboard.press("Meta+\\");
    await expect(page.locator(".app-shell")).toHaveAttribute("data-sidebar", before === "open" ? "collapsed" : "open");
    await page.keyboard.press("Meta+\\");
    await expect(page.locator(".app-shell")).toHaveAttribute("data-sidebar", before);
  });
  await check("native save dialog exports the original source bytes", async () => {
    await open("Café export sample");
    const legacySaved = path.join(temporary, "export-legacy.html");
    await application.evaluate(({ dialog }, file) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: file }); }, legacySaved);
    await page.getByLabel("文章操作", { exact: true }).click();
    await page.getByRole("menuitem", { name: "下载 HTML 原文件", exact: true }).click();
    await expect.poll(async () => { try { return (await readFile(legacySaved)).equals(legacyHtml); } catch { return false; } }).toBe(true);
    await open("Markdown 样例"); await page.getByRole("tab", { name: "阅读视图", exact: true }).click();
    const saved = path.join(temporary, "export.md");
    await application.evaluate(({ dialog }, file) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: file }); }, saved);
    await page.getByLabel("文章操作", { exact: true }).click();
    await page.getByRole("menuitem", { name: "下载 MARKDOWN 原文件" }).click();
    await expect(page.getByText("原文件已保存", { exact: true }).last()).toBeVisible();
    await expect.poll(async () => { try { return (await readFile(saved)).equals(await readFile(path.join(source, "note.md"))); } catch { return false; } }).toBe(true);
    await page.getByLabel("文章操作", { exact: true }).click();
    await page.getByRole("menuitem", { name: "复制本地路径" }).click();
    const canonical = await realpath(path.join(source, "note.md"));
    await expect.poll(() => application.evaluate(({ clipboard }) => clipboard.readText())).toBe(canonical);
  });
  await check("trash confirmation can cancel, then moves only fixture files through the double", async () => {
    await page.getByLabel("文章操作", { exact: true }).click(); await page.getByRole("menuitem", { name: "移入废纸篓…" }).click();
    const dialog = page.getByRole("dialog", { name: "移入废纸篓？" });
    await expect(dialog).toContainText(path.join(source, "note.md")); await expect(dialog.getByRole("button", { name: "取消" })).toBeFocused();
    await dialog.getByRole("button", { name: "取消" }).click(); await access(path.join(source, "note.md"));
    await page.getByLabel("文章操作", { exact: true }).click(); await page.getByRole("menuitem", { name: "移入废纸篓…" }).click();
    await dialog.getByRole("button", { name: "移入废纸篓", exact: true }).click();
    await expect(dialog).toBeHidden(); await access(path.join(source, "note.md.trashed-test"));
    await expect(page.getByRole("option", { name: /^Markdown 样例 / })).toHaveCount(0);
  });
  await check("a format added while a trash dialog is open needs a new confirmation", async () => {
    await open("短文样例");
    await page.getByLabel("文章操作", { exact: true }).click();
    await page.getByRole("menuitem", { name: "移入废纸篓…" }).click();
    const dialog = page.getByRole("dialog", { name: "移入废纸篓？" });
    await expect(dialog).toContainText("short.html");
    await writeFile(path.join(source, "short.md"), "# 短文样例");
    await page.evaluate(() => window.pageshelf.invoke("scan.all", {}));
    await dialog.getByRole("button", { name: "移入废纸篓", exact: true }).click();
    await expect(dialog).toContainText("新增 short.md");
    await expect(dialog.getByRole("button", { name: "移入废纸篓", exact: true })).toBeDisabled();
    for (const name of ["short.html", "short.md"]) await access(path.join(source, name));
    await dialog.getByRole("button", { name: "取消" }).click();
  });
  await check("automatic source updates refresh missing wikilinks and open the matching Markdown view", async () => {
    await open("嵌套笔记");
    const missing = page.locator('.reading-article span[data-wikilink="missing"]');
    await expect(missing).toHaveText("后续笔记");
    await expect(missing).toHaveAttribute("title", /没有找到目标笔记/);
    const file = path.join(source, "notes/target.md");
    await writeFile(file, "# 自动加入\n\n刚创建的目标");
    const target = page.getByRole("link", { name: "后续笔记" });
    await expect(target).toBeVisible({ timeout: 10000 });
    await target.click();
    await expect(page.locator(".reading-article")).toContainText("刚创建的目标");
    await writeFile(file, "# 自动加入\n\n正在阅读时出现新内容");
    await expect(page.locator(".reading-article")).toContainText("正在阅读时出现新内容", { timeout: 10000 });
    await open("嵌套笔记");
    await rename(file, path.join(temporary, "moved-target.md"));
    await expect(missing).toHaveText("后续笔记", { timeout: 10000 });
    await page.getByRole("link", { name: "配对笔记" }).click();
    await expect(page.getByRole("tab", { name: "Markdown", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".reading-article")).toContainText("另一种 Markdown 正文");
  });
  await check("production renderer and source documents make no external requests", async () => {
    assert.deepEqual(await application.evaluate(() => globalThis.__externalRequests), []);
  });
  await check("native back and forward restore filters", async () => {
    await page.getByRole("button", { name: "筛选", exact: true }).click();
    const original = await page.getByLabel("格式", { exact: true }).inputValue();
    await page.getByLabel("格式", { exact: true }).selectOption("html");
    await application.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById("back").click());
    await expect(page.getByLabel("格式", { exact: true })).toHaveValue(original);
    await application.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById("forward").click());
    await expect(page.getByLabel("格式", { exact: true })).toHaveValue("html");
    await expect(page.getByRole("button", { name: "移除筛选 HTML（含 MHTML）" })).toBeVisible();
    await page.keyboard.press("Escape");
  });
  await check("recent reading opens the saved article and omits trashed files", async () => {
    await page.getByRole("button", { name: "最近阅读" }).click();
    const recent = page.getByRole("dialog", { name: "最近阅读" });
    await expect(recent.getByText("多格式元数据", { exact: true })).toBeVisible();
    await expect(recent.getByText("Markdown 样例", { exact: true })).toHaveCount(0);
    await recent.getByRole("button", { name: /多格式元数据/ }).click();
    await expect(page.locator(".reading-article")).toContainText("最后的定位段落");
    const node = page.locator(".reader-scroll");
    await node.evaluate(node => { node.scrollTop = 680; });
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ui.readingProgress.v1"))[0]?.top)).toBe(680);
  });
  await check("restarting the application restores navigation and local preferences", async () => {
    const saved = await page.evaluate(() => ({ hash: location.hash, theme: localStorage.getItem("ui.theme"), font: localStorage.getItem("ui.readerFont") }));
    await restart();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe(saved.hash);
    await expect(page.locator(".reading-article")).toContainText("最后的定位段落");
    await expect.poll(() => page.locator(".reader-scroll").evaluate(node => node.scrollTop)).toBe(680);
    assert.deepEqual(await page.evaluate(() => ({ theme: localStorage.getItem("ui.theme"), font: localStorage.getItem("ui.readerFont") })), { theme: saved.theme, font: saved.font });
  });
  await check("restart restores the original frame without overwriting the reading view", async () => {
    await showOriginal();
    await expect.poll(originalTop).toBe(860);
    await scrollOriginal(1170);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ui.readingProgress.v1"))[0]?.top)).toBe(1170);
    await restart();
    await expect(originalBody()).toContainText("最后的定位段落");
    await expect.poll(originalTop).toBe(1170);
    await showReader();
    await expect.poll(() => page.locator(".reader-scroll").evaluate(node => node.scrollTop)).toBe(680);
  });
  await check("an unchanged rescan keeps the original frame, and returning to the top clears the offset", async () => {
    await showOriginal();
    await expect.poll(originalTop).toBe(1170);
    const frame = await page.locator("#original-frame").elementHandle();
    await page.evaluate(() => new Promise(resolve => {
      const off = window.pageshelf.on("library-changed", event => {
        if (event.reason === "scan") { off(); resolve(); }
      });
      void window.pageshelf.invoke("scan.all", {});
    }));
    await expect(page.locator("#list-rows")).toHaveAttribute("aria-busy", "false");
    assert.equal(await frame.evaluate(node => node === document.querySelector("#original-frame")), true);
    assert.equal(await originalTop(), 1170);
    await scrollOriginal(0);
    await showReader();
    await expect(page.locator(".reading-article")).toBeVisible();
    await showOriginal();
    await expect(originalBody()).toContainText("最后的定位段落");
    await expect.poll(originalTop).toBe(0);
    await scrollOriginal(565);
    await showReader();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ui.readingProgress.v1"))
      .find(p => p.view === "original")?.top)).toBe(565);
  });
  await check("a preview of an older revision cannot overwrite the updated file's progress", async () => {
    const old = await openPreview();
    await expect.poll(() => originalTop(old)).toBe(565);
    await writeFile(path.join(source, "multi.html"), html("多格式元数据", "换版后的正文。".repeat(1100)));
    await page.evaluate(() => window.pageshelf.invoke("scan.all", {}));
    await expect(page.locator(".reading-article")).toContainText("换版后的正文");
    await expect.poll(() => page.locator(".reader-scroll").evaluate(node => node.scrollTop)).toBe(0);
    await showOriginal();
    await expect(originalBody()).toContainText("换版后的正文");
    await expect.poll(originalTop).toBe(0);
    await scrollOriginal(350, old);
    await closePreview(old);
    assert.equal(await originalTop(), 0);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ui.readingProgress.v1"))[0]?.top)).toBe(0);
    await showReader();
  });
  await check("a real utility-process crash restarts the library without closing the window", async () => {
    const worker = await application.evaluate(({ app }) => app.getAppMetrics().find(metric => metric.name === "PageShelf Library" || metric.serviceName === "PageShelf Library"));
    assert.ok(worker?.pid, "library utility process missing");
    await application.evaluate((_electron, pid) => { process.kill(pid, "SIGKILL"); }, worker.pid);
    await expect.poll(() => application.evaluate(({ app }, oldPid) => app.getAppMetrics().some(metric => (metric.name === "PageShelf Library" || metric.serviceName === "PageShelf Library") && metric.pid !== oldPid), worker.pid)).toBe(true);
    await expect.poll(() => page.evaluate(async () => { try { return (await window.pageshelf.invoke("items.search", { query: {} })).total; } catch { return -1; } })).toBe(fixtureItemCount - 1);
    await expect(page.getByRole("searchbox")).toBeVisible();
  });
  await check("a preview saves with the library closed, then Dock activation and a second instance resume it", async () => {
    await showOriginal();
    await expect(originalBody()).toContainText("换版后的正文");
    const id = await page.evaluate(() => JSON.parse(localStorage.getItem("ui.readingProgress.v1"))[0].item);
    const original = await openPreview(() => page.evaluate(id => window.pageshelf.openOriginal(id), id));
    await expect(originalBody(original)).toContainText("换版后的正文");
    for (const [event, top] of [["activate", 630], ["second-instance", 910]]) {
      await page.close();
      await scrollOriginal(top, original);
      await expect.poll(() => original.evaluate(() => JSON.parse(localStorage.getItem("ui.readingProgress.v1"))[0].top)).toBe(top);
      const reopened = application.waitForEvent("window");
      await application.evaluate(({ app }, event) => app.emit(event), event);
      page = await reopened;
      await expect(page.getByRole("searchbox", { name: "搜索资料" })).toBeVisible();
      assert.ok(page.url().startsWith("pageshelf://app/"));
      assert.equal(original.isClosed(), false);
      await expect.poll(originalTop).toBe(top);
    }
    await closePreview(original);
  });
  await check("restarting the application retains a position saved by a standalone preview", async () => {
    await restart();
    await expect(originalBody()).toContainText("换版后的正文");
    await expect.poll(originalTop).toBe(910);
  });
  console.log(`ELECTRON_E2E ${passed} passed, 0 failed`);
} catch (error) {
  console.error(`ELECTRON_E2E ${passed} passed, 1 failed`);
  throw error;
} finally {
  await application.close();
  await rm(temporary, { recursive: true, force: true });
}

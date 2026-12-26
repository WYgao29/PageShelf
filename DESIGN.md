---
name: PageShelf
description: "为本机资料留一个安静的书架。"
colors:
  primary: "#1E40AF"
  primary-dark: "#93C5FD"
  primary-hover: "#1E3A8A"
  primary-hover-dark: "#BFDBFE"
  on-primary: "#FFFFFF"
  on-primary-dark: "#0B1220"
  selection: "rgba(30, 64, 175, .08)"
  selection-dark: "rgba(147, 197, 253, .12)"
  match: "rgba(30, 64, 175, .08)"
  match-dark: "rgba(147, 197, 253, .14)"
  canvas: "#FFFFFF"
  canvas-dark: "#111214"
  surface: "#FFFFFF"
  surface-dark: "#17181B"
  sunken: "#F7F7F8"
  sunken-dark: "#0C0D0F"
  text: "#16171A"
  text-dark: "#EDEDEF"
  text-secondary: "#5C5F66"
  text-secondary-dark: "#A1A4AB"
  text-muted: "#626875"
  text-muted-dark: "#9498A3"
  border: "#16182014"
  border-dark: "#FFFFFF14"
  border-strong: "#16182024"
  border-strong-dark: "#FFFFFF24"
  code-surface: "#F6F7F9"
  code-surface-dark: "#0C0D0F"
  code-text: "#1F2328"
  code-text-dark: "#E6E7EA"
  danger: "#DC2626"
  danger-dark: "#F87171"
  info: "#2563EB"
  info-dark: "#60A5FA"
  success: "#16A34A"
  success-dark: "#4ADE80"
  warning: "#EA580C"
  warning-dark: "#FB923C"
typography:
  wordmark:
    fontFamily: 'Space Grotesk, Inter, "PingFang SC", sans-serif'
    fontSize: "1rem"
    fontWeight: 700
    letterSpacing: "-0.065em"
  ui:
    fontFamily: 'Inter, InterVariable, -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif'
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: "22px"
  label:
    fontFamily: 'Inter, InterVariable, -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif'
    fontSize: "0.75rem"
    fontWeight: 400
  dialog-title:
    fontFamily: 'Space Grotesk, Inter, "PingFang SC", sans-serif'
    fontSize: "1.25rem"
    fontWeight: 600
    letterSpacing: "-0.01em"
  article-title:
    fontFamily: 'Space Grotesk, Inter, "PingFang SC", sans-serif'
    fontSize: "1.65em"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.02em"
  reading-body:
    fontFamily: 'Newsreader, "Doku Serif SC", "Noto Serif SC", "Source Han Serif SC", "Songti SC", STSong, serif'
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.75
  reading-code:
    fontFamily: '"JetBrains Mono", "SF Mono", ui-monospace, Menlo, monospace'
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "6": "24px"
  "8": "32px"
  "12": "48px"
  "16": "64px"
components:
  button-default:
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.md}"
    height: "{spacing.8}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    height: "{spacing.8}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    height: "{spacing.8}"
  search-field:
    backgroundColor: "{colors.sunken}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    height: "{spacing.8}"
  source-nav:
    backgroundColor: "{colors.selection}"
    textColor: "{colors.primary}"
    rounded: "{rounded.md}"
  result-row:
    backgroundColor: "{colors.selection}"
    textColor: "{colors.primary}"
    rounded: "{rounded.md}"
  format-chip:
    backgroundColor: "{colors.sunken}"
    textColor: "{colors.text-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
  view-tabs:
    backgroundColor: "{colors.sunken}"
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.md}"
    height: "{spacing.8}"
  dialog:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
---

# Design System: PageShelf

## Overview

**Creative North Star: "安静的书架"**

从左到右看见来源、结果与正文。来源栏优先显示目录名称和篇数，列表突出标题、摘要与格式。正文用衬线字、较宽松的行距和独立滚动区承接长文。

界面以中性表面和细分隔线组织层次。蓝色提示选中项、链接、搜索命中和键盘焦点。空间不足时，来源目录进入可单独打开的面板，列表和正文继续并排。

**Key Characteristics:**

- 紧凑的检索区与疏朗的正文。
- 亮暗主题共用一套颜色用途。
- 可用键盘从查询进入结果与正文。

设计基准取自桌面应用的样式与组件。产品名和标志沿用现有资产，「安静的书架」取自项目介绍。 [项目介绍](README.zh-CN.md) · [品牌资产](src-ui/assets/brand/) · [样式变量](src-ui/assets/tokens.css)

## Colors

### Primary

- 亮色用深蓝，暗色用浅蓝。实色用于主要确认操作，文字色用于链接和选中标题，焦点沿用主题强调色。
- 选中背景采用低强度蓝色。暗色主题下，正文命中底色比选中背景略浓，当前命中再加一圈强调色轮廓。

### Neutral

- 亮色以白色承载列表和正文，以浅灰区分来源栏、搜索框与视图切换底座。暗色用近黑来源栏和列表画布衬托略亮的阅读面。
- 正文、辅助说明和元信息依次使用 `text`、`text-secondary` 和 `text-muted`。搜索占位文字使用不透明的 `text-muted`，在当前亮色和暗色搜索底面分别实测为 5.22:1 和 6.74:1。
- 状态色与标签或状态文字配合。蓝色进度表示扫描，绿色表示可用，橙色提示等待或警告，红色标记错误与危险确认。

**The Theme Roles Rule.** 在两种主题下复用同一语义变量，由主题替换实际色值。 [样式变量](src-ui/assets/tokens.css) · [搜索与命中样式](src-ui/src/styles/items.css)

## Typography

- 界面主体用 Inter 与系统无衬线回退（14px，400，22px 行高）。结果标题用 600 字重，格式与元信息通常为 12px，摘要为 13px。
- Space Grotesk 用于标题和字标。中文标题回退到系统中文无衬线，字标保持 700 字重。Inter 与 Space Grotesk 随应用打包。
- 阅读正文用衬线字体栈，按设备可用字体回退。正文提供 15、17、19、21px 四档（默认 17px，行高 1.75）。文章标题、二级标题、三级标题分别为所处正文基准的 1.65、1.25、1.1 倍。
- 行内代码采用等宽字体，字号为周围文字的 0.9 倍，最低 14px。源文本也随阅读字号变化。正文栏使用 36em 的行宽基准，随字号调整。

**The Reading Scale Rule.** 文章标题和代码与正文一起缩放，工具栏和列表使用界面字号。 [阅读样式](src-ui/src/styles/reader.css) · [字号菜单](src-ui/src/reader.tsx)

## Layout

| 区域 | 默认 | 可调整范围 |
| --- | --- | --- |
| 来源栏 | 252px | 200–320px |
| 列表栏 | 384px | 320–520px |
| 阅读栏 | 占用剩余宽度 | 支持的窗口范围内，按 480px 保留布局空间 |

主窗口默认 1440×900px，最小宽度 960px，最小高度 720px。来源栏与列表栏占用宽度后，若正文余量小于 480px，来源栏从三栏中折叠，阅读栏工具条上的入口可打开「来源目录」。折叠判断使用当前栏宽，默认栏宽时的临界窗口宽度为 1116px。折叠后列表可按剩余空间缩小，窗口变宽时按记录的栏宽重新布局。

栏间分隔条支持拖动、左右方向键（每次 16px）与双击恢复默认。内容区各自滚动。常规栏头和阅读工具条高 48px。macOS 非全屏预留 52px 可拖动标题区，来源栏折叠时由列表栏承接。控件保留可点击区域。

**The Reading Width Rule.** 在支持的最小窗口和用户调整过栏宽的情况下，检查列表、阅读工具条和正文的横向空间。 [布局计算](src-ui/src/preferences.ts) · [桌面窗口](electron/window-policy.js) · [窗口样式](src-ui/src/styles/shell.css)

## Elevation & Depth

常驻三栏通过表面明度与 1px 分隔线建立层次。亮色主题给少量选中控件和添加来源入口使用轻影，暗色主题将这档轻影设为无。菜单、弹窗和提示沿用浮层阴影，模态弹窗另有遮罩。键盘焦点环承担定位作用，与浮层深度分开。

鼠标打开菜单、展开系列与更新进度时使用短过渡。菜单与系列展开用 160ms，弹窗入场用 200ms。键盘输入模式即时更新，减少动态效果模式下浮层可用短淡入。 [浮层和动效样式](src-ui/src/styles/polish.css) · [样式变量](src-ui/assets/tokens.css)

## Shapes

按钮、输入框、列表行和菜单使用标准圆角（8px）。格式标签、紧凑按钮和菜单项使用小圆角（6px）。模态弹窗用较大圆角（12px），配合细边框识别浮层边界。线性图标使用共享 SVG，常用尺寸 16px，描边宽 1.5。 [共享控件样式](src-ui/src/styles/library.css) · [图标](src-ui/src/components/icons.tsx)

## Components

### Buttons

常规按钮用透明底与细边框，文字为中等字重。主要确认用主题蓝实底，危险确认用红色实底。图标按钮通常为 32px 方形，有明确的无障碍名称。禁用状态使用辅助文字色和下沉底色。

### Search and results

搜索框平时使用下沉底色，聚焦后切换为当前表面并出现蓝色边缘与双层焦点环。空输入显示快捷键提示，输入后提供清空。搜索框下一行显示范围、篇数、筛选和排序。筛选面板在按钮下方展开，生效的条件显示为可单独移除的标签。清空搜索时恢复开始搜索前的浏览排序。

浏览时，结果行依次显示标题、元信息和摘要。搜索时，把含高亮命中的摘要放到元信息前面。标题与摘要各最多展示两行。已打开的文章加浅蓝底和 2px 左边标记，移动键盘焦点时以单独的轮廓指示位置。格式标签使用紧凑文字与细边框。

### Source navigation and reading views

当前来源以浅蓝底、强调文字与当前位置语义呈现。来源行显示名称和篇数，可展开系列。同名来源补充路径提示，扫描中、排队中或不可用等状态按需显示。

阅读视图切换组使用下沉底座，选中项使用表面色和强调文字，左右方向键可切换可用视图。「本页目录」从工具条展开，按标题层级缩进并标记当前章节。跳转后目录保持打开，按 Esc 关闭并返回触发按钮。

### Dialogs and keyboard focus

弹窗有标题、关闭入口与可滚动内容区，有操作时在底部排列按钮。普通弹窗宽度上限为 480px，目录管理为 640px，两者均受窗口宽度 90% 约束。确认弹窗先聚焦取消，关闭后焦点回到打开前的控件。

**The Search Focus Rule.** 搜索框内按 ↓ 进入已选或首条结果，按 Enter 打开后焦点进入正文滚动区。正文中的 `n` 与 `Shift+N` 跳转命中，当前命中有独立轮廓。菜单内用 ↑ / ↓ 移动焦点，Esc 关闭并返回触发项。 [键盘分发](src-ui/src/shortcuts.ts) · [应用焦点](src-ui/src/App.tsx) · [浮层焦点](src-ui/src/components/dialog.tsx) · [菜单焦点](src-ui/src/components/menu.tsx)

## Do's and Don'ts

- **Do** 把来源、格式和命中数放在结果的元信息行，便于快速比较条目。
- **Do** 用选中底色与边标记区分已打开的文章，保留独立的键盘焦点反馈。
- **Do** 以 21px 正文验证标题、行内代码与窄窗换行。
- **Do** 在亮色和暗色分别核对搜索占位文字、辅助信息与焦点轮廓。
- **Do** 用正文真实内容验证搜索 → 结果 → 正文命中的键盘路径。

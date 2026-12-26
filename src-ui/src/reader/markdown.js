import { Marked } from "../../vendor/marked-18.0.14/marked.esm.js";
import { parseMarkdownSource } from "../../../shared/markdown-source.js";
import { resolveWikilink } from "./wiki.js";
const escape = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );
export function renderMarkdown(source, { item, items = [], links }) {
  const targets = links && new Map(links.map(link => [link.target, link]));
  const parsed = parseMarkdownSource(source),
    marked = new Marked({ gfm: true, breaks: true });
  marked.use({
    extensions: [
      {
        name: "wikilink",
        level: "inline",
        start: (value) => value.indexOf("[["),
        tokenizer(value) {
          const match = /^\[\[([^\]\n]+)\]\]/.exec(value);
          if (match) {
            const [target, label] = match[1].split("|");
            return {
              type: "wikilink",
              raw: match[0],
              target,
              label: label || target,
            };
          }
        },
        renderer(token) {
          const resolved = targets ? targets.get(token.target) : resolveWikilink(token.target, item, items);
          const id = resolved?.id || resolved?.item?.id;
          if (id) return `<a data-wikilink="${escape(id)}" href="#item-${encodeURIComponent(id)}">${escape(token.label)}</a>`;
          const ambiguous = resolved?.status === "ambiguous";
          const message = ambiguous ? "存在同名笔记，请补充目录路径" : "没有找到目标笔记";
          return `<span data-wikilink="${ambiguous ? "ambiguous" : "missing"}" title="${message}（${escape(token.target)}）">${escape(token.label)}</span>`;
        },
      },
    ],
  });
  return { html: marked.parse(parsed.body), source: parsed };
}

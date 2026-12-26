import { findRanges, parseQuery } from "../../../shared/text-search.js";
export function createFind({ article, query = "", onChange = () => {} }) {
  const nodes = [],
    walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) =>
        node.parentElement.closest("mark.reader-hit")
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT,
    });
  let text = "",
    previousBlock,
    node;
  while ((node = walker.nextNode())) {
    const block = node.parentElement.closest(
      "p,li,h1,h2,h3,h4,h5,h6,td,th,blockquote,pre",
    );
    if (previousBlock && previousBlock !== block) text += "\n";
    previousBlock = block;
    nodes.push({
      node,
      start: text.length,
      end: text.length + node.textContent.length,
    });
    text += node.textContent;
  }
  const ranges = findRanges(text, parseQuery(query).include),
    matches = ranges.map(() => []);
  let current = -1;
  // Text nodes and non-overlapping ranges are both in document order.
  // A range may continue across multiple inline elements.
  let cursor = 0;
  for (const value of nodes) {
    while (cursor < ranges.length && ranges[cursor][1] <= value.start) cursor++;
    const overlaps = [];
    for (let i = cursor; i < ranges.length && ranges[i][0] < value.end; i++) {
      const start = Math.max(ranges[i][0], value.start) - value.start;
      const end = Math.min(ranges[i][1], value.end) - value.start;
      if (end > start) overlaps.push({ start, end, index: i });
    }
    overlaps.reverse();
    for (const range of overlaps) {
      const selected = value.node.splitText(range.start);
      selected.splitText(range.end - range.start);
      const mark = document.createElement("mark");
      mark.className = "reader-hit";
      mark.textContent = selected.textContent;
      selected.replaceWith(mark);
      matches[range.index].push(mark);
    }
  }
  function next(direction = 1) {
    if (!matches.length) return 0;
    current = direction === 0 ? 0 :
      current < 0
        ? direction > 0
          ? 0
          : matches.length - 1
        : (current + direction + matches.length) % matches.length;
    matches.forEach((marks, index) =>
      marks.forEach((mark) =>
        mark.classList.toggle("current-hit", index === current),
      ),
    );
    matches[current][0]?.scrollIntoView({
      block: "center",
      behavior: direction === 0 || matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
    onChange(current + 1, matches.length);
    return current + 1;
  }
  function destroy() {
    const parents = new Set();
    matches.flat().forEach((mark) => {
      const parent = mark.parentNode;
      mark.replaceWith(document.createTextNode(mark.textContent));
      if (parent) parents.add(parent);
    });
    parents.forEach(parent => parent.normalize());
  }
  return {
    total: matches.length,
    get current() {
      return current + 1;
    },
    next,
    destroy,
  };
}

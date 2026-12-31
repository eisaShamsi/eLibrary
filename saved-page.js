import { parse, defaultTreeAdapter } from "parse5";
import { bookURL } from "./digital-record.js";

// Bound tree construction independently of the 30 MB file limit.
function parsePage(html) {
  let remaining = 250_000;
  let depth = 0;
  const treeAdapter = {
    ...defaultTreeAdapter,
    onItemPush() {
      if (++depth > 512) throw new Error("HTML nesting limit");
    },
    onItemPop() {
      depth--;
    },
  };
  for (const method of ["createElement", "createCommentNode"]) {
    treeAdapter[method] = (...args) => {
      if (--remaining < 0) throw new Error("HTML element/comment limit");
      return defaultTreeAdapter[method](...args);
    };
  }
  return parse(html, { treeAdapter });
}

// Traverse plain parse5 records only. Never attach imported nodes to the page.
function* walk(root) {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    yield node;
    if (
      !node.childNodes ||
      ["script", "style", "template"].includes(node.tagName)
    )
      continue;
    for (let i = node.childNodes.length - 1; i >= 0; i--)
      stack.push(node.childNodes[i]);
  }
}

function textOf(root) {
  let text = "";
  for (const node of walk(root)) {
    if (node.nodeName === "#text") text += node.value;
  }
  return text.trim();
}

export function savedPage(html) {
  const metadata = new Map();
  const fields = new Map();
  const blocks = [];
  let canonical;
  for (const node of walk(parsePage(html))) {
    if (!node.tagName) continue;
    const attr = (name) => node.attrs.find((a) => a.name === name)?.value;
    if (node.tagName === "meta") {
      const key = attr("property")?.startsWith("og:")
        ? attr("property").slice(3)
        : attr("name");
      if (key && !metadata.has(key)) metadata.set(key, attr("content"));
    } else if (
      node.tagName === "link" &&
      attr("rel")?.toLowerCase() === "canonical"
    ) {
      canonical ??= attr("href");
    } else if (
      node.tagName === "script" &&
      attr("type")?.trim().toLowerCase() === "application/ld+json"
    ) {
      blocks.push(node.childNodes.map((child) => child.value).join(""));
    }
    const prop = attr("itemprop");
    if (["author", "publisher", "isbn"].includes(prop) && !fields.has(prop))
      fields.set(prop, textOf(node));
    if (["h1", "title"].includes(node.tagName) && !fields.has(node.tagName))
      fields.set(node.tagName, textOf(node));
  }
  const meta = (key) => metadata.get(key);
  const url = bookURL(
    canonical ||
      meta("url") ||
      html.match(/<!-- saved from url=\(\d+\)(https:\/\/[^\s>]+)/i)?.[1],
  );
  const absolute = (v) => {
    try {
      return typeof v === "string" && v
        ? bookURL(new URL(v, url || undefined).href)
        : "";
    } catch {
      return "";
    }
  };
  const name = (value) =>
    [value]
      .flat()
      .map((v) =>
        typeof v === "string" ? v : typeof v?.name === "string" ? v.name : "",
      )
      .filter(Boolean)
      .join(", ");
  const books = [];
  for (const block of blocks) {
    try {
      const obj = JSON.parse(block);
      for (const b of [obj?.["@graph"] || obj].flat()) {
        if (!["Book", "Product", "EBook"].includes(b?.["@type"])) continue;
        const img = [b.image].flat()[0];
        books.push({
          title: name(b.name),
          author: name(b.author) || meta("author"),
          isbn: b.isbn || b.gtin13,
          publisher: name(b.publisher),
          year: String(b.datePublished || "").slice(0, 4),
          edition: b.bookEdition,
          pages: b.numberOfPages,
          cover: absolute(img?.url || img || meta("image")),
          url: absolute(b.url) || url,
        });
      }
    } catch {}
  }
  return books.length
    ? books
    : [
        {
          title: meta("title") || fields.get("h1") || fields.get("title"),
          author: meta("author") || fields.get("author"),
          publisher: fields.get("publisher"),
          isbn: fields.get("isbn"),
          cover: absolute(meta("image")),
          url,
        },
      ];
}

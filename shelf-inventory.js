import { catalogKey } from "./script-search.js";
import { duplicationIndex, isbnOf } from "./shelf-catalog.js";

export const states = {
  new: ["✓", "#6af2ae", "جديد|New"],
  owned: ["●", "#89d4ff", "مفهرس مسبقًا|Already catalogued"],
  repeat: ["≡", "#e4baff", "تكرارات محتملة|Possible duplicates"],
  review: ["?", "#ffd06b", "مراجعة|Review"],
};
export function clearReading(lines) {
  const first = lines[0];
  return (
    first?.confidence >= 65 &&
    !isbnOf(first.title) &&
    !!catalogKey(first.title) &&
    !lines
      .slice(1)
      .some(
        (l) =>
          l.confidence >= 65 &&
          !isbnOf(l.title) &&
          catalogKey(l.title) !== catalogKey(first.title),
      )
  );
}
// Keep the best observed spelling. Never synthesize a new title from fragments.
export function mergeReadings(first, next) {
  const best = new Map();
  for (const line of [...first, ...next]) {
    const k = catalogKey(line.title);
    if (!k) continue;
    const prior = best.get(k);
    if (!prior || line.confidence > prior.confidence) best.set(k, line);
  }
  return [...best.values()];
}

export function inventory(rows, base, skip) {
  const seen = duplicationIndex([]);
  return rows.map(({ book, checked, uncertain, reads = 1 }) => {
    const valid = !!catalogKey(book.title);
    const owned = base.has(book),
      repeat = seen.has(book);
    const state =
      !valid || uncertain
        ? "review"
        : repeat
          ? "repeat"
          : owned
            ? "owned"
            : "new";
    const included = valid && checked && !(skip && (owned || repeat));
    if (included) seen.remember(book);
    return { book, state, included, reads };
  });
}
export function inventoryPanel(host, t, library) {
  const heading = document.createElement("strong"),
    counts = document.createElement("div"),
    download = document.createElement("button");
  heading.textContent = t("جرد الرف|Shelf inventory");
  download.type = "button";
  download.textContent = "↓ " + heading.textContent + " · TXT";
  counts.className = "inventoryCounts";
  host.append(heading, counts, download);
  return (rows, place) => {
    host.hidden = !rows.length;
    if (host.hidden) {
      download.onclick = null;
      return;
    }
    const totals = [];
    counts.replaceChildren();
    for (const [state, [symbol, color, label]] of Object.entries(states)) {
      const count = rows.filter((r) => r.state === state).length;
      const line = t(label) + " · " + count;
      totals.push(line);
      const el = document.createElement("span");
      el.textContent = symbol + " " + line;
      el.style.borderInlineStart = "6px solid " + color;
      el.dataset.category = state;
      counts.append(el);
    }
    download.onclick = () => {
      const clean = (s) =>
        String(s || "").replace(/[\r\n\t\u202a-\u202e\u2066-\u2069]/g, " ");
      const report = [
        heading.textContent,
        clean(library),
        clean(place),
        new Date().toISOString(),
        ...totals,
        "",
        ...rows.map(({ book, state, included, reads }, i) =>
          [
            i + 1,
            t(states[state][2]),
            clean(book.title),
            clean(book.author),
            clean(book.isbn),
            included ? t("مضمّن|Included") : t("مستبعد|Excluded"),
            "×" + reads,
          ]
            .filter(Boolean)
            .join(" · "),
        ),
      ];
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob(["\uFEFF", report.join("\n")], {
          type: "text/plain;charset=utf-8",
        }),
      );
      a.download = "riwaq-inventory.txt";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    };
  };
}

import { review, broken } from "./research-review.js";
import { citations, documentFile } from "./scholar-citations.js";

const marker = /⟦([a-f0-9]{12})⟧/g;
const heading = "قائمة المراجع|Bibliography";
export function insertSource(field, card) {
  card.anchor ||= crypto.randomUUID().replaceAll("-", "").slice(0, 12);
  // Keep selected draft text intact. A repeated marker is another occurrence.
  const at = field.selectionEnd;
  field.setRangeText("⟦" + card.anchor + "⟧", at, at, "end");
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.focus();
}

export function compose(data, books, t) {
  const lookup = new Map(),
    cards = [];
  for (const ch of data.chapters)
    for (const s of ch.sections)
      for (const c of s.cards) if (c.anchor) lookup.set(c.anchor, c);
  for (const ch of data.chapters)
    for (const s of ch.sections)
      for (const [, anchor] of s.text.matchAll(marker)) {
        const card = lookup.get(anchor);
        cards.push(card ? { ...card } : { ref: "" });
      }
  const { cites, bibliography } = citations(cards, books, data.style);
  let count = 0,
    missing = 0;
  const lines = [[data.name, 38]];
  for (const ch of data.chapters) {
    if (!ch.sections.some((s) => s.text.trim())) continue;
    if (ch.title !== data.name) lines.push([ch.title, 32]);
    for (const s of ch.sections) {
      if (!s.text.trim()) continue;
      if (broken(s.text)) missing++;
      lines.push([s.title, 28]);
      lines.push([
        s.text.replace(marker, () => {
          const citation = cites.get(cards[count++]);
          if (citation) return citation;
          missing++;
          return "[" + t("غير متاح|Unavailable") + "]";
        }),
      ]);
    }
  }
  if (bibliography.length)
    lines.push([t(heading), 32], ...bibliography.map((line) => [line]));
  return { lines, missing };
}

export function liveDraft({
  navigator,
  root,
  el,
  button,
  t,
  books,
  data,
  download,
}) {
  const host = el(root, "details", null, { id: "liveDraft" });
  el(host, "summary", t("الكتابة الأكاديمية|Academic writing"));
  const output = el(host, "div", null, { id: "liveText", dir: "auto" });
  const audit =
    navigator &&
    button(
      host,
      "",
      () => {
        navigator.openAudit();
        root.parentNode
          .querySelector("#wsPanel")
          .scrollIntoView({ block: "start" });
      },
      "paperAudit",
    );
  const save = button(
    host,
    "Word · " + t("المسودة|Draft"),
    () => {
      const { lines, missing } = compose(data, books, t);
      if (!missing) download(documentFile(lines), "Riwaq-paper.docx");
    },
    "paperWord",
  );
  let timer;
  function draw() {
    if (!host.open || !host.isConnected) return;
    output.replaceChildren();
    save.disabled = true;
    try {
      const { lines, missing } = compose(data, books, t);
      if (audit)
        audit.textContent =
          t("مراجعة الاستشهادات|Citation review") +
          " · " +
          review(data, books, t).problems.length;
      for (const [line, size] of lines)
        if (line) el(output, size ? "h4" : "p", line, { dir: "auto" });
      if (missing) el(output, "b", t("غير متاح|Unavailable") + " · " + missing);
      save.disabled = !!missing || lines.length === 1;
    } catch {
      el(output, "b", t("غير متاح|Unavailable"));
    }
  }
  host.ontoggle = draw;
  return (open = false) => {
    if (open) host.open = true;
    clearTimeout(timer);
    save.disabled = true;
    if (host.open) timer = setTimeout(draw, 200);
  };
}

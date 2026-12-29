import { assess, risExport, extract } from "./critical-engine.js";
import { cached } from "./research.js";
import { propose } from "./planning-engine.js";
const heading = "المراجعة النقدية|Critical review",
  gaps = "فجوات محتملة|Possible gaps",
  diversity = "تنوّع المصادر|Source diversity",
  map = "خريطة المفاهيم|Concept map",
  agreement = "اتفاق محتمل|Possible agreement",
  clash = "تعارض محتمل|Possible disagreement",
  missing = "غير متاح|Unavailable",
  checked = "راجعت الأصل|Checked against original",
  draft = "مراجعة الأدبيات|Literature review",
  ideas = "أفكار وحجج مرشحة|Candidate ideas and arguments";
export async function critical({
  root,
  report,
  data,
  books,
  t,
  el,
  input,
  button,
  stance,
  analyse,
  edited,
  download,
  jump,
  add,
}) {
  const { citations, documentFile } = await import("./scholar-citations.js");
  if (!root.isConnected) return;
  const { groups, works, links, counts } = assess(data, books, analyse);
  const cards = groups.flatMap((g) => g.rows.map((r) => r.c));
  const { cites, bibliography } = citations(cards, books, data.style);
  const all = new Map();
  for (const g of groups)
    for (const c of g.s.cards)
      if (books.has(c.ref)) all.set(c.ref, books.get(c.ref));
  report.replaceChildren();
  const host = el(report, "div", null, { id: "critical" });
  const block = (id, label) => {
    const box = el(host, "section", null, { id });
    el(box, "h3", t(label));
    return box;
  };
  const intro = block("crBalance", heading);
  const summary = (label, values) =>
    el(intro, "p", t(label) + " · " + values.join(" · "));
  summary(diversity, [works.size + " / " + all.size, t(checked)]);
  for (const [label, k] of [
    ["سنة النشر|Year", "year"],
    ["بلد النشر|Publication country", "publicationCountry"],
    ["اللغة|Language", "language"],
    ["المؤلف|Author", "author"],
  ]) {
    const values = counts(k).map(
      ([name, n]) => (name || t(missing)) + " × " + n,
    );
    if (values.length) summary(label, values);
  }
  const perspectives = stance.map(
    (label, i) =>
      t(label) +
      " " +
      new Set(cards.filter((c) => c.position === i).map((c) => c.ref)).size,
  );
  summary("الاتفاق والاختلاف|Agreements and differences", perspectives);
  const overview = block("crGroups", gaps);
  const lines = [];
  const ref = (r) =>
    [r.book.author, r.book.title, r.c.locator].filter(Boolean).join(" · ");
  for (const { ch, s, ci, si, stats, rows, agree, clash: opposed } of groups) {
    const title = ci + 1 + "." + (si + 1) + " " + ch.title + " — " + s.title;
    const flags = [];
    if (agree) flags.push(t(agreement));
    if (opposed) flags.push(t(clash));
    if (stats.level < 2)
      flags.push(
        t(
          stats.level
            ? "مصدر واحد|Single source"
            : "بحاجة إلى دليل|Needs evidence",
        ),
      );
    if (stats.yes && !stats.no) flags.push(t(stance[2]) + " 0");
    if (stats.no && !stats.yes) flags.push(t(stance[1]) + " 0");
    if (rows.length < s.cards.length)
      flags.push(t("مراجعة|Review") + " " + (s.cards.length - rows.length));
    const row = el(overview, "div", null, { className: "crGroup" });
    button(row, title, () => jump(ci, si));
    el(row, "small", flags.join(" · "));
    lines.push(title, flags.join(" · "));
    if (agree || opposed) {
      const sides = [1, 2].map((pos) =>
        [
          ...new Set(
            rows
              .filter((r) => r.c.position === pos)
              .map((r) => r.book.author || r.book.title),
          ),
        ].join(" / "),
      );
      lines.push(
        sides
          .map((names, k) => (names ? t(stance[k + 1]) + " — " + names : ""))
          .filter(Boolean)
          .join(" ↔ "),
      );
    }
    for (const position of [1, 2, 0]) {
      const subset = rows.filter((r) => r.c.position === position);
      if (!subset.length) continue;
      el(row, "strong", t(stance[position]));
      const paragraphs = [];
      for (const r of subset) {
        button(row, ref(r), () => jump(ci, si, r.card));
        paragraphs.push("«" + r.c.quote + "» " + (cites.get(r.c) || ref(r)));
      }
      lines.push(t(stance[position]) + " — " + paragraphs.join("   "));
    }
    lines.push("");
  }
  const graph = block("crMap", map);
  if (!links.length) el(graph, "small", t("بحاجة إلى دليل|Needs evidence"));
  for (const [word, nodes] of links) {
    const branch = el(graph, "details");
    el(branch, "summary", word + " ↔ " + nodes.size);
    for (const r of nodes.values())
      button(branch, ref(r), () => jump(r.ci, r.si, r.card));
  }
  const search = block("crIdeas", ideas);
  const query = input(search, "الموضوع|Topic", data.topic || data.name);
  const target = input(search, "المبحث|Section", "", "select");
  groups.forEach((g, i) =>
    el(target, "option", g.s.title || g.ch.title, { value: i }),
  );
  const output = el(search, "div");
  button(
    search,
    t("بحث|Search") + " · " + t("النص المفهرس فقط|Indexed text only"),
    async () => {
      const value = query.value.trim();
      if (!value) return query.focus();
      output.replaceChildren();
      const progress = el(output, "small", "…", { role: "status" });
      const active = () => host.isConnected && host.closest("dialog").open;
      const result = await propose(
        value,
        books,
        cached,
        active,
        (n) => (progress.textContent = n + " / " + books.size),
      );
      if (!active() || !result) return;
      const hits = result.hits.filter((h) => h.page);
      progress.textContent =
        t("مفهرس|Indexed") + " " + result.indexed + " · " + hits.length;
      let index = 0;
      async function batch() {
        for (const h of hits.slice(index, index + 8)) {
          const file = await cached(h.b.digital);
          if (!active()) return;
          const page = file?.sections?.[h.page - 1];
          if (!page) continue;
          const locator =
            h.b.digital.format === "PDF" ? "الصفحة|Page" : "القسم|Section";
          const box = el(output, "section");
          el(
            box,
            "strong",
            h.b.title +
              " · " +
              t(locator) +
              " " +
              h.page +
              (h.ocr ? " · OCR" : ""),
          );
          for (const idea of extract(page, value)) {
            el(box, "blockquote", idea.text, { dir: "auto" });
            button(box, "＋ " + t("المصدر|Source"), () => {
              const g = groups[target.selectedIndex];
              add(g.ci, g.si, {
                ref: h.b.syncId,
                quote: idea.text,
                locator: String(h.page),
                hash: h.b.digital.hash,
                page: h.page,
                ocr: !!h.ocr,
                position: 0,
                checked: false,
                note: "",
              });
            });
          }
        }
        index += 8;
        if (index < hits.length) {
          const next = button(output, t("عرض المزيد|Show more"), () => {
            next.remove();
            return batch();
          });
        }
      }
      await batch();
    },
    "crExtract",
  );
  const writing = block("crWriting", draft);
  const generated = lines.join("\n");
  const edit = input(
    writing,
    "المسودة|Draft",
    data.review || generated,
    "textarea",
  );
  edit.oninput = () => {
    data.review = edit.value;
    edited();
  };
  button(
    writing,
    t("إنشاء مسودة على الجهاز|Generate draft on device"),
    () => {
      if (
        edit.value !== generated &&
        !confirm(t("استبدال المسودة المفتوحة؟|Replace the open draft?"))
      )
        return;
      edit.value = generated;
      edit.oninput();
    },
    "crRegenerate",
  );
  el(writing, "small", t("على هذا الجهاز فقط|On this device only"));
  button(
    writing,
    "Word ↓",
    () =>
      download(
        documentFile([
          [data.name, 38],
          [t(draft), 30],
          [edit.value],
          [t("المراجع|References"), 30],
          ...bibliography.map((b) => [b]),
        ]),
        "Riwaq-review.docx",
      ),
    "crDoc",
  );
  if (all.size)
    button(
      writing,
      "Zotero · " +
        t("تصدير المراجع RIS|Export references RIS") +
        " (" +
        all.size +
        ")",
      () =>
        download(
          new Blob([risExport([...all.values()])], {
            type: "application/x-research-info-systems",
          }),
          "Riwaq-Zotero.ris",
        ),
      "crZotero",
    );
  host.scrollIntoView({ block: "start" });
}

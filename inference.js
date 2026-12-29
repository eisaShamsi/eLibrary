import { extract } from "./critical-engine.js";
import { question } from "./semantic.js";
import { catalogKey } from "./script-search.js";

export const reasoning = "الاستدلال البحثي|Research analysis";
const stance = ["سياق|Context", "يؤيد|Supports", "يعارض|Challenges"];
const missing = "غير متاح|Unavailable";
const gap = "فجوات محتملة|Possible gaps";
const review = "مراجعة|Review";

// Only inspect books already linked to the project. Keep a bounded set of verbatim
// passages for each work and yield during long scans. No remote retrieval.
export async function collect(entries, topic, read, alive, progress) {
  const query = question(topic);
  const groups = new Map();
  for (const e of entries)
    if (e.book) {
      if (!groups.has(e.card.ref)) groups.set(e.card.ref, []);
      groups.get(e.card.ref).push(e);
    }
  const rows = [];
  let indexed = 0,
    done = 0,
    last = performance.now();
  for (const group of groups.values()) {
    if (!alive()) return;
    const first = group[0],
      d = first.book.digital;
    const file = d?.hash && (await read(d));
    const best = [];
    if (file?.sections?.length) {
      indexed++;
      const ocr = new Set(file.ocr);
      for (const [i, text] of file.sections.entries()) {
        if (performance.now() - last > 32) {
          progress(done, groups.size);
          await new Promise((r) => setTimeout(r, 0));
          last = performance.now();
        }
        if (!alive()) return;
        if (!text) continue;
        for (const part of extract(text, topic, 2, query)) {
          if (
            group.some(
              (e) =>
                e.card.hash === d.hash &&
                e.card.page === i + 1 &&
                e.card.quote.includes(part.text),
            )
          )
            continue;
          best.push({
            ...part,
            e: first,
            page: i + 1,
            ocr: ocr.has(i + 1),
            indexed: true,
          });
        }
        if (best.length > 3) {
          best.sort((a, b) => b.score - a.score);
          best.length = 3;
        }
      }
    }
    for (const e of group) {
      const c = e.card;
      if (!c.quote.trim() || (c.hash && d?.hash && c.hash !== d.hash)) continue;
      for (const part of extract(c.quote, topic, 1, query))
        rows.push({ ...part, e, page: c.locator, ocr: c.ocr });
    }
    rows.push(...best);
    done++;
    if (performance.now() - last > 32) {
      progress(done, groups.size);
      await new Promise((r) => setTimeout(r, 0));
      last = performance.now();
    }
  }
  return {
    rows: rows.sort((a, b) => b.score - a.score),
    indexed,
    size: groups.size,
  };
}

// Literal parallel statements are review prompts only. Never infer a position
// from a shared topic or silently add a passage to the verified summary.
export function parallels(rows) {
  const seen = new Map(),
    links = [];
  for (const row of rows) {
    const tokens = catalogKey(row.text).match(/[\p{L}\p{M}\p{N}]+/gu) || [];
    const words = tokens.filter(
      (w) =>
        !/^(?:لا|لم|ليس|لن|not|never|nicht|no|pas|nao|non|не|نمی|نہیں|नहीं|tidak|hindi|khong)$/iu.test(
          w,
        ),
    );
    if (words.length < 4 || tokens.length - words.length > 1) continue;
    const key = words.join(" "),
      neg = words.length !== tokens.length;
    const previous = seen.get(key);
    if (!previous) {
      seen.set(key, { row, neg });
      continue;
    }
    if (previous.row.e.card.ref === row.e.card.ref) continue;
    links.push({
      first: previous.row,
      second: row,
      opposite: previous.neg !== neg,
    });
    if (links.length >= 10) break;
  }
  return links;
}
export function infer(rows, verified) {
  const accepted = rows.filter(
    (r) => !r.indexed && verified.has(r.e.card) && r.e.card.position,
  );
  const authors = new Set(),
    works = new Set(),
    languages = new Set();
  let agree = false,
    clash = false;
  const buckets = new Map();
  for (const { e, keys } of accepted) {
    works.add(e.card.ref);
    if (e.book.language) languages.add(e.book.language);
    const author = catalogKey(e.book.author || "");
    if (!author) continue;
    authors.add(author);
    // Positions are meaningful only for the same claim and a shared concept.
    if (!buckets.has(e.s)) buckets.set(e.s, new Map());
    const claims = buckets.get(e.s);
    for (const key of keys) {
      if (!claims.has(key)) claims.set(key, [null, new Set(), new Set()]);
      const sides = claims.get(key),
        p = e.card.position;
      sides[p].add(author);
      agree ||= sides[p].size > 1;
      clash ||=
        sides[3 - p].size > 1 ||
        (sides[3 - p].size === 1 && !sides[3 - p].has(author));
    }
  }
  return {
    accepted,
    agree,
    clash,
    authors: authors.size,
    works: works.size,
    languages: languages.size,
  };
}

export function analysisPanel({
  view,
  entries,
  books,
  current,
  analyse,
  t,
  button,
  el,
  go,
  read,
  add,
  stage,
}) {
  const s = current();
  const verified = new Set();
  for (const section of new Set(entries.map((e) => e.s)))
    for (const c of analyse(section, books).verified) verified.add(c);
  const form = el(view, "form", null, { className: "raForm" });
  const field = el(form, "input", null, {
    id: "raTopic",
    dir: "auto",
    value: s.title,
    maxLength: 300,
  });
  field.setAttribute("aria-label", t("الفكرة|Claim"));
  const start = el(
    form,
    "button",
    t("تحليل دلالي على الجهاز|Analyze meaning locally"),
    { type: "submit", id: "raStart" },
  );
  const status = el(view, "small", null, { role: "status" });
  const output = el(view, "div", null, { id: "raResults" });
  let run = 0;
  const stop = button(form, t("إلغاء التحليل|Cancel analysis"), () => {
    run++;
    start.disabled = false;
    stop.hidden = true;
    status.textContent = "";
  });
  stop.hidden = true;
  field.oninput = () => {
    stop.click();
    output.replaceChildren();
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    const topic = field.value.trim(),
      id = ++run;
    const alive = () => output.isConnected && id === run;
    output.replaceChildren();
    if (!topic || !question(topic).keys.length) {
      status.textContent = t("لا نتائج|No results");
      return;
    }
    start.disabled = true;
    stop.hidden = false;
    status.textContent = "…";
    try {
      const found = await collect(entries, topic, read, alive, (i, n) => {
        if (alive()) status.textContent = i + " / " + n;
      });
      if (!alive() || !found) return;
      status.textContent =
        t("مفهرس|Indexed") +
        " " +
        found.indexed +
        " / " +
        found.size +
        " · " +
        t("اقتباس|Quotation") +
        " " +
        found.rows.length;
      const keys = [...new Set(found.rows.flatMap((r) => r.keys))];
      const graph = el(output, "div", null, { className: "raGraph" });
      const result = el(output, "div", null, { id: "raDetail" });
      function draw(key) {
        graph.replaceChildren();
        result.replaceChildren();
        const rows = found.rows.filter((r) => !key || r.keys.includes(key));
        const stats = infer(rows, verified);
        const hub = button(graph, topic, () => draw(null), "raHub");
        hub.setAttribute("aria-pressed", String(!key));
        const nodes = el(graph, "div", null, { className: "raNodes" });
        for (const k of keys) {
          const b = button(
            nodes,
            k +
              " · " +
              new Set(
                found.rows
                  .filter((r) => r.keys.includes(k))
                  .map((r) => r.e.card.ref),
              ).size,
            () => {
              draw(k);
              graph.querySelector(".raNodes [aria-pressed=true]")?.focus();
            },
          );
          b.setAttribute("aria-pressed", String(k === key));
        }
        const metrics = el(result, "div", null, { className: "raMetrics" });
        for (const [name, n] of [
          ["راجعت الأصل|Checked against original", stats.accepted.length],
          ["المراجع|References", stats.works],
          ["المؤلف|Author", stats.authors],
          ["اللغة|Language", stats.languages],
        ]) {
          const tile = el(metrics, "div");
          el(tile, "b", String(n));
          el(tile, "small", t(name));
        }
        const signals = [];
        if (stats.agree) signals.push(t("اتفاق محتمل|Possible agreement"));
        if (stats.clash) signals.push(t("تعارض محتمل|Possible disagreement"));
        if (stats.authors < 2)
          signals.push(
            t(
              stats.authors
                ? "مصدر واحد|Single source"
                : "بحاجة إلى دليل|Needs evidence",
            ),
          );
        el(result, "strong", signals.join(" · ") || t(review));
        const gaps = question(topic).keys.filter(
          (k) =>
            !stats.accepted.some((r) => r.keys.includes(k)) &&
            (!key || key === k),
        );
        const questions = el(result, "section", null, {
          className: "raQuestions",
        });
        el(questions, "b", t(gap));
        const targets = gaps.length ? gaps.slice(0, 4) : [key || topic];
        for (const term of targets)
          el(
            questions,
            "p",
            t(
              stats.clash && !gaps.length
                ? "ما سبب اختلاف المصادر حول|Why do sources differ on"
                : "ما الدليل المستقل على|What independent evidence supports",
            ) +
              " «" +
              term +
              "»" +
              (document.dir === "rtl" ? "؟" : "?"),
            { dir: "auto" },
          );
        if (!rows.length) el(result, "p", t("لا نتائج|No results"));
        const cite = (r) =>
          [
            r.e.book.title,
            r.e.book.author,
            r.page &&
              (
                (r.indexed
                  ? r.e.book.digital.format === "PDF"
                    ? t("الصفحة|Page")
                    : t("المبحث|Section")
                  : "") +
                " " +
                r.page
              ).trim(),
            r.ocr ? "OCR" : "",
          ]
            .filter(Boolean)
            .join(" · ");
        for (const pair of parallels(rows)) {
          const box = el(result, "details");
          el(
            box,
            "summary",
            t(review) +
              " · " +
              t(
                pair.opposite
                  ? "تعارض محتمل|Possible disagreement"
                  : "اتفاق محتمل|Possible agreement",
              ),
          );
          for (const r of [pair.first, pair.second]) {
            el(box, "b", cite(r), { dir: "auto" });
            el(box, "blockquote", r.text, { dir: "auto" });
          }
        }
        const summary = el(result, "details", null, { id: "raBrief" });
        el(
          summary,
          "summary",
          t("خلاصة البحث|Research brief") + " · " + Math.min(12, stats.works),
        );
        el(
          summary,
          "small",
          t(
            "مقتطفات من المصادر المتاحة. راجع الأصل قبل الاستشهاد.|Excerpts from available sources. Check originals before citing.",
          ),
        );
        const unique = new Map();
        for (const r of stats.accepted)
          if (!unique.has(r.e.card.ref)) unique.set(r.e.card.ref, r);
        const sources = [...unique.values()].slice(0, 12);
        for (const r of sources)
          button(
            summary,
            t(stance[r.e.card.position]) +
              " · " +
              cite(r) +
              " — «" +
              r.text +
              "»",
            () => go(r.e),
          );
        if (new Set(sources.map((r) => r.e.card.ref)).size >= 2)
          button(
            summary,
            t("المسودة|Draft") + " ← " + t("خلاصة البحث|Research brief"),
            () =>
              stage(
                sources.map((r) => ({
                  card: r.e.card,
                  text: t(stance[r.e.card.position]) + " · «" + r.text + "»",
                })),
              ),
            "raStage",
          );
        let cursor = 0;
        const list = el(result, "div", null, { className: "raList" });
        const more = button(result, t("عرض المزيد|Show more"), next);
        function next() {
          for (const r of rows.slice(cursor, cursor + 10)) {
            const item = el(list, "section", null, { className: "raItem" });
            el(item, "b", cite(r), { dir: "auto" });
            el(
              item,
              "small",
              r.keys.join(" · ") +
                " — " +
                t(
                  r.indexed
                    ? "مفهرس|Indexed"
                    : verified.has(r.e.card)
                      ? stance[r.e.card.position]
                      : review,
                ),
            );
            el(item, "blockquote", r.text, { dir: "auto" });
            if (r.indexed) {
              const details = el(item, "details");
              el(details, "summary", t("الأصل|Original"));
              details.ontoggle = async () => {
                if (details.open && !details.querySelector("p")) {
                  const file = await read(r.e.book.digital);
                  if (details.isConnected)
                    el(
                      details,
                      "p",
                      file?.sections?.[r.page - 1] || t(missing),
                      { dir: "auto" },
                    );
                }
              };
              button(
                item,
                "＋ " + t("اقتباس|Quotation") + " · " + s.title,
                () =>
                  add({
                    ref: r.e.card.ref,
                    quote: r.text,
                    locator: String(r.page),
                    page: r.page,
                    hash: r.e.book.digital.hash,
                    ocr: r.ocr,
                    position: 0,
                    note: "",
                    checked: false,
                  }),
              );
            } else
              button(item, t("الفكرة|Claim") + " · " + r.e.s.title, () =>
                go(r.e),
              );
          }
          cursor += 10;
          more.hidden = cursor >= rows.length;
        }
        next();
      }
      draw(null);
    } catch (err) {
      if (alive()) status.textContent = t(missing);
    } finally {
      if (alive()) {
        stop.hidden = true;
        start.disabled = false;
      }
    }
  };
}

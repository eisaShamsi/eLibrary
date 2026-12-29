import { propose, complements } from "./planning-engine.js";
import { catalogKey } from "./script-search.js";
import { cached } from "./research.js";
import { addPlan } from "./roadmap-store.js";
import { readingMap } from "./reading-map.js";

const levels = [
  "مدخل|Introduction",
  "متوسط|Intermediate",
  "متقدم|Advanced",
  "دراسات متخصصة|Specialist studies",
];
const title = "خريطة قراءة ذكية|Smart reading map";
const gaps = "فجوات محتملة|Possible gaps";

// The level is a reviewable heuristic, never a change to catalog metadata.
export function classify(hits, related) {
  const counts = new Map();
  for (const { b } of hits) {
    const series = catalogKey(b.series);
    if (series) counts.set(series, (counts.get(series) || 0) + 1);
  }
  const terms = related.filter((term) => term.hits < hits.length);
  return hits
    .map((h) => {
      const { b } = h;
      const specialist = [
        "thesis",
        "paper-conference",
        "article-journal",
        "patent",
        "standard",
      ].includes(b["extra:RIWAQ CSL type"]);
      const level = specialist ? 3 : h.stage === 2 ? 2 : h.stage;
      const key = catalogKey(b.title);
      const branch =
        counts.get(catalogKey(b.series)) > 1
          ? b.series
          : terms.find((term) => key.includes(catalogKey(term.name)))?.name;
      return { h, level, branch: (branch || "").trim().slice(0, 120) };
    })
    .sort((a, b) => a.level - b.level);
}

export function smartMap(ctx) {
  const { root, el, t, button, input, home, books, create, entry, library } =
    ctx;
  const form = el(root, "section", null, { id: "smartForm" });
  button(form, "↩ " + t("مسارات القراءة|Reading roadmaps"), home);
  el(form, "h3", t(title));
  const topic = input(form, "الموضوع|Topic");
  topic.id = "mapTopic";
  const status = el(
    form,
    "small",
    t("المكتبة الحالية|Current library") + " · " + books.size,
    { role: "status" },
  );
  const output = el(root, "div", null, { id: "smartResults" });
  const alive = () => root.isConnected && root.closest("dialog").open;
  topic.oninput = () => {
    output.replaceChildren();
    status.textContent = "";
  };
  const find = button(
    form,
    t("بحث|Search"),
    async () => {
      const value = topic.value.trim();
      if (!value) return topic.focus();
      topic.disabled = true;
      output.replaceChildren();
      let data;
      try {
        data = await propose(
          value,
          books,
          cached,
          alive,
          (n) => (status.textContent = n + " / " + books.size),
        );
      } finally {
        topic.disabled = false;
      }
      if (!data || !alive()) return;
      const rows = classify(data.hits, data.related);
      status.textContent = rows.length
        ? t("مراجعة|Review") + " · " + rows.length
        : t("لا نتائج|No results");
      const suggestions = new Set();
      const summary = el(output, "section", null, { id: "smartSummary" });
      const missing = [
        ...data.missing,
        ...levels.filter((_, i) => !rows.some((row) => row.level === i)).map(t),
      ];
      if (missing.length)
        el(summary, "strong", t(gaps) + " · " + missing.join(" · "));
      const remote = el(summary, "details");
      el(
        remote,
        "summary",
        t("بحث على الإنترنت|Search online") + " · Open Library ↗",
      );
      const search = input(remote, "بحث|Search", value);
      const results = el(remote, "div", null, { role: "status" });
      search.oninput = () => {
        suggestions.clear();
        results.replaceChildren();
      };
      button(
        remote,
        t("بحث على الإنترنت|Search online"),
        async () => {
          const term = search.value.trim();
          if (!term) return;
          suggestions.clear();
          results.textContent = "…";
          try {
            const url = new URL("https://openlibrary.org/search.json");
            url.search = new URLSearchParams({
              q: term,
              fields: "key,title,author_name,first_publish_year,isbn",
              limit: "15",
            });
            const res = await fetch(url, {
              credentials: "omit",
              referrerPolicy: "no-referrer",
              signal: AbortSignal.timeout(12000),
            });
            const { docs } = await res.json();
            if (!res.ok || !Array.isArray(docs)) throw Error();
            if (!remote.isConnected || term !== search.value.trim()) return;
            const choices = complements(docs, books);
            results.textContent = choices.length
              ? t(gaps)
              : t("لا نتائج|No results");
            for (const d of choices) {
              const text = [d.title, d.author_name?.[0]]
                .filter(Boolean)
                .join(" · ")
                .slice(0, 500);
              const line = el(results, "label", text, {
                className: "gapChoice",
              });
              const check = el(line, "input", null, { type: "checkbox" });
              check.onchange = () =>
                check.checked
                  ? suggestions.add(text)
                  : suggestions.delete(text);
            }
          } catch {
            results.textContent = t("المصادر غير متاحة|Sources unavailable");
          }
        },
        "mapOnline",
      );
      if (!rows.length) return;
      const review = el(output, "div", null, { id: "smartReview" });
      let shown = 0;
      const choices = [];
      function more() {
        for (const { h, level, branch } of rows.slice(shown, shown + 20)) {
          const card = el(review, "section");
          const label = el(card, "label", h.b.title, {
            className: "smartTitle",
          });
          const check = el(label, "input", null, {
            type: "checkbox",
            checked: shown++ < 12,
          });
          const fields = el(card, "div", null, { className: "pair" });
          const stage = input(fields, "المرحلة|Stage", "", "select");
          levels.forEach((x, i) => el(stage, "option", t(x), { value: i }));
          stage.selectedIndex = level;
          const lane = input(
            fields,
            "فرع|Branch",
            level === 1 || level === 2 ? branch : "",
          );
          lane.maxLength = 120;
          const proof = el(card, "details");
          el(
            proof,
            "summary",
            h.keys.join(" · ") +
              (h.page ? " · " + h.page : "") +
              (h.ocr ? " · OCR" : ""),
          );
          el(proof, "p", h.snippet, { dir: "auto" });
          check.onchange = count;
          choices.push({ h, stage, lane, check });
        }
        load.hidden = shown >= rows.length;
        count();
      }
      const load = button(output, t("عرض المزيد|Show more"), more);
      const save = button(
        summary,
        "",
        async () => {
          const items = choices
            .filter((x) => x.check.checked)
            .sort((a, b) => a.stage.selectedIndex - b.stage.selectedIndex)
            .map(({ h, stage, lane }) => {
              const item = entry(h.b.syncId);
              item.section = t(levels[stage.selectedIndex]);
              if (lane.value.trim()) item.route = "/" + lane.value.trim();
              else if (stage.selectedIndex >= 2) item.route = "+";
              if (h.page)
                item.locator =
                  t(
                    h.b.digital?.format === "PDF"
                      ? "الصفحة|Page"
                      : "القسم|Section",
                  ) +
                  " " +
                  h.page;
              return item;
            });
          if (!items.length) return;
          const plan = create(library, value, 0, value, items);
          if (suggestions.size) plan.suggestions = [...suggestions];
          await addPlan(plan);
          if (!alive()) return;
          root.replaceChildren(root.firstElementChild);
          readingMap({ ...ctx, plan });
        },
        "smartSave",
      );
      function count() {
        const n = choices.filter((x) => x.check.checked).length;
        save.textContent =
          t("حفظ|Save") +
          " · " +
          t("خريطة القراءة|Reading map") +
          " (" +
          n +
          ")";
        save.disabled = !n;
      }
      more();
    },
    "smartFind",
  );
  topic.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      find.click();
    }
  };
}

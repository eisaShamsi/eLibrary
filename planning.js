import { propose, complements } from "./planning-engine.js";
import { cached } from "./research.js";
import {
  addPlan,
  planSnapshot,
  validatePlans,
  mergePlans,
  notify,
} from "./roadmap-store.js";
const stages = [
  "مدخل|Introduction",
  "تطبيقات|Applications",
  "دراسات متخصصة|Specialist studies",
];
const names = {
  title: "العنوان|Title",
  author: "المؤلف|Author",
  series: "السلسلة|Series",
  contents: "المحتويات|Contents",
};
const gaps = "فجوات محتملة|Possible gaps";
const smart = "تخطيط ذكي|Smart planning";
const restore = "استعادة|Restore";
const backupTitle = "نسخة مشفّرة للمسارات|Encrypted roadmap backup";
const heading = "مسارات القراءة|Reading roadmaps";
const review = "مراجعة|Review";
const choose = "إنشاء نسخة|Create a copy";
export function reference(b, style) {
  const title = b.title || "",
    year = b.year || "n.d.",
    author = b.author,
    edition = b.edition;
  const join = (...s) =>
    s
      .filter(Boolean)
      .map((v) => String(v).replace(/\.$/, ""))
      .join(". ") + ".";
  if (style === "APA")
    return join(
      author || title,
      "(" + year + ")",
      [author && title, edition && "(" + edition + ")"]
        .filter(Boolean)
        .join(" "),
      b.publisher,
    );
  if (style === "Chicago")
    return join(
      author,
      title,
      edition,
      [b.publisher, year].filter(Boolean).join(", "),
    );
  return join(
    author,
    [title, edition, b.publisher, b.year].filter(Boolean).join(", "),
  );
}
export function planner({
  root,
  t,
  el,
  button,
  input,
  books,
  plan,
  entry,
  show,
  download,
}) {
  const top = el(root, "section", null, { id: "rmRequest" });
  button(top, "↩ " + plan.name, () => show(plan));
  const topic = input(top, "الموضوع|Topic", plan.topic || plan.name);
  topic.id = "rmQuestion";
  const status = el(top, "small", "", { role: "status" });
  const output = el(root, "div", null, { id: "rmOutput" });
  const alive = () => root.isConnected && root.closest("dialog").open;
  button(
    top,
    t(smart),
    async () => {
      const value = topic.value.trim();
      if (!value) return topic.focus();
      output.replaceChildren();
      topic.disabled = true;
      const tick = (n) => (status.textContent = n + " / " + books.size);
      tick(0);
      try {
        const data = await propose(value, books, cached, alive, tick);
        if (!data || !alive()) return;
        const { hits, keys, missing, related, indexed } = data;
        status.textContent =
          t("المكتبة الحالية|Current library") +
          " · " +
          books.size +
          " · " +
          t("مفهرس|Indexed") +
          " " +
          indexed;
        const summary = el(output, "section", null, { id: "rmOutline" });
        el(summary, "strong", t("الموضوع|Topic") + " · " + keys.join(" · "));
        if (related.length)
          el(
            summary,
            "small",
            t("كلمات ذات صلة|Related terms") +
              " · " +
              related.map((r) => r.name).join(" · "),
          );
        const outlines = stages.map((stage, i) => {
          const group = hits.filter((h) => h.stage === i);
          const subtopic = related.find((r) =>
            group.some((h) => h.b.title?.includes(r.name)),
          )?.name;
          return input(
            summary,
            i + 1 + ". " + t(stage) + " (" + group.length + ")",
            t(stage) + " — " + (subtopic || value),
          );
        });
        const absent = stages
          .filter((_, i) => !hits.some((h) => h.stage === i))
          .map(t);
        if (absent.length || missing.length) {
          el(
            summary,
            "strong",
            t(gaps) + " · " + [...missing, ...absent].join(" · "),
          );
          const lookup = input(
            summary,
            "بحث|Search",
            [value, absent[0] || ""].join(" ").trim(),
          );
          const answers = el(summary, "div", null, {
            id: "rmExternal",
            role: "status",
          });
          lookup.oninput = () => answers.replaceChildren();
          button(
            summary,
            t("بحث على الإنترنت|Search online") + " · Open Library ↗",
            async () => {
              const term = lookup.value.trim();
              if (!term) return lookup.focus();
              const url = new URL("https://openlibrary.org/search.json");
              url.search = new URLSearchParams({
                q: term,
                fields: "key,title,author_name,first_publish_year,isbn",
                limit: "15",
              });
              answers.textContent = "…";
              try {
                const response = await fetch(url, {
                  credentials: "omit",
                  referrerPolicy: "no-referrer",
                  signal: AbortSignal.timeout(12000),
                });
                if (!response.ok) throw Error();
                const data = await response.json();
                if (!alive() || term !== lookup.value.trim()) return;
                answers.replaceChildren();
                const suggestions = complements(data.docs, books);
                el(answers, "small", "Open Library · " + suggestions.length);
                for (const doc of suggestions) {
                  const line = el(answers, "p");
                  el(
                    line,
                    "a",
                    [doc.title, doc.author_name?.[0], doc.first_publish_year]
                      .filter(Boolean)
                      .join(" · "),
                    {
                      target: "_blank",
                      rel: "noopener noreferrer",
                      href: "https://openlibrary.org" + doc.key,
                      dir: "auto",
                    },
                  );
                }
              } catch {
                if (term !== lookup.value.trim()) return;
                answers.replaceChildren();
                el(
                  answers,
                  "a",
                  t("المصادر غير متاحة|Sources unavailable") +
                    " · Open Library ↗",
                  {
                    target: "_blank",
                    rel: "noopener noreferrer",
                    href:
                      "https://openlibrary.org/search?q=" +
                      encodeURIComponent(term),
                  },
                );
              }
            },
            "rmLookup",
          );
        }
        if (!hits.length) return;
        const controls = el(output, "section", null, { id: "rmSelection" });
        const existing = new Map(plan.items.map((i) => [i.ref, i]));
        const selected = new Map();
        const count = el(controls, "strong", "", { role: "status" });
        const style = input(controls, "المراجع|References", "", "select");
        for (const option of ["APA", "Chicago", "MLA"])
          el(style, "option", option);
        const preview = el(controls, "small", "");
        const active = () =>
          hits
            .filter((h) => selected.has(h))
            .sort((a, b) => selected.get(a) - selected.get(b));
        const refresh = () => {
          const rows = active();
          count.textContent =
            t(review) + " · " + rows.length + " / " + hits.length;
          preview.textContent = rows.length
            ? reference(rows[0].b, style.value)
            : "";
          save.disabled = exportBtn.disabled = !rows.length;
        };
        const exportBtn = button(
          controls,
          t("تنزيل المراجع المحددة|Download selected references"),
          () =>
            download(
              active()
                .map((h) => reference(h.b, style.value))
                .join("\n\n"),
              "txt",
            ),
          "rmCite",
        );
        const save = button(
          controls,
          t(choose),
          async () => {
            const items = active().map((h) => {
              const item = {
                ...(existing.get(h.b.syncId) || entry(h.b.syncId)),
              };
              item.section = outlines[selected.get(h)].value;
              if (h.page && !item.locator)
                item.locator =
                  (h.b.digital.format === "PDF"
                    ? t("الصفحة|Page")
                    : t("القسم|Section")) +
                  " " +
                  h.page;
              return item;
            });
            const next = {
              ...plan,
              topic: value,
              name: plan.name + " · " + t(smart),
              version: 1,
              id: crypto.randomUUID(),
              items,
            };
            await addPlan(next);
            if (alive()) show(next);
          },
          "rmApply",
        );
        style.onchange = refresh;
        let shown = 0;
        function more() {
          for (const h of hits.slice(shown, shown + 15)) {
            const card = el(output, "section", null, {
              className: "rmEvidence",
            });
            const label = el(
              card,
              "label",
              [h.b.title, h.b.author, h.b.year].filter(Boolean).join(" · "),
            );
            const check = el(label, "input", null, { type: "checkbox" });
            const section = input(card, "الفصل|Chapter", "", "select");
            stages.forEach((s, i) => el(section, "option", t(s), { value: i }));
            section.selectedIndex = h.stage;
            check.onchange = section.onchange = () => {
              if (check.checked) selected.set(h, section.selectedIndex);
              else selected.delete(h);
              refresh();
            };
            const source = h.page
              ? t(
                  h.b.digital.format === "PDF"
                    ? "الصفحة|Page"
                    : "القسم|Section",
                ) +
                " " +
                h.page +
                (h.ocr ? " · OCR" : "")
              : t(names[h.field]);
            el(
              card,
              "small",
              source +
                " · " +
                h.coverage +
                " / " +
                keys.length +
                " · " +
                h.keys.join(" · "),
            );
            el(card, "blockquote", h.snippet, { dir: "auto" });
          }
          shown += 15;
          if (shown < hits.length) {
            const next = button(output, t("عرض المزيد|Show more"), () => {
              next.remove();
              more();
            });
          }
        }
        more();
        refresh();
      } finally {
        topic.disabled = false;
      }
    },
    "rmAnalyze",
  );
}
export function backup({ root, t, el, button, input, home }) {
  button(root, t(heading), home);
  const box = el(root, "section", null, { id: "rmArchive" });
  el(box, "strong", t(backupTitle) + " · " + t("كل مكتباتي|All libraries"));
  const pass = input(
    box,
    "كلمة مرور من 12 محرفاً على الأقل|Password of at least 12 characters",
  );
  pass.type = "password";
  pass.autocomplete = "new-password";
  const format = "riwaq-plans-1",
    limit = 64 * 1024 ** 2;
  const alive = () => root.isConnected && root.closest("dialog").open;
  let preview;
  const status = el(box, "small", "", { role: "status" });
  const run = (fn) => async () => {
    if (pass.value.length < 12) {
      pass.focus();
      status.textContent = pass.parentNode.textContent;
      return;
    }
    const fields = [...box.querySelectorAll("input,button")];
    fields.forEach((f) => (f.disabled = true));
    try {
      await fn();
    } catch {
      reset();
      status.textContent = t(
        "تحقق من الملف وكلمة المرور|Check file and password",
      );
    } finally {
      fields.forEach((f) => (f.disabled = false));
    }
  };
  button(
    box,
    t("تنزيل النسخة المشفّرة|Download encrypted backup"),
    run(async () => {
      reset();
      const { seal } = await import("./archive.js");
      const blob = await seal(
        { format, plans: await planSnapshot() },
        pass.value,
      );
      if (!alive()) return;
      if (blob.size > limit) throw Error("size");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "Riwaq-roadmaps.riwaq";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      pass.value = "";
    }),
    "rmDownload",
  );
  const file = input(box, restore);
  file.type = "file";
  file.accept = ".riwaq";
  function reset() {
    preview = null;
    apply.hidden = true;
    status.textContent = "";
  }
  box.oninput = reset;
  button(
    box,
    t("معاينة النسخة|Preview backup"),
    run(async () => {
      reset();
      const { unseal } = await import("./archive.js");
      if (!file.files[0] || file.files[0].size > limit) throw Error("file");
      const data = await unseal(file.files[0], pass.value);
      if (!alive()) return;
      if (data.format !== format) throw Error("format");
      preview = validatePlans(data.plans);
      status.textContent =
        preview.length +
        " · " +
        preview
          .slice(0, 3)
          .map((p) => p.name)
          .join(" · ");
      apply.hidden = !preview.length;
    }),
    "rmPreview",
  );
  const apply = button(
    box,
    t(restore) + " · " + t(choose),
    run(async () => {
      const count = await mergePlans(preview, alive, true);
      reset();
      pass.value = "";
      if (count) notify();
      status.textContent = "✓ " + count;
    }),
    "rmRestore",
  );
  apply.hidden = true;
  root.closest("dialog").addEventListener(
    "close",
    () => {
      pass.value = "";
      preview = null;
    },
    { once: true },
  );
}

import { question, evidence, contextTerms } from "./semantic.js";
import { fields } from "./formats.js";
import { bookLibrary } from "./title.js";
import { cached, verified, citation } from "./research.js";
import { excerpt } from "./passages.js";
import { readBook } from "./reading-view.js";
import { countText } from "./regional.js";
import "./assistant.css";
const node = (tag, text = "", cls = "") => {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  return el;
};
function button(label, click) {
  const b = node("button", label);
  b.type = "button";
  b.onclick = click;
  return b;
}
export function assistant({
  panel,
  t,
  all,
  libraryLabel,
  openCopy,
  discover,
  insights,
}) {
  panel("اسأل رِواق|Ask Riwaq", '<section id="riwaqAsk"></section>');
  const root = document.querySelector("#riwaqAsk"),
    dialog = root.closest("dialog");
  const form = node("form"),
    input = node("input"),
    scope = node("select"),
    options = node("details"),
    semantic = node("input"),
    extra = node("input"),
    unread = node("input"),
    onlyPages = node("input"),
    status = node("p"),
    out = node("div"),
    related = node("small"),
    tray = node("div", "", "askTray");
  const label = (text, control) => {
    const l = node("label", text);
    l.append(control);
    return l;
  };
  const example = t(
    "ما الكتب التي أملكها عن تاريخ الأندلس؟|Which books do I have about the history of Andalusia?",
  );
  input.placeholder = example;
  input.id = "askText";
  input.maxLength = 220;
  input.autocomplete = "off";
  input.dir = "auto";
  input.required = true;
  scope.add(new Option(t("كل المكتبات|All libraries"), ""));
  for (const id of new Set(all.map(bookLibrary)))
    scope.add(new Option(libraryLabel(id), String(id)));
  scope.setAttribute("aria-label", scope.options[0].text);
  for (const c of [semantic, unread, onlyPages]) c.type = "checkbox";
  semantic.checked = true;
  semantic.id = "semanticMode";
  extra.dir = "auto";
  extra.autocomplete = "off";
  extra.maxLength = 150;
  const submit = node("button", t("بحث|Find"), "primary");
  const stop = button(t("إيقاف البحث|Stop search"), () => reset());
  options.append(
    node("summary", t("خيارات الاستفسار|Query options")),
    scope,
    label(
      t(
        "كلمات إضافية بديلة، افصل بينها بفاصلة|Alternative words, separated by commas",
      ),
      extra,
    ),
    label(t("غير مقروء فقط|Unread only"), unread),
    label(t("النصوص المفهرسة فقط|Indexed text only"), onlyPages),
  );
  form.append(
    label(t("اسأل عن موضوع أو مؤلف|Ask about a topic or author"), input),
    label(
      t("بحث دلالي بمفاهيم مترابطة|Semantic search with related concepts"),
      semantic,
    ),
    options,
    submit,
    stop,
  );
  status.setAttribute("role", "status");
  const hint = node(
    "small",
    t(
      "بحث محلي في البطاقات والنصوص المفهرسة. لا تُحفظ الأسئلة. راجع المقاطع للتحقق من المعنى.|Local search across records and indexed texts. Questions are not saved. Check excerpts for meaning.",
    ),
  );
  root.append(
    hint,
    form,
    button(example, () => {
      input.value = example;
      form.requestSubmit();
    }),
    button(
      t(
        "ما الفئات الغائبة عن مكتبتي؟|Which classes are missing from my library?",
      ),
      insights,
    ),
    related,
    status,
    tray,
    out,
    button(t("العودة إلى اكتشف|Back to Discover"), discover),
  );
  let run = 0;
  function reset() {
    run++;
    submit.hidden = false;
    stop.hidden = true;
    related.textContent = status.textContent = "";
    tray.replaceChildren();
    out.replaceChildren();
    extra.disabled = !semantic.checked;
  }
  reset();
  form.oninput = reset;
  dialog.addEventListener("close", reset, { once: true });
  form.onsubmit = async (event) => {
    event.preventDefault();
    reset();
    if (
      /فئات.*غائب|تفتقر.*مكتب|missing classes|classes.*missing|classes.*absentes|clases.*faltan/i.test(
        input.value,
      )
    ) {
      insights();
      return;
    }
    const q = question(input.value, semantic.checked, extra.value);
    if (!q.keys.length) {
      status.textContent = input.placeholder;
      return;
    }
    const token = run,
      active = () => token === run && root.isConnected && dialog.open;
    submit.hidden = true;
    stop.hidden = false;
    if (q.expanded.length)
      related.textContent =
        t("كلمات مرتبطة|Related terms") + " · " + q.expanded.join(" · ");
    const books = all.filter(
      (b) =>
        (!scope.value || String(bookLibrary(b)) === scope.value) &&
        (!unread.checked || String(b.status || 0) === "0"),
    );
    const hits = [],
      context = semantic.checked && !onlyPages.checked ? contextTerms(q) : null;
    let indexed = 0,
      last = performance.now();
    const tick = async (i) => {
      status.textContent = countText(i) + " / " + countText(books.length);
      await new Promise((resolve) => setTimeout(resolve, 0));
      last = performance.now();
    };
    for (const [i, b] of books.entries()) {
      if (performance.now() - last > 35) await tick(i);
      if (!active()) return;
      const match = evidence(q);
      if (!onlyPages.checked)
        for (const [field, weight] of Object.entries({
          title: 8,
          work: 7,
          author: 7,
          authority: 6,
          series: 4,
          contents: 5,
          notes: 2,
          translator: 3,
          contributors: 3,
          publisher: 2,
          isbn: 6,
        }))
          match.scan(b[field], field, weight);
      const row = b.digital?.hash && (await cached(b.digital));
      if (!active()) return;
      if (Array.isArray(row?.sections)) {
        indexed++;
        const ocr = new Set(row.ocr);
        for (const [j, text] of row.sections.entries()) {
          if (performance.now() - last > 35) await tick(i);
          if (!active()) return;
          match.scan(text, "page", 9, j + 1, ocr.has(j + 1));
        }
      }
      const found = match.result();
      context?.observe(b, !!found);
      if (found) hits.push({ ...found, b });
    }
    hits.sort((a, b) => b.coverage - a.coverage || b.score - a.score);
    submit.hidden = false;
    stop.hidden = true;
    const full = hits.filter((h) => h.coverage === q.keys.length).length;
    status.textContent = [
      t("كل المفاهيم|All concepts") + " " + countText(full),
      t("تطابق جزئي|Partial match") + " " + countText(hits.length - full),
      t("بطاقات بنص مفهرس|Records with indexed text") +
        " " +
        countText(indexed) +
        " / " +
        countText(books.length),
    ].join(" · ");
    if (!hits.length) {
      out.append(
        node(
          "p",
          t(
            "لم أجد دليلًا مطابقًا. جرّب كلمة أخرى أو فهرس الملف من البحث داخل الكتب.|No matching evidence. Try another term or index the file in Search inside books and references.",
          ),
        ),
      );
      return;
    }
    const suggestions = context?.top();
    if (suggestions?.length) {
      const group = node("details");
      group.append(
        node(
          "summary",
          t(
            "كلمات تتكرر في العناوين والسلاسل المطابقة|Recurring terms in matching titles and series",
          ),
        ),
      );
      for (const term of suggestions)
        group.append(
          button(term.name + " · " + countText(term.hits), () => {
            input.value = term.name;
            form.requestSubmit();
          }),
        );
      out.append(group);
    }
    const chosen = new Set();
    function source(h) {
      const { best: m, b } = h;
      return m.page
        ? b.digital.format +
            " · " +
            (b.digital.format === "PDF" ? t("صفحة|Page") : t("مقطع|Section")) +
            " " +
            countText(m.page) +
            (m.ocr ? " · OCR" : "")
        : t(fields[m.field].split("|").slice(0, 2).join("|"));
    }
    function snippet(h) {
      const p = node("p"),
        m = h.best;
      p.dir = "auto";
      excerpt(p, m.text, m.from, m.to);
      return p;
    }
    function renderTray() {
      tray.replaceChildren();
      if (!chosen.size) return;
      const refs = [...chosen].map((h) =>
        citation(
          h.b,
          [
            ...new Set(
              h.proofs
                .filter((m) => m.page)
                .map((best) => source({ b: h.b, best })),
            ),
          ].join(", "),
        ),
      );
      const summary = node("details"),
        grid = node("div", "", "askGrid");
      summary.append(
        node(
          "summary",
          t("مقارنة الأدلة|Compare evidence") + " · " + countText(chosen.size),
        ),
        grid,
      );
      for (const h of chosen) {
        const item = node("article");
        item.dir = "auto";
        item.append(
          node("strong", h.b.title),
          snippet(h),
          node("small", source(h)),
          node("p", citation(h.b, "")),
        );
        grid.append(item);
      }
      tray.append(
        summary,
        button(
          t("تنزيل المراجع المختارة|Download selected references") + " · TXT",
          () => {
            const a = node("a");
            a.href = URL.createObjectURL(
              new Blob([refs.join("\n\n")], {
                type: "text/plain;charset=utf-8",
              }),
            );
            a.download = "Riwaq-references.txt";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 30000);
          },
        ),
      );
    }
    let offset = 0;
    function more() {
      const slice = hits.slice(offset, offset + 15);
      offset += slice.length;
      for (const h of slice) {
        const { b, best: m } = h,
          card = node("article"),
          tag = node(
            "small",
            source(h) +
              " · " +
              (m.direct
                ? t("لفظ مطابق|Matching word")
                : t("مفهوم مرتبط|Related concept")) +
              " · " +
              countText(h.coverage) +
              " / " +
              countText(q.keys.length),
          );
        const title = node("strong", b.title);
        title.dir = "auto";
        const meta = node(
          "small",
          [b.author, b.year, libraryLabel(bookLibrary(b))]
            .filter(Boolean)
            .join(" · "),
        );
        meta.dir = "auto";
        card.append(title, meta, tag, snippet(h));
        const pick = node("input");
        pick.type = "checkbox";
        pick.onchange = () => {
          if (pick.checked) chosen.add(h);
          else chosen.delete(h);
          renderTray();
        };
        card.append(
          label(
            t("اختيار للمقارنة والمراجع|Select for comparison and references"),
            pick,
          ),
          button(t("عرض البطاقة|View record"), () => openCopy(b)),
        );
        function preview(card, m) {
          if (m.page)
            card.append(
              button(
                t("معاينة الصفحة|Preview page"),
                async ({ currentTarget: btn }) => {
                  btn.disabled = true;
                  try {
                    const file = await verified(b.digital);
                    if (active()) await readBook(file, b, t, btn, null, m);
                  } catch {
                    btn.textContent = t(
                      "تعذّرت قراءة الملف. تحقق من ربط النسخة الأصلية.|Cannot read file. Check the original file link.",
                    );
                  } finally {
                    btn.disabled = false;
                  }
                },
              ),
            );
        }
        preview(card, m);
        if (h.proofs.length > 1) {
          const detail = node("details");
          detail.append(
            node("summary", t("أدلة كل مفهوم|Evidence by concept")),
          );
          for (const proof of h.proofs) {
            const single = { b, best: proof };
            detail.append(
              node("small", proof.key + " · " + source(single)),
              snippet(single),
            );
            if (proof !== m) preview(detail, proof);
          }
          card.append(detail);
        }
        out.append(card);
      }
      if (offset < hits.length)
        out.append(
          button(t("المزيد|More"), (e) => {
            e.currentTarget.remove();
            more();
          }),
        );
    }
    more();
  };
  input.focus();
}

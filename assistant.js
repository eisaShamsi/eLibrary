import { reportPanel } from "./rag.js";
import { vectorClient } from "./vectors.js";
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
  initial = "",
  inline,
  turn,
  leaveResearch,
  remember,
  setField,
}) {
  if (!inline)
    panel("اسأل رِواق|Ask Riwaq", '<section id="riwaqAsk"></section>');
  const root = inline || document.querySelector("#riwaqAsk"),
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
  input.id = inline ? "homeTopic" : "askText";
  input.maxLength = 220;
  input.autocomplete = "off";
  input.dir = "auto";
  input.required = true;
  scope.add(new Option(t("كل المكتبات|All libraries"), ""));
  for (const id of new Set(all.map(bookLibrary)))
    scope.add(new Option(libraryLabel(id), String(id)));
  if (initial && scope.options.length === 2) scope.selectedIndex = 1;
  scope.setAttribute("aria-label", scope.options[0].text);
  for (const c of [semantic, unread, onlyPages]) c.type = "checkbox";
  semantic.checked = true;
  semantic.id = "semanticMode";
  extra.dir = "auto";
  extra.autocomplete = "off";
  extra.maxLength = 150;
  const submit = node("button", t("بحث|Find"), "primary");
  let early = false;
  const finish = button(t("عرض ما تم فحصه فقط|Show results so far"), () => {
    early = true;
    finish.disabled = true;
  });
  finish.id = "finishEarly";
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
  const client = vectorClient(),
    advanced = node("details"),
    deep = node("button", t("بحث بالمتجهات|Search with embeddings"), "primary");
  deep.id = "vectorSearch";
  const info = node(
    "small",
    t(
      "ينزّل نموذج E5 من Hugging Face عند الطلب (135 MB) ويشغّله محليًا. قد يستغرق فحص مكتبة كبيرة وقتًا. لا تغادر النصوص والأسئلة جهازك. افصل حتى 3 محاور بعلامة ؛|Downloads E5 from Hugging Face on demand (135 MB) and runs locally. Large collections may take time. Texts and questions stay on this device. Separate up to 3 topics with a semicolon.",
    ),
  );
  const clear = button(t("مسح النموذج المحلي|Clear local model"), async () => {
    reset();
    client.stop();
    try {
      await caches.delete("riwaq-e5-v1");
      status.textContent = t("تم مسح النموذج|Model cleared");
    } catch {
      status.textContent = t("تعذر الوصول إلى التخزين|Storage unavailable");
    }
  });
  let report;
  const persist = node("input");
  persist.type = "checkbox";
  persist.id = "persistVectors";
  const clearVectors = button(
    t("مسح الفهرس المتجهي|Clear vector index"),
    async () => {
      reset();
      client.stop();
      try {
        const { clearIndex } = await import("./vector-index.js");
        await clearIndex();
        persist.checked = false;
        status.textContent = t("تم مسح الفهرس المتجهي|Vector index cleared");
      } catch {
        status.textContent = t("تعذر الوصول إلى التخزين|Storage unavailable");
      }
    },
  );
  advanced.append(
    node("summary", t("البحث الدلالي المتقدم|Advanced semantic search")),
    info,
    label(
      t(
        "إعادة استخدام المتجهات وحفظها على هذا الجهاز دون تشفير|Reuse and save vectors on this device without encryption",
      ),
      persist,
    ),
    clearVectors,
    deep,
    clear,
  );
  let busy = false,
    exclude = null;
  const observer = new MutationObserver(() => {
    if (!root.isConnected) dispose();
  });
  observer.observe(dialog || document.body, { childList: true, subtree: true });
  function dispose() {
    report?.stop();
    observer.disconnect();
    client.stop();
    early = false;
    finish.hidden = true;
    finish.disabled = false;
    run++;
    dialog?.removeEventListener("close", dispose);
  }
  form.append(
    label(t("اسأل عن موضوع أو مؤلف|Ask about a topic or author"), input),
    label(
      t("بحث دلالي بمفاهيم مترابطة|Semantic search with related concepts"),
      semantic,
    ),
    options,
    submit,
    advanced,
    stop,
    finish,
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
  const analysis = node("details", "", "researchDetails"),
    controls = node("details"),
    cards = node("div", "", "researchBooks"),
    bar = node("div", "", "researchTop");
  const summary = node(
    "summary",
    t("تحليل النتائج والمصادر|Analyze results and sources"),
  );
  const toolbar = node("div", "", "researchToolbar");
  if (inline) {
    const exit = button(t("إنهاء البحث|End search"), leaveResearch);
    exit.id = "endResearch";
    form.firstElementChild.hidden = true;
    for (const el of form.querySelectorAll("[id]")) el.id = "inline-" + el.id;
    if (turn?.unread) unread.checked = true;
    controls.append(
      node("summary", t("خيارات الاستفسار|Query options")),
      form,
      hint,
      related,
    );
    analysis.append(summary, out);
    bar.append(status, exit);
    root.replaceChildren(bar, toolbar, tray, cards, analysis, controls);
    // Cancellation stays reachable while the options are collapsed.
    root.insertBefore(stop, toolbar);
    root.insertBefore(finish, toolbar);
  }
  let run = 0;
  function reset() {
    report?.stop();
    report = null;
    if (busy) client.stop();
    busy = false;
    deep.disabled = false;
    early = false;
    finish.hidden = true;
    finish.disabled = false;
    run++;
    submit.hidden = false;
    stop.hidden = true;
    related.textContent = status.textContent = "";
    tray.replaceChildren();
    out.replaceChildren();
    if (inline) {
      cards.replaceChildren();
      toolbar.replaceChildren();
      analysis.hidden = true;
      analysis.open = false;
    }
    extra.disabled = !semantic.checked;
  }
  reset();
  form.oninput = reset;
  dialog?.addEventListener("close", dispose, { once: true });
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
    if (inline) setField(input.value);
    const follow = turn && input.value === initial ? turn : null;
    const topic = follow?.topic || input.value;
    const prior = follow && new Set(follow.ids);
    const narrow = follow?.extra && question(follow.extra, semantic.checked);
    const extraKeys = narrow && narrow.lookup;
    const q = question(topic, semantic.checked, extra.value);
    if (!q.keys.length) {
      status.textContent = input.placeholder;
      return;
    }
    const token = run,
      active = () =>
        token === run && root.isConnected && (inline || dialog.open);
    submit.hidden = true;
    stop.hidden = false;
    const useVectors = event.submitter === deep;
    if (!useVectors && q.expanded.length)
      related.textContent =
        t("كلمات مرتبطة|Related terms") + " · " + q.expanded.join(" · ");
    const omit = exclude;
    exclude = null;
    const books = all.filter(
      (b) =>
        (!prior || prior.has(b.id)) &&
        b !== omit &&
        (!scope.value || String(bookLibrary(b)) === scope.value) &&
        (!unread.checked || String(b.status || 0) === "0"),
    );
    let hits = [],
      context = semantic.checked && !onlyPages.checked ? contextTerms(q) : null;
    let indexed = 0,
      last = performance.now();
    let vectorResult = false;
    if (useVectors && books.length) {
      const parts = topic
        .split(/[؛;]/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length > 3) {
        reset();
        status.textContent = info.textContent;
        return;
      }
      status.textContent = t("تهيئة النموذج…|Preparing model…");
      deep.disabled = busy = true;
      try {
        const response = await client.search(
          parts,
          books,
          onlyPages.checked,
          cached,
          (i, n) => {
            if (active()) finish.hidden = false;
            if (active())
              status.textContent =
                countText(i) +
                " / " +
                countText(books.length) +
                " · " +
                t("مقاطع|Passages") +
                " " +
                countText(n);
          },
          active,
          () => early,
          persist.checked,
        );
        if (!active()) return;
        hits = response.hits;
        if (response.unavailable)
          related.textContent = t(
            "تعذر حفظ المتجهات. يستمر البحث في الذاكرة.|Cannot save vectors. Search continues in memory.",
          );
        if (early)
          related.textContent = t(
            "نتائج جزئية بحسب ترتيب الفحص|Partial results in scan order",
          );
        indexed = response.indexed;
        vectorResult = true;
        status.textContent = [
          t("مقاطع|Passages") + " " + countText(response.segments),
          t("بطاقات بنص مفهرس|Records with indexed text") +
            " " +
            countText(indexed) +
            " / " +
            countText(books.length),
          t(
            "الأقرب دلاليًا أولًا. التشابه لا يثبت صحة الإجابة.|Nearest meanings first. Similarity does not verify an answer.",
          ),
        ].join(" · ");
      } catch {
        if (!active()) return;
        client.stop();
        related.textContent = t(
          "تعذّر تحميل النموذج أو تشغيله. أعرض نتائج البحث الأساسي.|Model unavailable. Showing basic results.",
        );
      }
      finish.hidden = true;
      busy = deep.disabled = false;
      submit.hidden = false;
      stop.hidden = true;
    }
    if (!vectorResult) {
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
        if (
          found &&
          (!extraKeys || found.proofs.some((p) => extraKeys.has(p.key)))
        ) {
          hits.push({ ...found, b, indexedText: !!row?.sections?.length });
        }
      }
      hits.sort(
        (a, b) =>
          b.coverage - a.coverage ||
          (b.support?.rank || 0) - (a.support?.rank || 0) ||
          b.score - a.score,
      );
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
    }
    if (inline) {
      if (follow && !follow.extra && !vectorResult) {
        const order = new Map(follow.ids.map((id, i) => [id, i]));
        hits.sort((a, b) => order.get(a.b.id) - order.get(b.b.id));
      }
      if (hits.length || !follow)
        remember(
          topic,
          hits.map((h) => h.b.id),
        );
      status.textContent =
        countText(hits.length) +
        " · " +
        t("مقتنيات مطابقة|Matching items") +
        " · " +
        (vectorResult ? topic : q.keys.join(" · "));
      if (!indexed)
        status.textContent +=
          " · " +
          t("بطاقات فقط، لا توجد نصوص مفهرسة|Records only, no indexed texts");
      if (follow)
        status.textContent = t("متابعة|Follow-up") + " · " + status.textContent;
      if (hits.length) {
        analysis.hidden = false;
        toolbar.append(
          button(summary.textContent, () => {
            analysis.open = true;
            summary.focus();
            summary.scrollIntoView({ block: "start" });
          }),
          button(t("سؤال متابعة|Ask a follow-up"), () => {
            const field = document.querySelector("#q");
            field.focus();
            field.select();
          }),
        );
      } else analysis.hidden = false;
      if (!hits.length) analysis.open = true;
    }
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
      if (m.vector) p.textContent = m.text;
      else excerpt(p, m.text, m.from, m.to);
      return p;
    }
    function preview(card, m, b) {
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

    report = reportPanel({
      t,
      node,
      button,
      source,
      question: follow ? input.value + " — " + topic : input.value,
      requestedMode: follow?.mode,
      concepts: vectorResult ? [] : q.keys,
      hits: vectorResult
        ? hits.filter((h) => h.score >= hits[0].score - 0.02)
        : hits,
      openCopy,
      preview,
      release: () => client.stop(),
    });
    out.prepend(report.root);
    if (initial && !inline) {
      initial = "";
      report.root.scrollIntoView({ block: "start" });
    }
    function renderTray() {
      if (inline)
        remember(
          topic,
          hits.map((h) => h.b.id),
          [...chosen].map((h) => h.b.id),
        );
      report.select([...chosen]);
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
    if (vectorResult) {
      const path = node("details"),
        steps = node("ol"),
        seen = new Set();
      for (const h of hits.slice(0, 20)) {
        if (h.score < hits[0].score - 0.02) break;
        if (String(h.b.status || 0) === "2" || seen.has(h.b.work || h.b.title))
          continue;
        seen.add(h.b.work || h.b.title);
        const item = node("li");
        item.append(
          button(h.b.title, () => openCopy(h.b)),
          node("small", source(h)),
          snippet(h),
        );
        steps.append(item);
        if (steps.children.length === 5) break;
      }
      if (steps.children.length) {
        path.append(
          node(
            "summary",
            t(
              "مسار قراءة مقترح من غير المكتمل|Suggested reading path from unfinished books",
            ),
          ),
          steps,
        );
        out.append(path);
      }
    }
    let offset = 0;
    function more() {
      const slice = hits.slice(
        offset,
        offset +
          (vectorResult && !offset
            ? Math.max(
                1,
                hits.slice(0, 10).filter((h) => h.score >= hits[0].score - 0.02)
                  .length,
              )
            : 15),
      );
      offset += slice.length;
      for (const h of slice) {
        const { b, best: m } = h,
          card = node("article"),
          tag = node(
            "small",
            source(h) +
              " · " +
              (m.vector
                ? t("تشابه متجهي|Vector similarity") + " " + h.score.toFixed(3)
                : (m.direct
                    ? t("لفظ مطابق|Matching word")
                    : t("مفهوم مرتبط|Related concept")) +
                  " · " +
                  countText(h.coverage) +
                  " / " +
                  countText(q.keys.length)),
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
        if (inline) {
          const open = button("", () => openCopy(b));
          open.className = "researchTitle";
          const spine = node("span", String(b.title || "").slice(0, 1));
          spine.setAttribute("aria-hidden", "true");
          if (/^data:image\/(?:jpeg|png|webp|gif);base64,/i.test(b.cover)) {
            const image = node("img");
            image.alt = "";
            image.loading = "lazy";
            image.src = b.cover;
            spine.replaceChildren(image);
          }
          const desc = node("span");
          desc.append(title, meta);
          open.append(spine, desc);
          card.append(open, tag, snippet(h));
        } else card.append(title, meta, tag, snippet(h));
        const equivalents = h.proofs
          .filter((p) => !p.direct && !p.vector && p.text)
          .map((p) => p.key + " ↔ " + p.text.slice(p.from, p.to));
        if (equivalents.length) {
          const reason = node(
            "small",
            t("مفهوم مرتبط|Related concept") +
              " · " +
              [...new Set(equivalents)].join(" · "),
          );
          reason.dir = "auto";
          card.append(reason);
        }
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
        );
        if (!inline)
          card.append(button(t("عرض البطاقة|View record"), () => openCopy(b)));
        if (m.page || h.indexedText)
          card.append(
            button(t("تلخيص نطاق من الكتاب|Summarize a book range"), () => {
              if (inline) analysis.open = true;
              report.chapter(b);
            }),
          );
        preview(card, m, b);
        if (m.vector)
          card.append(
            button(
              t("مقاطع مشابهة في كتب أخرى|Similar passages in other books"),
              () => {
                input.value = m.text.slice(0, 220).replace(/[؛;]/g, " ");
                advanced.open = true;
                exclude = b;
                form.requestSubmit(deep);
                status.scrollIntoView({ block: "center" });
              },
            ),
          );
        if (h.proofs.length > 1) {
          const detail = node("details");
          detail.append(
            node("summary", t("أدلة كل مفهوم|Evidence by concept")),
          );
          for (const proof of h.proofs) {
            const single = { b, best: proof };
            detail.append(
              node(
                "small",
                proof.key +
                  " · " +
                  source(single) +
                  (proof.vector ? " · " + proof.value.toFixed(3) : ""),
              ),
              snippet(single),
            );
            if (proof !== m) preview(detail, proof, b);
          }
          card.append(detail);
        }
        (inline ? cards : out).append(card);
      }
      if (offset < hits.length)
        (inline ? cards : out).append(
          button(t("المزيد|More"), (e) => {
            e.currentTarget.remove();
            more();
          }),
        );
    }
    more();
    if (inline && follow && hits.length === 2 && follow.mode === "compare") {
      for (const el of [
        ...cards.querySelectorAll("article > label input"),
      ].slice(0, 2))
        el.click();
      tray.querySelector("details").open = true;
    }
  };
  if (initial) {
    input.value = initial;
    form.requestSubmit();
  } else input.focus();
}

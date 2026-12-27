import { researchMode } from "./search-intent.js";
import { collectEvidence, checkDraft } from "./rag-evidence.js";
import { citation, cached } from "./research.js";
import { chunks } from "./vectors.js";
import { countText } from "./regional.js";
export function reportPanel({
  t,
  node,
  button,
  source,
  question,
  concepts,
  hits,
  openCopy,
  preview,
  release,
}) {
  const root = node("section", "", "ragReport");
  const heading = node("strong", t("خلاصة البحث|Research brief"));
  const note = node(
    "small",
    t(
      "مقتطفات من المصادر المتاحة. راجع الأصل قبل الاستشهاد.|Excerpts from available sources. Check originals before citing.",
    ),
  );
  const list = node("ol"),
    tools = node("details"),
    message = node("p"),
    answer = node("p"),
    mode = node("select");
  message.setAttribute("role", "status");
  answer.dir = "auto";
  for (const [key, label] of [
    ["answer", t("إجابة موثّقة|Cited answer")],
    ["summary", t("تلخيص المقاطع|Summarize passages")],
    ["compare", t("أوجه الاتفاق والاختلاف|Agreements and differences")],
  ])
    mode.add(new Option(label, key));
  mode.value = researchMode(question);
  mode.setAttribute("aria-label", t("نوع التقرير|Report type"));
  let worker,
    sources = [];
  const insufficient = t(
    "لا تكفي الأدلة لصياغة إجابة موثّقة.|Insufficient evidence for a cited answer.",
  );
  const cancel = button(t("إلغاء|Cancel"), () => stop());
  const generate = button(
    t("توليد مسودة على الجهاز|Generate draft on device"),
    () => {
      stop();
      if (
        !sources.length ||
        (mode.value === "compare" && new Set(sources.map((s) => s.b)).size < 2)
      ) {
        message.textContent = insufficient;
        return;
      }
      release();
      const failed = () => {
        stop();
        message.textContent = t(
          "تعذّر تشغيل النموذج. بقيت المقتطفات متاحة.|Model unavailable. Excerpts remain available.",
        );
      };
      try {
        generate.disabled = true;
        cancel.hidden = false;
        message.textContent = t("تهيئة النموذج…|Preparing model…");
        worker = new Worker(new URL("./rag.worker.js", import.meta.url), {
          type: "module",
        });
        worker.onerror = failed;
        worker.onmessage = ({ data }) => {
          if (data.failed) return failed();
          if (data.progress !== undefined) {
            message.textContent =
              t("جارٍ إعداد المسودة…|Drafting…") +
              " " +
              countText(data.progress);
            return;
          }
          const result = checkDraft(
            data.answer,
            sources,
            mode.value === "compare",
          );
          stop();
          if (!result) {
            message.textContent = insufficient;
            return;
          }
          message.textContent = t(
            "مسودة آلية قد تخطئ. راجع كل إحالة.|AI draft may contain errors. Check every citation.",
          );
          for (const part of result.split(/(\[\d+\])/g)) {
            if (!/^\[\d+\]$/.test(part)) {
              answer.append(part);
              continue;
            }
            const i = Number(part.slice(1, -1)) - 1;
            const ref = button(part, () => {
              const li = list.children[i];
              li.focus();
              li.scrollIntoView({ block: "center" });
            });
            ref.setAttribute(
              "aria-label",
              part + " " + citation(sources[i].b, source(sources[i])),
            );
            answer.append(ref);
          }
        };
        worker.postMessage({
          question,
          passages: sources.map((s) => s.text),
          mode: mode.value,
          language:
            { ar: "Arabic", en: "English", fr: "French", es: "Spanish" }[
              document.documentElement.lang
            ] || "English",
        });
      } catch {
        failed();
      }
    },
  );
  generate.id = "generateDraft";
  function stop() {
    worker?.terminate();
    worker = null;
    generate.disabled = false;
    cancel.hidden = true;
    message.textContent = answer.textContent = "";
  }
  mode.onchange = stop;
  const clear = button(
    t("مسح نموذج التوليد|Clear generation model"),
    async () => {
      stop();
      try {
        await caches.delete("riwaq-qwen-v1");
        message.textContent = t("تم مسح النموذج|Model cleared");
      } catch {
        message.textContent = t("تعذر الوصول إلى التخزين|Storage unavailable");
      }
    },
  );
  tools.append(
    node("summary", t("التوليد المحلي الاختياري|Optional local generation")),
    node(
      "small",
      t(
        "تنزيل Qwen2.5 من Hugging Face عند الطلب (519 MB). يحتاج إلى ذاكرة كبيرة. تُعالج المقاطع محليًا وقد يُعاد التنزيل إذا تعذّر التخزين.|Downloads Qwen2.5 from Hugging Face on demand (519 MB). Requires substantial memory. Passages stay on device. The download may repeat if caching fails.",
      ),
    ),
    mode,
    generate,
    cancel,
    clear,
  );
  const download = button(
    t("تنزيل تقرير البحث|Download research report") + " · TXT",
    () => {
      const refs = sources.map(
        (s, i) =>
          "[" + (i + 1) + "] " + citation(s.b, source(s)) + "\n" + s.text,
      );
      const a = node("a");
      a.download = "Riwaq-report.txt";
      a.href = URL.createObjectURL(
        new Blob(
          [
            [
              heading.textContent,
              question,
              mode.selectedOptions[0].textContent,
              answer.textContent ? message.textContent : "",
              answer.textContent,
              ...refs,
            ]
              .filter(Boolean)
              .join("\n\n"),
          ],
          { type: "text/plain;charset=utf-8" },
        ),
      );
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    },
  );
  const intent = node("small");
  function showIntent() {
    intent.textContent = [
      mode.selectedOptions[0].textContent,
      ...concepts.slice(0, 10),
    ].join(" · ");
  }
  mode.addEventListener("change", showIntent);
  showIntent();
  root.append(heading, intent, note, tools, message, answer, list, download);
  function display(entries) {
    stop();
    list.replaceChildren();
    sources = entries;
    note.textContent = sources.length
      ? t(
          "مقتطفات من المصادر المتاحة. راجع الأصل قبل الاستشهاد.|Excerpts from available sources. Check originals before citing.",
        )
      : insufficient;
    generate.disabled = download.hidden = !sources.length;
    for (const s of sources) {
      const li = node("li"),
        quote = node("blockquote", s.text);
      li.tabIndex = -1;
      quote.dir = "auto";
      li.append(
        quote,
        button(citation(s.b, source(s)), () => openCopy(s.b)),
      );
      preview(li, s.best, s.b);
      list.append(li);
    }
  }
  function select(rows) {
    display(collectEvidence(rows.length ? rows : hits));
  }
  select([]);
  return {
    root,
    select,
    stop,
    async chapter(b) {
      const row = await cached(b.digital);
      if (!row || !root.isConnected) return;
      const controls = node("div", "", "chapterRange");
      const number = () => {
        const n = node("input");
        n.type = "number";
        n.min = 1;
        n.max = row.sections.length;
        n.value = 1;
        return n;
      };
      const first = number(),
        last = number();
      const label = (text, n) => {
        const l = node("label", text);
        l.append(n);
        return l;
      };
      controls.append(
        label(t("من الصفحة أو المقطع|From page or section"), first),
        label(t("إلى|To"), last),
        button(t("استخدام النطاق|Use range"), () => {
          const start = first.valueAsNumber,
            end = last.valueAsNumber;
          if (
            !first.checkValidity() ||
            !last.checkValidity() ||
            !Number.isInteger(start) ||
            !Number.isInteger(end) ||
            start > end
          ) {
            message.textContent = insufficient;
            return;
          }
          const entries = [];
          for (let i = start; i <= end; i++)
            for (const m of chunks(
              row.sections[i - 1],
              "page",
              i,
              row.ocr?.includes(i),
            )) {
              entries.push({ b, best: m, text: m.text });
              if (entries.length > 5) {
                stop();
                message.textContent = t(
                  "النطاق طويل. اختر مقطعًا أقصر لتجنّب حذف جزء منه.|Range too long. Choose a shorter range to avoid omissions.",
                );
                return;
              }
            }
          display(entries);
          mode.value = "summary";
          showIntent();
          tools.open = true;
          controls.remove();
        }),
      );
      root.querySelector(".chapterRange")?.remove();
      heading.after(controls);
      root.scrollIntoView({ block: "start" });
    },
  };
}

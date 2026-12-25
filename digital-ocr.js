import { metadata, renderPage } from "./digital-read.js";
import { fields } from "./formats.js";

export function ocrPanel(area, verified, t) {
  const box = document.createElement("details");
  box.className = "more";
  box.id = "pageOCR";
  box.innerHTML = `<summary>${t("قراءة صفحة مصوّرة|Read a scanned page")}</summary>
 <small>${t("يتعرّف رِواق على العربية والإنجليزية على جهازك. اختر رقم الصفحة في ملف PDF.|Arabic and English recognition runs on your device. Select a PDF page number.")}</small>
 <div class="digitalActions"><label>${t("الصفحة|Page")}<input type="number" min="1" value="1" required id="scanPage"></label>
 <button type="button" id="runOCR">${t("قراءة الصفحة|Read page")}</button></div>
 <small role="status"></small><div id="ocrResults"></div>`;
  area.append(box);
  const run = box.querySelector("button"),
    page = box.querySelector("input"),
    out = box.querySelector("#ocrResults"),
    status = box.querySelector("small[role]");
  const form = area.nextElementSibling;
  const active = () => area.isConnected && area.closest("dialog").open;
  function review(text) {
    out.replaceChildren();
    const raw = document.createElement("textarea");
    raw.dir = "auto";
    raw.rows = 5;
    raw.value = text;
    raw.id = "pageText";
    raw.setAttribute("aria-label", t("النص المستخرج|Recognized text"));
    const select = document.createElement("select");
    select.setAttribute("aria-label", t("الحقل|Field"));
    for (const k of [
      "title",
      "author",
      "publisher",
      "year",
      "edition",
      "isbn",
      "part",
      "translator",
      "contributors",
      "contents",
      "notes",
    ])
      select.add(new Option(t(fields[k]), k));
    const apply = document.createElement("button");
    apply.type = "button";
    apply.textContent = t(
      "نقل النص المحدد أو كامل النص|Use selection or full text",
    );
    let selection = "";
    raw.onselect = () => {
      selection = raw.value.slice(raw.selectionStart, raw.selectionEnd);
    };
    raw.oninput = () => (selection = "");
    function set(k, v) {
      const el = form.elements.namedItem(k);
      if (!el || !v.trim()) return;
      if (
        el.value.trim() &&
        el.value !== v.trim() &&
        !confirm(t("استبدال محتوى الحقل؟|Replace current field?"))
      )
        return;
      el.value = v.trim();
      el.dispatchEvent(new Event("input", { bubbles: true }));
      status.textContent =
        t(fields[k]) +
        " · " +
        t(
          "راجع التغيير ثم احفظ البطاقة|Review the change, then save the record",
        );
    }
    apply.onclick = () => set(select.value, selection || raw.value);
    out.append(raw, select, apply);
    const found = metadata(text);
    for (const [k, v] of Object.entries(found)) {
      if (!v || !fields[k] || !form.elements.namedItem(k)) continue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = t(fields[k]) + " · " + v;
      btn.onclick = () => set(k, v);
      out.append(btn);
    }
  }
  run.onclick = async () => {
    if (!page.reportValidity()) return;
    const number = page.valueAsNumber;
    out.replaceChildren();
    run.disabled = page.disabled = true;
    let worker;
    const close = () => worker?.terminate();
    const dialog = area.closest("dialog");
    dialog.addEventListener("close", close, { once: true });
    status.textContent = t("جارٍ التحقق من الملف…|Checking file…");
    try {
      const file = await verified();
      if (!active()) return;
      const canvas = await renderPage(file, number);
      if (!active()) return;
      status.textContent = t("جارٍ التعرّف على النص…|Recognizing text…");
      const base = new URL("./scan/", document.baseURI).href;
      const { createWorker } = await import("tesseract.js");
      worker = await createWorker(["ara", "eng"], 1, {
        workerPath: base + "worker.min.js",
        corePath: base + "tesseract-core-lstm.wasm.js",
        langPath: base,
        workerBlobURL: false,
      });
      if (!active()) return;
      const { data } = await worker.recognize(canvas);
      if (!active()) return;
      if (!data.text.trim()) {
        status.textContent = t(
          "لم يظهر نص واضح. جرّب صفحة أخرى.|No clear text. Try another page.",
        );
        return;
      }
      review(data.text.trim());
      status.textContent = t(
        "راجع النص، ثم حدّد ما تريد نقله إلى البطاقة.|Check the text and select what to transfer.",
      );
    } catch (e) {
      status.textContent = t(
        e instanceof RangeError
          ? "رقم الصفحة خارج الملف|Page out of range"
          : "تعذّرت القراءة. تحقق من ربط الملف ووضوح الصفحة.|Cannot read. Check the file link and page quality.",
      );
    } finally {
      dialog.removeEventListener("close", close);
      close();
      run.disabled = page.disabled = false;
    }
  };
}

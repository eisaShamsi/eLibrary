import { verified, cached } from "./research.js";
import { pdfTask, pageCanvas, digest } from "./digital-read.js";
import { pdfText } from "./passages.js";
function excerpt(target, text, start, end) {
  const mark = document.createElement("mark");
  mark.textContent = text.slice(start, end);
  target.replaceChildren(text.slice(0, start), mark, text.slice(end));
}

export function reader({
  box,
  el,
  input,
  button,
  t,
  card,
  book,
  locator,
  quote,
  changed,
}) {
  const host = el(box, "details", null, { className: "paperReader" });
  el(host, "summary", "PDF · " + t("تظليل وتعليق|Highlight and annotate"));
  box.insertBefore(host, locator.parentNode);
  const controls = el(host, "div", null, { className: "rmRow" });
  const field = input(
    controls,
    "الصفحة|Page",
    String(card.page || Number(locator.value) || 1),
  );
  field.type = "number";
  field.min = 1;
  let source,
    loaded,
    selection,
    version = 0;
  const state = el(host, "small", null, { role: "status" });
  const local = input(host, "PDF");
  local.type = "file";
  local.accept = "application/pdf,.pdf";
  const display = el(host, "div", null, { className: "paperPage" });
  const content = el(host, "p", null, {
    className: "paperText",
    dir: "auto",
    tabIndex: 0,
  });
  const apply = button(host, t("تظليل وتعليق|Highlight and annotate"), () => {
    if (!selection || !loaded) return;
    if (
      card.quote &&
      card.quote !== selection.value &&
      !confirm(t("تجاهل التغييرات؟|Discard changes?"))
    )
      return;
    const { page, hash, ocr, text } = loaded;
    const { value, start } = selection;
    Object.assign(card, { page, hash, ocr, pdf:true });
    locator.value = String(page);
    quote.value = value;
    for (const field of [locator, quote])
      field.dispatchEvent(new Event("input"));
    excerpt(content, text, start, start + value.length);
    box.querySelectorAll("textarea")[1].focus();
    apply.disabled = true;
    changed();
  });
  apply.disabled = true;
  function capture() {
    const s = window.getSelection();
    if (
      !loaded ||
      !s?.rangeCount ||
      s.isCollapsed ||
      !content.contains(s.anchorNode) ||
      !content.contains(s.focusNode)
    )
      return;
    const range = s.getRangeAt(0),
      before = document.createRange();
    before.selectNodeContents(content);
    before.setEnd(range.startContainer, range.startOffset);
    selection = { start: before.toString().length, value: range.toString() };
    apply.disabled = !selection.value.trim();
  }
  content.onmouseup = content.onkeyup = content.ontouchend = capture;
  content.onpointerup = () => setTimeout(capture, 0);
  apply.addEventListener("pointerdown", capture);
  const reset = () => {
    loaded = selection = null;
    apply.disabled = true;
    display.replaceChildren();
    content.replaceChildren();
  };
  async function view(number) {
    const id = ++version;
    reset();
    state.textContent = "…";
    let task;
    try {
      const file = local.files[0] || source || (await verified(book.digital));
      if (file.size > 150000000) throw Error();
      const hash = file === source ? book.digital.hash : await digest(file);
      if (
        (book.digital?.hash && hash !== book.digital.hash) ||
        (card.hash && card.hash !== hash)
      )
        throw Error();
      if (!local.files[0]) source = file;
      if (id !== version || !box.isConnected) return;
      task = await pdfTask(file);
      const doc = await task.promise;
      const page = Math.min(
        doc.numPages,
        Math.max(1, Number.isInteger(number) ? number : 1),
      );
      const canvas = await pageCanvas(doc, page);
      let text = await pdfText(doc, page),
        ocr = false;
      if (!text.trim() && book.digital?.hash === hash) {
        const index = await cached(book.digital);
        text = index?.sections?.[page - 1] || "";
        ocr = !!text;
      }
      if (id !== version || !box.isConnected) return;
      field.value = String(page);
      field.max = doc.numPages;
      loaded = { hash, page, text, ocr };
      state.textContent = page + " / " + doc.numPages + (ocr ? " · OCR" : "");
      display.replaceChildren(canvas);
      const start =
        card.page === page && card.quote ? text.indexOf(card.quote) : -1;
      if (start >= 0) excerpt(content, text, start, start + card.quote.length);
      else content.textContent = text || t("غير متاح|Unavailable");
    } catch {
      if (id === version)
        state.textContent = t("غير متاح|Unavailable") + " · PDF";
    } finally {
      await task?.destroy();
    }
  }
  button(controls, t("السابق|Previous"), () => view(+field.value - 1));
  button(controls, t("التالي|Next"), () => view(+field.value + 1));
  field.onchange = local.onchange = () => view(+field.value);
  host.ontoggle = () => {
    if (host.open && book.digital?.format === "PDF" && !loaded)
      view(+field.value);
    if (!host.open) {
      version++;
      source = null;
      reset();
      local.value = "";
    }
  };
}

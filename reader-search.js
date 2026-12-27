import { countText } from "./regional.js";
import { norm } from "./formats.js";

// Keep the original offsets even when Arabic marks or extra whitespace disappear.
function indexed(text, flex) {
  let value = "",
    offset = 0;
  const offsets = [];
  for (const part of text) {
    const i = offset;
    offset += part.length;
    const s = /\s/u.test(part)
      ? value.endsWith(" ")
        ? ""
        : " "
      : flex
        ? norm(part)
        : part;
    value += s;
    for (let j = 0; j < s.length; j++) offsets.push(i);
  }
  offsets.push(text.length);
  return { value, offsets };
}
export function findInBook(dialog, t, count, doc, sections, current, go) {
  const toggle = document.createElement("button");
  toggle.textContent = t("بحث في الكتاب|Find in book");
  toggle.id = "findBook";
  dialog.querySelector("header").append(toggle);
  const form = document.createElement("form");
  form.hidden = true;
  form.className = "insideSearch";
  form.innerHTML = `<div><input id="phrase" dir="auto" type="search" required maxlength="200" aria-label="${t("كلمة أو عبارة|Word or phrase")}" placeholder="${t("كلمة أو عبارة|Word or phrase")}"><button class="primary">${t("بحث|Find")}</button>
 <label><input type="checkbox" checked>${t("مرن|Flexible")}</label></div>
 <div><button type="button" disabled>${t("السابق|Previous")}</button><button type="button" disabled>${t("التالي|Next")}</button><button type="button">${t("موضعي|Return")}</button></div><div role="status"></div><p dir="auto"></p>`;
  dialog.append(form);
  const [input, flex] = form.querySelectorAll("input");
  const [, prev, next, back] = form.querySelectorAll("button"),
    status = form.querySelector('[role="status"]'),
    sample = form.querySelector("p");
  let run = 0,
    start,
    results = [],
    index = 0,
    skipped = 0;
  function clear() {
    const article = dialog.querySelector("article");
    if (article?.querySelector("mark"))
      article.textContent = article.textContent;
    run++;
    results = [];
    index = skipped = 0;
    prev.disabled = next.disabled = true;
    status.textContent = sample.textContent = "";
  }
  toggle.onclick = () => {
    form.hidden = !form.hidden;
    toggle.setAttribute("aria-expanded", String(!form.hidden));
    clear();
    if (!form.hidden) {
      start = current();
      input.focus();
    }
  };
  function update() {
    const suffix = skipped
      ? " · " +
        t("صفحات بلا نص متاح|Pages without accessible text") +
        " " +
        skipped
      : "";
    status.textContent =
      (results.length
        ? index +
          1 +
          " / " +
          results.length +
          " · " +
          t("صفحة|Page") +
          " " +
          results[index].page
        : t("لا نتائج في النص المتاح|No matches in available text")) + suffix;
    prev.disabled = index === 0;
    next.disabled = index + 1 >= results.length;
  }
  async function visit(i) {
    const result = results[i];
    if (!result) return;
    index = i;
    update();
    const { page, from, to, text } = result;
    const mark = document.createElement("mark");
    mark.textContent = text.slice(from, to);
    sample.replaceChildren(
      text.slice(Math.max(0, from - 36), from),
      mark,
      text.slice(to, to + 36),
    );
    await go(page);
    const article = dialog.querySelector("article");
    if (
      article &&
      !form.hidden &&
      results[index] === result &&
      current() === page
    ) {
      const highlight = mark.cloneNode(true);
      article.replaceChildren(text.slice(0, from), highlight, text.slice(to));
      highlight.scrollIntoView({ block: "center" });
    }
  }
  input.oninput = flex.onchange = clear;
  prev.onclick = () => visit(index - 1);
  next.onclick = () => visit(index + 1);
  back.onclick = () => {
    toggle.click();
    go(start);
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    clear();
    const id = run,
      flexible = flex.checked,
      needle = indexed(input.value.trim(), flexible).value;
    if (!needle) return;
    for (let page = 1; page <= count; page++) {
      if (!dialog.open || id !== run) return;
      let text = sections?.[page - 1];
      if (doc) {
        try {
          const pdf = await doc.getPage(page);
          const content = await pdf.getTextContent();
          text = content.items
            .map((item) => item.str + (item.hasEOL ? " " : ""))
            .join("");
        } catch {
          text = "";
        }
      }
      if (!dialog.open || id !== run) return;
      if (!text?.trim()) skipped++;
      else {
        const { value, offsets } = indexed(text, flexible);
        for (
          let pos = value.indexOf(needle);
          pos !== -1;
          pos = value.indexOf(needle, pos + needle.length)
        ) {
          results.push({
            page,
            text,
            from: offsets[pos],
            to: offsets[pos + needle.length],
          });
          if (results.length === 1) await visit(0);
          if (id !== run || !dialog.open) return;
          if (results.length >= 1000) {
            update();
            status.textContent +=
              " · " + t("أول ألف نتيجة|First 1,000 matches");
            return;
          }
        }
      }
      if (page % 10 === 0) {
        update();
        status.textContent +=
          " · " + countText(page) + "/" + countText(count) + "…";
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    update();
  };
}

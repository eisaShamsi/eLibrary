import { countText } from "./regional.js";
import { matcher, pageMatches, pdfText, excerpt } from "./passages.js";
export function findInBook(dialog, t, count, doc, sections, current, go) {
  const toggle = document.createElement("button");
  toggle.textContent = t("بحث في الكتاب|Find in book");
  toggle.id = "findBook";
  dialog.querySelector("header").append(toggle);
  const form = document.createElement("form");
  form.hidden = true;
  form.className = "insideSearch";
  form.innerHTML = `<div><input id="phrase" dir="auto" type="search" required maxlength="200" aria-label="${t("كلمة أو عبارة|Word or phrase")}" placeholder="${t("كلمة أو عبارة|Word or phrase")}"><button class="primary">${t("بحث|Find")}</button>
 <label><input type="checkbox" checked>${t("مرن|Flexible")}</label><label><input type="checkbox">${t("كلمات كاملة|Whole words")}</label></div>
 <div><button type="button" disabled>${t("السابق|Previous")}</button><button type="button" disabled>${t("التالي|Next")}</button><button type="button">${t("موضعي|Return")}</button></div><div role="status"></div><p dir="auto"></p>`;
  dialog.append(form);
  const [input, flex, whole] = form.querySelectorAll("input");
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
    const mark = excerpt(sample, text, from, to);
    await go(page);
    const article = dialog.querySelector("article");
    if (
      article &&
      !form.hidden &&
      results[index] === result &&
      current() === page
    ) {
      const highlight = mark.cloneNode(true);
      const body = sections[page - 1];
      highlight.textContent = body.slice(from, to);
      article.replaceChildren(body.slice(0, from), highlight, body.slice(to));
      highlight.scrollIntoView({ block: "center" });
    }
  }
  input.oninput = flex.onchange = whole.onchange = clear;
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
      matches = matcher(input.value, flex.checked, whole.checked);
    if (!matches) return;
    for (let page = 1; page <= count; page++) {
      if (!dialog.open || id !== run) return;
      let text = sections?.[page - 1];
      if (doc) {
        try {
          text = await pdfText(doc, page);
        } catch {
          text = "";
        }
      }
      if (!dialog.open || id !== run) return;
      if (!text?.trim()) skipped++;
      else {
        const hits = doc ? matches(text) : pageMatches(matches, sections, page);
        for (const hit of hits) {
          results.push({ page, text, ...hit });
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

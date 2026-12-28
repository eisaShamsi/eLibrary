import { isbnOf, labels, rankEditions } from "./shelf-catalog.js";
import { shelfEditions } from "./metadata.js";
import { google, shamela } from "./sources.js";

function node(tag, text) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  return el;
}
function button(text, fn) {
  const el = node("button", text);
  el.type = "button";
  el.onclick = fn;
  return el;
}

export function editionPanel(
  entry,
  lines,
  { t, existing, signal, options, update },
) {
  const { input, pick, row } = entry;
  const hints = lines.map((l) => l.title);
  const panel = node("details"),
    summary = node("summary"),
    info = node("div"),
    body = node("div");
  panel.className = "shelfEditions";
  info.className = "chosenEdition";
  const review = t("مراجعة المطابقات|Review matches");
  summary.textContent = review;
  panel.append(summary, body);
  row.append(info, panel);
  let pending, original;
  function cancel() {
    pending?.abort();
    pending = null;
  }
  signal.addEventListener("abort", cancel, { once: true });
  function reset() {
    cancel();
    entry.record = null;
    info.replaceChildren();
    body.replaceChildren();
    panel.open = false;
  }
  input.addEventListener("input", reset, { capture: true });

  function describe(record, provider) {
    const part = node("div");
    part.className = "editionFields";
    const name = node("strong", record.title);
    name.dir = "auto";
    part.append(name);
    for (const [field, label] of Object.entries(labels)) {
      if (field === "title" || !record[field]) continue;
      const line = node("div", t(label) + " · ");
      line.append(node("bdi", record[field]));
      part.append(line);
    }
    part.append(
      node(
        "small",
        t("المصدر|Source") +
          " · " +
          (provider || t("المكتبة الحالية|Current library")),
      ),
    );
    return part;
  }
  if (entry.record) {
    original = input.value;
    info.append(describe(entry.record, t("السجل|History")));
  }
  function apply(record, provider) {
    if (!entry.record) original = input.value;
    cancel();
    entry.record = record;
    input.value = record.title;
    pick.checked = true;
    info.replaceChildren(
      describe(record, provider),
      button(t("تراجع|Undo"), () => {
        input.value = original;
        reset();
        update();
      }),
    );
    body.replaceChildren();
    panel.open = false;
    update();
  }
  function show(container, results) {
    container.replaceChildren();
    if (!results.length) {
      container.append(node("small", t("لا توجد نتائج|No results")));
      return;
    }
    for (const { record, provider, reason, authorHit } of results) {
      const card = node("section");
      card.className = "editionOption";
      const evidence =
        reason === "similar"
          ? t("تطابق جزئي|Partial match")
          : t(labels[reason]) + " ✓";
      card.append(
        node(
          "small",
          evidence + (authorHit ? " · " + t(labels.author) + " ✓" : ""),
        ),
        describe(record, provider),
      );
      const data = { ...record };
      if (record.cover) {
        const image = node("img");
        image.alt = t("الغلاف|Cover");
        image.referrerPolicy = "no-referrer";
        image.loading = "lazy";
        image.onerror = () => {
          image.hidden = true;
          delete data.cover;
        };
        image.src = record.cover;
        card.append(image);
      }
      card.append(button(t("تطبيق|Apply"), () => apply(data, provider)));
      container.append(card);
    }
  }
  panel.ontoggle = () => {
    cancel();
    body.replaceChildren();
    if (!panel.open || signal.aborted) return;
    const query = node("input");
    query.type = "search";
    query.dir = "auto";
    query.maxLength = 300;
    query.setAttribute("aria-label", t("العنوان|Title") + " / ISBN");
    query.value =
      hints.map(isbnOf).find(Boolean) || input.value.trim().slice(0, 300);
    const results = node("div");
    const local = () => {
      cancel();
      const q = query.value.trim();
      if (!q) {
        results.replaceChildren();
        return;
      }
      const matches = rankEditions(q, existing, "", hints);
      if (options.shamela && !isbnOf(q))
        matches.push(
          ...rankEditions(
            q,
            shamela(q, ""),
            t("المكتبة الشاملة|Shamela"),
            hints,
          ),
        );
      show(results, matches);
    };
    query.oninput = () => {
      cancel();
      results.replaceChildren();
    };
    query.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        local();
      }
    };
    const source = node("select");
    source.setAttribute("aria-label", t("المصدر|Source"));
    source.add(new Option("Open Library", "open"));
    if (options.google) source.add(new Option("Google Books", "google"));
    source.onchange = () => {
      cancel();
      results.replaceChildren();
    };
    async function online() {
      cancel();
      const q = query.value.trim(),
        isbn = isbnOf(q);
      if (!q) return;
      if (
        !isbn &&
        (/^(?:ISBN|ردمك)/i.test(q) || /^[\p{N}\sXx-]{10,}$/u.test(q))
      ) {
        results.replaceChildren(
          node("small", t("رقم دولي غير صالح|Invalid ISBN")),
        );
        return;
      }
      const operation = (pending = new AbortController());
      const provider = source.selectedOptions[0].text;
      results.replaceChildren(node("small", t("جارٍ البحث…|Searching…")));
      try {
        const rows =
          source.value === "google"
            ? await google(isbn, isbn ? "" : q, "", operation.signal, true)
            : await shelfEditions(isbn, isbn ? "" : q, operation.signal);
        if (pending !== operation || signal.aborted || !panel.open) return;
        show(results, rankEditions(q, rows, provider, hints));
      } catch {
        if (pending === operation)
          results.replaceChildren(node("small", t("تعذّر البحث|Lookup failed")));
      }
    }
    body.append(
      query,
      button(t("بحث في المكتبة|Search library"), local),
      node(
        "small",
        t(
          "البحث عبر الإنترنت يرسل النص المعروض فقط إلى مصادر الكتب.|Online lookup sends only the displayed text to book sources.",
        ),
      ),
      source,
      button(t("بحث عبر الإنترنت|Search online"), online),
      results,
    );
    local();
  };
}

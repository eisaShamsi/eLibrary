import {
  collectionIndex,
  interests,
  fold,
  isbnKey,
  wishItem,
  wishText,
} from "./growth-match.js";
import { searchCatalog, editions } from "./growth-sources.js";
import { countText, dateText } from "./regional.js";
import "./growth.css";
const storage = "riwaq.growth.v1";
const node = (tag, text = "") => {
  const n = document.createElement(tag);
  n.textContent = text;
  return n;
};
function button(label, fn) {
  const b = node("button", label);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function link(text, url) {
  const a = node("a", text);
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}
function section(label) {
  const d = node("details");
  d.append(node("summary", label));
  return d;
}
function read() {
  return JSON.parse(
    localStorage.getItem(storage) || '{"follows":[],"checks":[]}',
  );
}
export async function growth({
  panel,
  rows,
  sets,
  t,
  db,
  write,
  fair,
  discover,
  openCopy,
  location,
  initial,
}) {
  panel(
    "تنمية المكتبة|Grow my library",
    `<div id="growth"><div class="growthNav"><button id="growthBack">${t("العودة إلى اكتشف|Back to Discover")}</button><button id="growthFair">${t("معرض الكتاب|Book fair")}</button></div>
 <div role="status"></div><div id="plans"></div>
 <form><label>${t("مجال البحث|Search field")}<select></select></label>
 <label>${t("عبارة البحث|Search term")}<input type="search" required maxlength="200" dir="auto"></label>
 <small>${t("عند الضغط على «بحث» تُرسل عبارة البحث فقط إلى Open Library وGoogle Books. نتائج المؤلف والناشر مرتّبة بالأحدث حسب المصدر.|Search sends only the term to Open Library and Google Books. Author and publisher results show newest first by source.")}</small>
 <div class="growthNav"><button class="primary">${t("بحث|Search")}</button><button type="button" id="follow">${t("متابعة|Follow")}</button></div></form>
 <div id="catalogResults"></div></div>`,
  );
  const root = document.querySelector("#growth"),
    q = (s) => root.querySelector(s),
    status = q("[role=status]"),
    area = q("#plans"),
    form = q("form"),
    kind = q("select"),
    input = q("input"),
    out = q("#catalogResults");
  const fail = t(
    "تعذّرت العملية. تحقق من المساحة وأعد فتح الأداة إذا تغيّرت البيانات.|Operation failed. Check storage and reopen if data changed.",
  );
  const labels = {
    author: t("المؤلف|Author"),
    publisher: t("الناشر|Publisher"),
    subject: t("الموضوع|Subject"),
    title: t("العنوان|Title"),
    q: t("الكل|All"),
  };
  for (const [k, label] of Object.entries(labels))
    kind.add(new Option(label, k));
  const books = rows(),
    match = collectionIndex(books),
    open = new Set();
  const wishList = () =>
    db.desk
      .where("id")
      .startsWith("wish:")
      .filter((w) => !w.deleted)
      .toArray();
  let wishes = await wishList(),
    session;
  if (!root.isConnected) return;
  q("#growthBack").onclick = () => {
    stop();
    discover();
  };
  q("#growthFair").onclick = () => {
    stop();
    fair();
  };
  function mutate(change) {
    try {
      const state = read();
      change(state);
      localStorage.setItem(storage, JSON.stringify(state));
      return true;
    } catch {
      status.textContent = fail;
      return false;
    }
  }
  function stop() {
    session?.abort();
    out.replaceChildren();
  }
  root.closest("dialog").addEventListener("close", stop, { once: true });
  function choose(type, term) {
    stop();
    kind.value = type;
    input.value = term;
    input.focus();
    form.scrollIntoView({ block: "center" });
  }
  form.oninput = stop;
  function group(id, label, count) {
    const d = section(label + " · " + countText(count));
    d.id = id;
    d.open = open.has(id);
    d.ontoggle = () => {
      if (d.isConnected) {
        if (d.open) open.add(id);
        else open.delete(id);
      }
    };
    area.append(d);
    return d;
  }
  function page(parent, items, make) {
    let i = 0;
    function more() {
      for (const item of items.slice(i, i + 15)) parent.append(make(item));
      i += 15;
      if (i < items.length) {
        const b = button(t("المزيد|More"), () => {
          b.remove();
          more();
        });
        parent.append(b);
      }
    }
    more();
  }
  function check(parent, item) {
    const hit = match(item);
    if (!hit.matches.length) {
      parent.append(
        node(
          "small",
          t(
            "لا تطابق مباشر. جرّب العنوان أيضًا.|No direct match. Try the title too.",
          ),
        ),
      );
      return;
    }
    const d = section(
      (hit.isbn
        ? t("رقم دولي مطابق في مكتباتي|Matching ISBN in my libraries")
        : hit.author
          ? t("تطابق العنوان والمؤلف|Title and author match")
          : t("عنوان مشابه أو طبعة أخرى|Similar title or another edition")) +
        " · " +
        countText(hit.matches.length),
    );
    d.className = "growthHit";
    page(d, hit.matches, (b) =>
      button(
        [b.title, b.author, b.edition, b.language, b.year, location(b)]
          .filter(Boolean)
          .join(" · "),
        () => openCopy(b),
      ),
    );
    parent.append(d);
  }
  function availability(parent, item) {
    const d = section(t("مقارنة التوفّر|Compare availability"));
    const term =
        item.isbn || [item.title, item.author].filter(Boolean).join(" "),
      k = fold(wishText(item));
    const sites = {
      WorldCat: "https://search.worldcat.org/search?q=",
      "Library of Congress": "https://www.loc.gov/search/?q=",
      "Open Library": "https://openlibrary.org/search?q=",
      "Google Books": "https://books.google.com/books?q=",
      "Amazon.ae": "https://www.amazon.ae/s?k=",
      "Barnes & Noble": "https://www.barnesandnoble.com/s/",
    };
    const links = node("div");
    links.className = "growthNav";
    for (const [site, url] of Object.entries(sites))
      links.append(link(site, url + encodeURIComponent(term)));
    d.append(
      node(
        "small",
        t(
          "افتح الفهارس والمتاجر ثم سجّل ما وجدته للمقارنة على هذا الجهاز. لا تُحدَّث النتائج تلقائياً.|Open catalogs and stores, then record your findings on this device. Local checks are not refreshed automatically.",
        ),
      ),
      links,
    );
    const field = node("label", t("المكتبة أو المتجر|Library or store")),
      shop = node("input"),
      state = node("select"),
      note = node("input"),
      price = node(
        "label",
        t("السعر والعملة أو ملاحظة|Price and currency or note"),
      ),
      records = node("div");
    field.append(shop);
    price.append(note);
    shop.maxLength = note.maxLength = 100;
    state.setAttribute("aria-label", t("التوفّر|Availability"));
    const options = [
      t("متاح|Available"),
      t("غير متاح|Unavailable"),
      t("للاستعارة|For loan"),
      t("للطلب|Order only"),
    ];
    options.forEach((v, i) => state.add(new Option(v, i)));
    function display() {
      records.replaceChildren();
      for (const c of read().checks.filter((c) => c.k === k)) {
        const line = node(
          "div",
          [c.site, options[c.choice], c.note, dateText(c.date)]
            .filter(Boolean)
            .join(" · "),
        );
        line.dir = "auto";
        line.append(
          button(t("إزالة|Remove"), () => {
            mutate((s) => (s.checks = s.checks.filter((r) => r.id !== c.id)));
            display();
          }),
        );
        records.append(line);
      }
    }
    d.ontoggle = () => {
      if (d.open) display();
    };
    d.append(
      records,
      field,
      state,
      price,
      button(t("سجّل نتيجة التحقق|Save availability check"), () => {
        if (!shop.value.trim()) {
          shop.focus();
          return;
        }
        const date = new Date();
        date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
        if (
          mutate((s) =>
            s.checks.unshift({
              k,
              site: shop.value.trim(),
              choice: state.selectedIndex,
              note: note.value.trim(),
              date: date.toISOString().slice(0, 10),
              id: crypto.randomUUID(),
            }),
          )
        ) {
          display();
          shop.value = note.value = "";
        }
      }),
    );
    parent.append(d);
  }
  function plan(parent, item) {
    const text = wishText(item),
      id = "wish:plan:" + fold(text);
    const buttonText = t("إلى قائمة المعرض|Add to fair list"),
      already = t("في قائمة المعرض|On fair list");
    const add = button(buttonText, async () => {
      add.disabled = true;
      try {
        const hit = collectionIndex(rows())(item);
        if (
          hit.matches.length &&
          !confirm(
            t(
              "لديك مقتنيات مطابقة. هل ترغب في نسخة إضافية؟|Matching items found. Do you want another copy?",
            ),
          )
        ) {
          add.disabled = false;
          return;
        }
        wishes = await wishList();
        if (!wishes.some((w) => w.id === id || fold(w.text) === fold(text))) {
          // Keep the work match for the fair without assigning a different edition's ISBN.
          const related = [
            ...new Set([...(item.ids || []), ...(item.relatedIds || [])]),
          ];
          const hints = [
            ...new Set([
              ...hit.matches
                .map((b) => isbnKey(b.isbn))
                .filter((code) => related.includes(code)),
              ...related,
            ]),
          ].slice(0, 24);
          const record = [...text.split("\n")];
          record[3] = String(item.work || "").replace(/[\r\n]/g, " ");
          record[4] = hints.join(" ");
          await write(id, { text: record.join("\n").trimEnd() }, "wishes");
        }
        wishes = await wishList();
        add.textContent = already;
        draw();
      } catch {
        add.disabled = false;
        add.textContent = fail;
      }
    });
    if (wishes.some((w) => w.id === id || fold(w.text) === fold(text))) {
      add.textContent = already;
      add.disabled = true;
    }
    parent.append(add);
  }
  function draw() {
    area.replaceChildren();
    const list = group("fairPlans", t("قائمة المعرض|Fair list"), wishes.length);
    page(list, wishes, (w) => {
      const item = wishItem(w),
        card = node("article");
      card.append(
        node("strong", wishText(item).split("\n").filter(Boolean).join(" · ")),
      );
      check(card, item);
      availability(card, item);
      card.append(
        button(t("فتح في معرض الكتاب|Open in book fair"), () => fair(w)),
      );
      return card;
    });
    const gaps = group(
      "planGaps",
      t("الأجزاء والأعداد المحتملة|Possible missing parts and issues"),
      sets.length,
    );
    gaps.append(
      node(
        "small",
        t(
          "حسب الترقيم المسجّل والناشر والطبعة. تحقّق من تسلسل الأجزاء قبل الاقتناء.|Based on recorded numbering, publisher and edition. Check the sequence before buying.",
        ),
      ),
    );
    page(gaps, sets, ([group, missing]) => {
      const first = group[0],
        name = first.series || first.work || first.title,
        d = section(
          [name, first.publisher, first.edition, countText(missing.length)]
            .filter(Boolean)
            .join(" · "),
        );
      d.ontoggle = () => {
        if (d.open && d.childElementCount === 1)
          page(d, missing, (n) => {
            const title = [
              name,
              t("الجزء|Part") + " " + String(n),
              first.edition,
              first.publisher,
            ]
              .filter(Boolean)
              .join(" · ");
            const row = node("article");
            row.append(button(title, () => choose("q", name + " " + n)));
            plan(row, { title });
            return row;
          });
      };
      return d;
    });
    const state = read(),
      follows = group(
        "follows",
        t("متابعاتي على هذا الجهاز|Following on this device"),
        state.follows.length,
      );
    follows.append(
      node(
        "small",
        t(
          "اختر متابعة ثم ابحث عن المستجدات منذ آخر بحث ناجح. لا فحص في الخلفية.|Choose a follow and search for results unseen since your last successful check. No background checks.",
        ),
      ),
    );
    page(follows, state.follows, (f) => {
      const row = node("div");
      row.className = "growthNav";
      row.append(
        button(labels[f.type] + " · " + f.term, () => choose(f.type, f.term)),
        button(t("إلغاء المتابعة|Unfollow"), () => {
          mutate((s) => (s.follows = s.follows.filter((x) => x.id !== f.id)));
          draw();
        }),
      );
      return row;
    });
    const tips = interests(books),
      suggestions = group(
        "taste",
        t("اقتراحات من مكتباتي|Suggestions from my libraries"),
        tips.length,
      );
    suggestions.append(
      node(
        "small",
        t(
          "أسماء متكررة مع وزن أكبر لتقييم 4 أو 5. اختر اسماً لاستكشاف أعمال أخرى أو أدخل موضوعاً يهمّك.|Frequent names, weighted toward ratings of 4 or 5. Choose a name to explore other works or enter a topic.",
        ),
      ),
    );
    for (const tip of tips)
      suggestions.append(
        button(
          labels[tip.type] + " · " + tip.term + " · " + countText(tip.count),
          () => choose(tip.type, tip.term),
        ),
      );
  }
  draw();
  if (initial) choose("q", initial.slice(0, 200));
  const followKey = () => kind.value + ":" + fold(input.value);
  q("#follow").onclick = () => {
    const id = followKey(),
      term = input.value.trim();
    if (!fold(term)) {
      input.focus();
      return;
    }
    if (
      mutate((s) => {
        if (!s.follows.some((x) => x.id === id))
          s.follows.unshift({ id, term, type: kind.value, seen: {} });
      })
    ) {
      open.add("follows");
      draw();
    }
  };
  function render(item, source, fresh, signal) {
    const card = node("article");
    card.append(link(item.title, item.url));
    if (fresh)
      card.append(node("b", t("ظهر حديثاً في النتائج|New to these results")));
    card.append(
      node(
        "small",
        [item.author, item.publisher, item.year, item.language, item.isbn]
          .filter(Boolean)
          .join(" · "),
      ),
    );
    const access = {
      public: t("قراءة مفتوحة|Open reading"),
      borrowable: t("للاستعارة|For loan"),
      FOR_SALE: t("للبيع|For sale"),
      FREE: t("مجاني|Free"),
    };
    if (access[item.access || item.sale])
      card.append(
        node(
          "b",
          [source, access[item.access || item.sale], item.country]
            .filter(Boolean)
            .join(" · "),
        ),
      );
    check(card, item);
    plan(card, item);
    availability(card, item);
    if (item.ids) {
      const d = section(t("الطبعات والترجمات|Editions and translations")),
        box = node("div");
      let offset = 0;
      const more = button(t("تحميل الطبعات|Load editions"), async () => {
        more.disabled = true;
        try {
          const result = await timed((s) => editions(item, offset, s), signal);
          for (const edition of result.items)
            if (edition.title)
              box.append(render(edition, source, false, signal));
          if (!box.childElementCount)
            box.append(node("small", t("لا توجد نتائج|No results")));
          offset += 12;
          more.hidden = !result.more;
          more.textContent = t("المزيد|More");
        } catch {
          more.textContent = t(
            "تعذّر تحميل المصدر. حاول لاحقاً.|Source unavailable. Try later.",
          );
        } finally {
          more.disabled = false;
        }
      });
      d.append(box, more);
      card.append(d);
    }
    return card;
  }
  async function timed(fn, signal) {
    const task = new AbortController(),
      abort = () => task.abort(),
      timer = setTimeout(abort, 15000);
    signal.addEventListener("abort", abort, { once: true });
    try {
      return await fn(task.signal);
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    stop();
    const term = input.value.trim(),
      type = kind.value,
      id = followKey();
    if (!fold(term)) return;
    session = new AbortController();
    const signal = session.signal;
    for (const source of ["Open Library", "Google Books"]) {
      const d = section(source),
        msg = node("small", t("جارٍ البحث…|Searching…"));
      d.open = true;
      d.append(msg);
      out.append(d);
      timed((s) => searchCatalog(source, type, term, s), signal)
        .then((items) => {
          if (signal.aborted || !root.isConnected) return;
          const seen = read().follows.find((x) => x.id === id)?.seen[source];
          const valid = items.filter(
            (v) => typeof v.title === "string" && v.title.trim(),
          );
          valid.sort(
            (a, b) =>
              Number(!!match(a).matches.length) -
              Number(!!match(b).matches.length),
          );
          for (const item of valid)
            d.append(
              render(item, source, seen && !seen.includes(item.url), signal),
            );
          msg.textContent = valid.length
            ? t(
                "غير المطابق أولاً · راجع الطبعات قبل الاقتناء|Unmatched first · review editions before buying",
              )
            : t("لا توجد نتائج|No results");
          if (valid.length && read().follows.some((x) => x.id === id))
            mutate((state) => {
              const f = state.follows.find((x) => x.id === id);
              if (f)
                f.seen[source] = [
                  ...new Set([...valid.map((i) => i.url), ...(seen || [])]),
                ].slice(0, 200);
            });
        })
        .catch((err) => {
          msg.textContent =
            err.message === "429"
              ? t(
                  "بلغ المصدر حد الطلبات. جرّب لاحقاً.|Source request limit reached. Try later.",
                )
              : t(
                  "تعذّر تحميل المصدر. حاول لاحقاً.|Source unavailable. Try later.",
                );
        });
    }
  };
}

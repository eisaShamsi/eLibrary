import {identityBackup} from "./identity-backup.js";
import { identities } from "./identities.js";
import { countText } from "./regional.js";
import { searchKey } from "./passages.js";
import { directory } from "./public-libraries.js";
import "./knowledge.css";

const roles = {
  author: "المؤلفون|Authors",
  translator: "المترجمون|Translators",
  contributors: "المحققون والمساهمون|Editors and contributors",
  publisher: "دور النشر|Publishers",
  work: "الأعمال والطبعات|Works and editions",
};
const names = (value) =>
  String(value || "")
    .split(/[;؛\n]+/u)
    .map((s) => s.trim())
    .filter(Boolean);
const exact = (s) => s.normalize("NFC").replace(/\s+/gu, " ").trim();
const fold = (s) => searchKey(s).trim();
export function directoryEntries(rows, role) {
  const entries = new Map();
  for (const b of rows) {
    const labels =
      role === "work"
        ? [b.work || b.title]
        : role === "publisher"
          ? [b.publisher]
          : names(b[role]);
    for (const label of new Set(labels.filter(Boolean).map(exact))) {
      if (!label) continue;
      // Group literal credits, never infer identities from folded spellings.
      const key = JSON.stringify([
        label,
        role === "work" ? exact(b.author || "") : "",
      ]);
      if (!entries.has(key))
        entries.set(key, {
          label,
          by: role === "work" ? b.author : "",
          books: [],
          aliases: new Set(),
        });
      const group = entries.get(key);
      group.books.push(b);
      if (role === "author" && labels.length === 1)
        for (const a of names(b.authority)) group.aliases.add(a);
    }
  }
  return [...entries.values()].map((g) => ({
    ...g,
    search: fold([g.label, g.by, ...g.aliases].join(" ")),
  }));
}
function action(text, fn) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = text;
  btn.onclick = fn;
  return btn;
}
function node(tag, text) {
  const el = document.createElement(tag);
  el.dir = "auto";
  el.textContent = text;
  return el;
}
function link(label, url) {
  const a = node("a", label);
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}
const sources = {
  "Open Library": (q, role) => {
    const url = new URL("https://openlibrary.org/search.json");
    url.searchParams.set(
      ["author", "publisher"].includes(role)
        ? role
        : role === "work"
          ? "title"
          : "q",
      q,
    );
    url.searchParams.set("limit", "12");
    url.searchParams.set(
      "fields",
      "key,title,author_name,first_publish_year,isbn",
    );
    return [
      url,
      (data) =>
        data.docs.slice(0, 12).map((x) => ({
          title: x.title,
          by: x.author_name?.join("، "),
          year: x.first_publish_year,
          ids: x.isbn,
          url: /^\/works\/OL\d+W$/.test(x.key)
            ? "https://openlibrary.org" + x.key
            : url.href,
        })),
    ];
  },
  "Google Books": (q, role) => {
    const url = new URL("https://www.googleapis.com/books/v1/volumes");
    const prefix = {
      author: "inauthor:",
      publisher: "inpublisher:",
      work: "intitle:",
    }[role];
    url.searchParams.set("q", prefix ? prefix + '"' + q + '"' : q);
    url.searchParams.set("maxResults", "12");
    return [
      url,
      (data) =>
        (data.items || []).slice(0, 12).map(({ id, volumeInfo: x }) => ({
          title: x.title,
          by: x.authors?.join("، "),
          publisher: x.publisher,
          year: x.publishedDate,
          ids: x.industryIdentifiers?.map((v) => v.identifier),
          url: "https://books.google.com/books?id=" + encodeURIComponent(id),
        })),
    ];
  },
  Crossref: (q, role) => {
    const url = new URL("https://api.crossref.org/works");
    url.searchParams.set(
      role === "author"
        ? "query.author"
        : role === "work"
          ? "query.title"
          : "query",
      q,
    );
    url.searchParams.set("rows", "12");
    return [
      url,
      (data) =>
        data.message.items.slice(0, 12).map((x) => ({
          title: x.title?.[0],
          by: x.author
            ?.map((a) => [a.given, a.family].filter(Boolean).join(" "))
            .join("، "),
          publisher: x.publisher,
          year: x.published?.["date-parts"]?.[0]?.[0],
          ids: x.ISBN,
          url: "https://doi.org/" + encodeURI(x.DOI),
        })),
    ];
  },
};
const isbn = (s) =>
  String(s || "")
    .replace(/[\s-]/g, "")
    .toUpperCase();
export function knowledge({
  panel,
  openPanel,
  all,
  t,
  list,
  openCopy,
  connected,
  location,
  back,
}) {
  panel(
    "دليل المعرفة|Knowledge directory",
    `<section id="knowledge">
 <div class="kTabs"><button id="localBrowse">${t("مكتباتي|My libraries")}</button><button id="worldBrowse">${t("بحث عالمي|Global search")}</button></div>
 <form><label>${t("الفئة|Category")}<select id="creditType"></select></label>
 <label>${t("بحث|Search")}<input type="search" id="creditQuery" dir="auto" maxlength="200" autocomplete="off"></label>
 <div id="remoteOptions" hidden><small>${t("يُرسل نص البحث فقط إلى المصادر المحددة عند الضغط على بحث. تفتح الروابط الخارجية في نافذة جديدة.|Only the query is sent to selected sources when you search. External links open in a new window.")}</small>
 <div class="providers"></div><button class="primary">${t("بحث في المصادر المحددة|Search selected sources")}</button></div></form>
 <small role="status"></small><div id="creditList"></div>
 <button id="emiratesBrowse">${t("مكتبات الإمارات|UAE libraries")}</button><button id="backDiscover">${t("العودة إلى اكتشف|Back to Discover")}</button></section>`,
  );
  const root = document.querySelector("#knowledge"),
    q = (s) => root.querySelector(s),
    role = q("select"),
    input = q("#creditQuery"),
    out = q("#creditList"),
    status = q("[role=status]"),
    options = q("#remoteOptions");
  const cache = new Map(),
    collator = new Intl.Collator(document.documentElement.lang, {
      numeric: true,
    }),
    ids = new Set(all.map((b) => isbn(b.isbn)).filter(Boolean));
  let world = false,
    controller;
  for (const name of Object.keys(sources)) {
    const label = document.createElement("label"),
      check = document.createElement("input");
    check.type = "checkbox";
    check.value = name;
    check.checked = true;
    label.append(check, name);
    q(".providers").append(label);
  }
  const publishers = document.createElement("details");
  publishers.id = "publisherDirectory";
  publishers.append(
    node("summary", t("دليل ناشرين حول العالم|Publishers around the world")),
  );
  for (const [region, label, site] of [
    ["AE", "منشورات القاسمي", "alqasimipublications.com"],
    ["AE", "كلمات", "kalimatgroup.ae"],
    ["AE", "دار روايات", "rewayat.ae"],
    ["EG", "دار الشروق", "shorouk.com"],
    ["LB", "دار الساقي", "daralsaqi.com"],
    ["GB", "Oxford University Press", "global.oup.com"],
    ["GB", "Cambridge University Press", "www.cambridge.org"],
    ["US", "Penguin Random House", "www.penguinrandomhouse.com"],
    ["US", "Harvard University Press", "www.hup.harvard.edu"],
    ["FR", "Gallimard", "www.gallimard.fr"],
    ["ES", "Editorial Planeta", ""],
    ["DE", "Springer", ""],
    ["JP", "講談社", "www.kodansha.co.jp"],
    ["IN", "National Book Trust", "www.nbtindia.gov.in"],
    ["ZA", "Wits University Press", ""],
    ["BR", "Companhia das Letras", ""],
    ["AU", "Allen & Unwin", "www.allenandunwin.com"],
  ]) {
    const line = document.createElement("div");
    line.append(
      action(region + " · " + label, () => {
        publishers.open = false;
        mode(true, "publisher", label);
      }),
      ...(site ? [link(site + " ↗", "https://" + site + "/")] : []),
    );
    publishers.append(line);
  }
  q("form").after(publishers);
  function clear() {
    controller?.abort();
    out.replaceChildren();
    status.textContent = "";
  }
  function mode(remote, type, term = "") {
    clear();
    world = remote;
    q("#localBrowse").setAttribute("aria-pressed", String(!remote));
    q("#worldBrowse").setAttribute("aria-pressed", String(remote));
    options.hidden = !remote;
    role.replaceChildren();
    if (remote) role.add(new Option(t("الكل|All"), "all"));
    for (const [key, label] of Object.entries(roles))
      role.add(new Option(t(label), key));
    if (type) role.value = type;
    input.value = term;
    if (!remote) browse();
    else input.focus();
  }
  function profile(group) {
    clear();
    const { books, label, aliases } = group;
    const title = node("h3", label);
    out.append(action(t("العودة إلى الدليل|Back to directory"), browse), title);
    if (aliases.size) out.append(node("small", [...aliases].join(" · ")));
    out.append(
      node(
        "small",
        t(
          "قد تتشابه الأسماء. لا يغيّر هذا التجميع بطاقاتك.|Names can coincide. Grouping does not change your records.",
        ),
      ),
    );
    out.append(
      action(t("استكشف أعمالاً أخرى|Explore other works"), () =>
        mode(true, role.value, label),
      ),
    );
    if (["author", "translator", "contributors"].includes(role.value))
      identities({
        out,
        books,
        all,
        name: label,
        role: role.value,
        t,
        node,
        link,
        action,
        list,
        openCopy,
        names,
        exact,
        location,
      });
    const linked = new Set(
        books.map((b) => connected.get(b.syncId)).filter(Boolean),
      ),
      own = new Set(books);
    const extra = all.filter(
      (b) => !own.has(b) && linked.has(connected.get(b.syncId)),
    );
    const related = new Map();
    for (const b of books)
      for (const r of Object.keys(roles)) {
        if (r === role.value || r === "work") continue;
        for (const name of r === "publisher" ? [b.publisher] : names(b[r]))
          if (name) related.set(JSON.stringify([r, name]), [r, name]);
      }
    if (related.size) {
      const d = document.createElement("details");
      d.append(
        node(
          "summary",
          t("أشخاص وناشرون مرتبطون|Related people and publishers") +
            " · " +
            countText(related.size),
        ),
      );
      d.ontoggle = () => {
        if (!d.open || d.childElementCount > 1) return;
        for (const [r, name] of related.values())
          d.append(
            action(t(roles[r]) + " · " + name, () => mode(false, r, name)),
          );
      };
      out.append(d);
    }
    const show = (heading, rows) => {
      const section = document.createElement("div");
      out.append(node("h4", heading + " · " + countText(rows.length)), section);
      list(
        section,
        rows
          .slice()
          .sort((a, b) =>
            collator.compare(
              [a.work || a.title, a.edition, a.part].join(),
              [b.work || b.title, b.edition, b.part].join(),
            ),
          ),
        openCopy,
        (b) =>
          [
            b.language,
            b.work,
            b.series,
            b.volumes && t("عدد المجلدات|Volumes") + " " + b.volumes,
            b.contributors,
          ]
            .filter(Boolean)
            .join(" · "),
      );
    };
    show(t("مقتنيات مطابقة|Matching items"), books);
    if (extra.length) show(t("نسخ مرتبطة يدوياً|Manually linked copies"), extra);
    out.append(
      node(
        "small",
        t(
          "لربط ترجمة أو طبعة، افتح بطاقتها واختر ربط النسخ والطبعات ثم احفظ.|To link a translation or edition, open its record, link the copies and save.",
        ),
      ),
    );
    title.tabIndex = -1;
    title.focus();
  }
  function browse() {
    clear();
    if (world) return;
    if (!cache.has(role.value))
      cache.set(
        role.value,
        directoryEntries(all, role.value).sort((a, b) =>
          collator.compare(a.label, b.label),
        ),
      );
    const term = fold(input.value),
      rows = cache.get(role.value).filter((g) => g.search.includes(term));
    status.textContent =
      t("في جميع المكتبات|Across all libraries") +
      " · " +
      countText(rows.length);
    let i = 0;
    function more() {
      for (const g of rows.slice(i, i + 40)) {
        const btn = action("", () => profile(g));
        btn.className = "kRow";
        btn.append(
          node("span", [g.label, g.by].filter(Boolean).join(" · ")),
          node("bdi", countText(g.books.length)),
        );
        out.append(btn);
      }
      i += 40;
      if (i < rows.length) {
        const btn = action(t("المزيد|More"), () => {
          btn.remove();
          more();
        });
        out.append(btn);
      }
    }
    more();
  }
  async function lookup() {
    clear();
    const term = input.value.trim();
    if (!term) {
      input.focus();
      return;
    }
    const encoded = encodeURIComponent(term);
    const links = document.createElement("div");
    links.className = "kLinks";
    for (const [name, base] of Object.entries({
      WorldCat: "https://search.worldcat.org/search?q=",
      "Library of Congress": "https://www.loc.gov/search/?q=",
      "Harvard Library":
        "https://hollis.harvard.edu/primo-explore/search?vid=HVD2&query=any,contains,",
      "Stanford Libraries": "https://searchworks.stanford.edu/catalog?q=",
      "Amazon.ae": "https://www.amazon.ae/s?k=",
      "Barnes & Noble": "https://www.barnesandnoble.com/s/",
      "Google Books": "https://books.google.com/books?q=",
    }))
      links.append(link(name, base + encoded));
    out.append(links);
    controller = new AbortController();
    const { signal } = controller,
      selected = [...options.querySelectorAll("input:checked")];
    let total = 0,
      complete = 0;
    const progress = () =>
      (status.textContent =
        t("المصادر|Sources") +
        " " +
        complete +
        "/" +
        selected.length +
        " · " +
        t("النتائج|Results") +
        " " +
        countText(total));
    progress();
    await Promise.all(
      selected.map(async (check) => {
        const name = check.value,
          section = document.createElement("section"),
          state = node("small", "…");
        section.append(node("h4", name), state);
        out.append(section);
        const request = new AbortController(),
          abort = () => request.abort(),
          timer = setTimeout(abort, 14000);
        signal.addEventListener("abort", abort, { once: true });
        try {
          const [url, parse] = sources[name](term, role.value);
          const res = await fetch(url, {
            signal: request.signal,
            credentials: "omit",
            referrerPolicy: "no-referrer",
          });
          if (res.status === 429) {
            state.textContent = t(
              "بلغ المصدر حد الطلبات. جرّب لاحقاً.|Source request limit reached. Try later.",
            );
            return;
          }
          if (!res.ok) throw Error();
          const rows = parse(await res.json()).filter(
            (x) => typeof x.title === "string" && x.title.trim(),
          );
          if (signal.aborted) return;
          for (const x of rows) {
            const box = document.createElement("article");
            box.append(
              link(x.title, x.url),
              node(
                "small",
                [x.by, x.publisher, x.year].filter(Boolean).join(" · "),
              ),
            );
            if (x.ids?.some((v) => ids.has(isbn(v))))
              box.append(
                node(
                  "strong",
                  t("رقم دولي مطابق في مكتباتي|Matching ISBN in my libraries"),
                ),
              );
            section.append(box);
          }
          total += rows.length;
          state.textContent = rows.length
            ? countText(rows.length)
            : t("لا توجد نتائج|No results");
        } catch {
          state.textContent = t("تعذّر الاتصال بالمصدر|Source unavailable");
        } finally {
          clearTimeout(timer);
          signal.removeEventListener("abort", abort);
          complete++;
          if (!signal.aborted) progress();
        }
      }),
    );
  }
  q("#localBrowse").onclick = () => mode(false);
  q("#worldBrowse").onclick = () => mode(true);
  q("#backDiscover").onclick = () => {
    clear();
    back();
  };
  q("#emiratesBrowse").onclick = () => {
    clear();
    directory(openPanel, t);
  };
  q("form").oninput = browse;
  q("form").onsubmit = (e) => {
    e.preventDefault();
    if (world) lookup();
    else browse();
  };
  root
    .closest("dialog")
    .addEventListener("close", () => controller?.abort(), { once: true });
  mode(false);
  identityBackup(root,all,t);
}

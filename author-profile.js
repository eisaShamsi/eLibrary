import { searchKey } from "./passages.js";
import { countText } from "./regional.js";
const wiki = "https://www.wikidata.org/wiki/";
async function json(url) {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
    if (!response.ok) throw Error();
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}
async function entities(ids, props, languages) {
  const params = new URLSearchParams({
    action: "wbgetentities",
    ids: ids.join("|"),
    props,
    format: "json",
    origin: "*",
    languages,
  });
  const data = await json("https://www.wikidata.org/w/api.php?" + params);
  if (!data.entities) throw Error();
  return data.entities;
}
const fields = {
  P27: "الجنسية|Citizenship",
  P106: "المهنة|Occupation",
  P101: "مجال العمل|Field of work",
  P135: "التيار الفكري أو الفني|Movement",
  P2348: "الحقبة|Historical period",
  P136: "النوع الأدبي|Genre",
  P737: "تأثر بـ|Influenced by",
  P800: "أعمال بارزة|Notable works",
};
const roles = {
  author: "المؤلفون|Authors",
  translator: "المترجمون|Translators",
  contributors: "المحققون والمساهمون|Editors and contributors",
  publisher: "دور النشر|Publishers",
};

export function authorProfile({
  host,
  name,
  book,
  related,
  all,
  links,
  names,
  t,
  action,
  node,
  link,
  openCopy,
}) {
  const panel = document.createElement("details");
  panel.className = "authorProfile";
  panel.append(
    node(
      "summary",
      t("الملف المعرفي وخريطة العلاقات|Author profile and relationship map"),
    ),
  );
  host.append(panel);
  panel.ontoggle = () => {
    if (!panel.open || panel.children.length > 1) return;
    const owned = [book, ...related.keys()];
    const map = node("div", "");
    map.className = "creditTree";
    const hub = node("strong", name);
    const edges = node("div", ""),
      people = node("div", ""),
      match = node("div", "");
    map.append(hub, edges, people, match);
    panel.append(
      node(
        "small",
        t(
          "من مكتباتي · المقتنى المحدد والروابط المعتمدة. اختر عملاً ثم اسماً لتتبّع العلاقات حسب نص البطاقة.|My libraries · selected item and confirmed links. Pick a work and a credit to trace matching names.",
        ),
      ),
      map,
    );
    function credits(b, r) {
      return r === "publisher" ? [b.publisher].filter(Boolean) : names(b[r]);
    }
    const title = (b) =>
      [b.title, b.edition, b.year].filter(Boolean).join(" · ");
    function focusWork(b) {
      for (const el of edges.children)
        el.setAttribute("aria-pressed", String(el.dataset.item === b.syncId));
      people.replaceChildren();
      match.replaceChildren();
      for (const r of Object.keys(roles))
        for (const who of new Set(credits(b, r))) {
          const btn = action(t(roles[r]) + " · " + who, () => {
            for (const el of people.children)
              el.setAttribute("aria-pressed", String(el === btn));
            const rows = all.filter((x) => credits(x, r).includes(who));
            match.replaceChildren(
              node(
                "small",
                t("تطابق الاسم فقط|Name matches only") +
                  " · " +
                  countText(rows.length),
              ),
            );
            page(rows, match, (x) => action(title(x), () => openCopy(x)));
          });
          people.append(btn);
        }
    }
    function page(items, parent, make) {
      let i = 0;
      function more() {
        for (const x of items.slice(i, i + 15)) parent.append(make(x));
        i += 15;
        if (i < items.length) {
          const btn = action(t("المزيد|More"), () => {
            btn.remove();
            more();
          });
          parent.append(btn);
        }
      }
      more();
    }
    page(owned, edges, (b) => {
      const el = action(title(b), () => focusWork(b));
      el.dataset.item = b.syncId;
      return el;
    });
    focusWork(book);
    const qid = links.find((l) => l.source === "Wikidata")?.value;
    if (!qid) {
      panel.append(
        node(
          "small",
          t(
            "اعتمد معرّف Wikidata لهذا المقتنى لعرض السيرة.|Confirm a Wikidata ID for this item to view the biography.",
          ),
        ),
      );
      return;
    }
    const report = node("div", "");
    report.className = "authorFacts";
    report.setAttribute("aria-live", "polite");
    const busy = t("جارٍ البحث…|Searching…"),
      fail = t("تعذّر تحميل المصدر. حاول لاحقاً.|Source unavailable. Try later.");
    const load = action(
      t("تحميل السيرة والأعمال|Load biography and works"),
      async () => {
        load.disabled = true;
        report.replaceChildren(node("small", busy));
        try {
          const lang = document.documentElement.lang.split("-")[0],
            languages = [...new Set([lang, "en", "ar", "fr", "es"])].join("|");
          const data = (
            await entities(
              [qid],
              "labels|descriptions|claims|sitelinks",
              languages,
            )
          )[qid];
          if (!data || data.missing !== undefined) throw Error();
          const label = (obj) =>
            (obj?.[lang] || obj?.en || Object.values(obj || {})[0])?.value;
          const claims = (prop) =>
            (data.claims?.[prop] || []).filter(
              (c) => c.rank !== "deprecated" && c.mainsnak?.datavalue,
            );
          const value = (c) => c?.mainsnak.datavalue.value;
          const source = (prop) =>
            link("Wikidata · " + prop, wiki + qid + "#" + prop);
          const evidence = (c) =>
            t(
              c.references?.length
                ? "له مراجع في المصدر|References listed"
                : "دون مرجع مرفق|No reference listed",
            );
          const head = node("strong", label(data.labels) || name);
          report.replaceChildren(
            head,
            node("small", label(data.descriptions) || ""),
            link("Wikidata · " + qid, wiki + qid),
          );
          const bio = node("div", ""),
            facts = node("div", ""),
            works = node("div", "");
          report.append(bio, facts, works);
          const titles = new Set(
            owned
              .flatMap((b) => [b.title, b.work])
              .filter(Boolean)
              .map((x) => searchKey(x).trim()),
          );
          const comparison = (title) =>
            node(
              "small",
              t(
                titles.has(searchKey(title).trim())
                  ? "عنوان مطابق ضمن المقتنيات المرتبطة|Title match among linked items"
                  : "لم يظهر ضمن العناوين المرتبطة|No linked title match",
              ),
            );
          const site = [lang, "en", "ar", "fr", "es"].find(
            (code) => data.sitelinks?.[code + "wiki"]?.title,
          );
          async function biography() {
            const image = claims("P18")[0];
            if (image && typeof value(image) === "string") {
              const file = encodeURIComponent(
                value(image).replaceAll(" ", "_"),
              );
              const img = document.createElement("img");
              img.alt = label(data.labels) || name;
              img.referrerPolicy = "no-referrer";
              img.onerror = () => img.remove();
              img.src =
                "https://commons.wikimedia.org/wiki/Special:FilePath/" +
                file +
                "?width=240";
              bio.append(
                img,
                link(
                  "Wikimedia Commons",
                  "https://commons.wikimedia.org/wiki/File:" + file,
                ),
                source("P18"),
                node("small", evidence(image)),
              );
            }
            if (!site) return;
            const article = data.sitelinks[site + "wiki"].title;
            const base = "https://" + site + ".wikipedia.org";
            const a = link(
              "Wikipedia · " + site,
              base + "/wiki/" + encodeURIComponent(article),
            );
            bio.append(a);
            try {
              const params = new URLSearchParams({
                action: "query",
                format: "json",
                origin: "*",
                prop: "extracts",
                exintro: "1",
                explaintext: "1",
                titles: article,
                redirects: "1",
              });
              const res = await json(base + "/w/api.php?" + params);
              const text = Object.values(res.query.pages)[0].extract;
              if (text) {
                const p = node(
                  "p",
                  text.length > 1000 ? text.slice(0, 1000) + "…" : text,
                );
                p.lang = site;
                bio.insertBefore(p, a);
              }
            } catch {
              bio.append(node("small", fail));
            }
          }
          async function details() {
            const items = Object.keys(fields).flatMap((prop) =>
              claims(prop)
                .filter((c) => /^Q[1-9]\d*$/.test(value(c)?.id))
                .slice(0, 6)
                .map((c) => ({ prop, c, id: value(c).id })),
            );
            if (!items.length) return;
            let labels = {};
            try {
              labels = await entities(
                [...new Set(items.map((x) => x.id))],
                "labels",
                languages,
              );
            } catch {
              facts.append(node("small", fail));
            }
            for (const { prop, c, id } of items) {
              const row = node("div", ""),
                title = label(labels[id]?.labels);
              row.append(
                node("b", t(fields[prop])),
                link(title || id, wiki + id),
                source(prop),
                node("small", evidence(c)),
              );
              if (prop === "P800" && title) row.append(comparison(title));
              facts.append(row);
            }
          }
          async function bibliography() {
            const ol = claims("P648").find((c) => /^OL\d+A$/.test(value(c)));
            if (!ol) return;
            const base = "https://openlibrary.org/authors/" + value(ol);
            works.append(
              link("Open Library · " + value(ol), base),
              source("P648"),
              node("small", evidence(ol)),
            );
            let offset = 0;
            const next = action(
              t("عرض أعمال أخرى|Show more works"),
              async () => {
                next.disabled = true;
                try {
                  const res = await json(
                    base + "/works.json?limit=20&offset=" + offset,
                  );
                  for (const entry of res.entries) {
                    if (
                      !/^\/works\/OL\d+W$/.test(entry.key) ||
                      typeof entry.title !== "string"
                    )
                      continue;
                    const row = node("div", "");
                    row.append(
                      link(entry.title, "https://openlibrary.org" + entry.key),
                      comparison(entry.title),
                    );
                    works.insertBefore(row, next);
                  }
                  offset += res.entries.length;
                  next.hidden = res.entries.length < 20 || offset >= res.size;
                  if (!offset)
                    works.append(node("small", t("لا توجد نتائج|No results")));
                } catch {
                  next.textContent = fail;
                } finally {
                  next.disabled = false;
                }
              },
            );
            works.append(next);
            next.click();
          }
          await Promise.all([biography(), details(), bibliography()]);
        } catch {
          report.replaceChildren(node("small", fail));
        } finally {
          load.disabled = false;
        }
      },
    );
    panel.append(
      node(
        "small",
        t(
          "طلب اختياري من Wikidata وWikipedia وCommons وOpen Library. تُرسل معرّفات عامة وعناوين صفحات فقط. مقارنة العناوين تقريبية، وقد تختلف الترجمات. وجود مرجع لا يضمن الدقة.|Optional lookup on Wikidata, Wikipedia, Commons and Open Library. Only public IDs and page titles are sent. Title matching may miss translations. References do not guarantee accuracy.",
        ),
      ),
      load,
      report,
    );
  };
}

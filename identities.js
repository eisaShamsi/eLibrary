import Dexie from "dexie";

// Independent local annotations. Never write to a catalog or cloud record.
const db = new Dexie("riwaq-identities");
db.version(1).stores({ links: "[book+role+name+source],[source+value]" });
const sources = {
  Wikidata: ["https://www.wikidata.org/wiki/", ""],
  VIAF: ["https://viaf.org/viaf/", "P214"],
  ISNI: ["https://isni.org/isni/", "P213"],
  ORCID: ["https://orcid.org/", "P496"],
};

export function identifier(source, input) {
  let id = String(input)
    .normalize("NFKC")
    .trim()
    .replace(/[٠-٩]/g, (x) => x.charCodeAt(0) - 1632)
    .replace(/[۰-۹]/g, (x) => x.charCodeAt(0) - 1776);
  const prefix = sources[source][0];
  if (id.startsWith(prefix)) id = id.slice(prefix.length).replace(/\/$/, "");
  id = id.toUpperCase();
  if (source === "Wikidata") return /^Q[1-9]\d{0,14}$/.test(id) ? id : "";
  if (source === "VIAF") return /^[1-9]\d{0,21}$/.test(id) ? id : "";
  // ISNI and ORCID both use ISO 7064 MOD 11-2.
  id = id.replace(/[\s-]/g, "");
  if (!/^\d{15}[0-9X]$/.test(id)) return "";
  let total = 0;
  for (const n of id.slice(0, 15)) total = ((total + Number(n)) * 2) % 11;
  const check = (12 - total) % 11;
  if (id[15] !== (check === 10 ? "X" : String(check))) return "";
  return source === "ORCID" ? id.match(/.{4}/g).join("-") : id;
}

export function identities({
  out,
  books,
  all,
  name,
  role,
  t,
  node,
  link,
  action,
  list,
  openCopy,
  names,
  exact,
  location,
}) {
  const box = document.createElement("details");
  box.id = "identities";
  box.append(node("summary", t("الهوية الببليوغرافية|Bibliographic identity")));
  out.append(box);
  box.ontoggle = () => {
    if (!box.open || box.children.length > 1) return;
    const make = (tag) => document.createElement(tag);
    const select = make("select"),
      editor = make("section");
    const catalog = new Map(all.map((b) => [b.syncId, b]));
    const caption = node(
      "label",
      t(
        "اختر المقتنى الذي يخص هذا الشخص|Choose the item credited to this person",
      ),
    );
    caption.append(select);
    select.add(new Option(t("اختر مقتنى|Choose an item"), ""));
    books.forEach((b, i) => {
      if (b.syncId)
        select.add(
          new Option(
            [b.title, b.year, b.edition, location(b), b.syncId.slice(-6)]
              .filter(Boolean)
              .join(" · "),
            String(i),
          ),
        );
    });
    box.append(
      node(
        "small",
        t(
          "الروابط محلية لهذا المقتنى والدور فقط. لا تدخل في المزامنة أو النسخ الاحتياطية.|Links stay on this device for this item and role only. Sync and backups exclude them.",
        ),
      ),
      caption,
      editor,
    );
    let request;
    select.onchange = () => {
      request?.abort();
      editor.replaceChildren();
      const book = books[select.value];
      if (!book) return;
      const scope = [book.syncId, role, name];
      const saved = make("section"),
        search = make("section"),
        results = make("section"),
        manual = make("section"),
        preview = make("section");
      const status = node("small", "");
      status.setAttribute("role", "status");
      const current = () => saved.isConnected;
      editor.append(saved, search, results, manual, preview, status);
      const failure = () => {
        status.textContent = t(
          "تعذّر الوصول إلى الروابط المحلية. تحقّق من مساحة التخزين.|Cannot access local links. Check device storage.",
        );
      };
      const record = (source, value) =>
        link(source + " · " + value, sources[source][0] + value);
      async function refresh() {
        const links = await db.links.bulkGet(
          Object.keys(sources).map((s) => [...scope, s]),
        );
        const related = new Map(),
          cards = [];
        for (const row of links.filter(Boolean)) {
          const { source, value } = row;
          const card = make("article");
          card.append(
            record(source, value),
            action(t("فك الربط|Unlink"), async () => {
              if (
                !confirm(
                  t(
                    "فك هذا الرابط عن المقتنى؟|Remove this link from the item?",
                  ),
                )
              )
                return;
              try {
                await db.transaction("rw", db.links, async () => {
                  const key = [...scope, source];
                  if ((await db.links.get(key))?.value === value)
                    await db.links.delete(key);
                });
                preview.replaceChildren();
                status.textContent = "";
                await refresh();
              } catch {
                failure();
              }
            }),
          );
          cards.push(card);
          const matches = await db.links
            .where("[source+value]")
            .equals([source, value])
            .toArray();
          for (const m of matches) {
            const b = catalog.get(m.book);
            if (b && b !== book && names(b[m.role]).map(exact).includes(m.name))
              related.set(b, m.name);
          }
        }
        saved.replaceChildren(...cards);
        if (related.size) {
          const rows = make("div");
          saved.append(
            node(
              "h4",
              t(
                "مقتنيات تشترك في معرّف معتمد|Items sharing a confirmed identifier",
              ),
            ),
            rows,
          );
          list(rows, [...related.keys()], openCopy, (b) => related.get(b));
        }
      }
      refresh().catch(failure);
      function propose(source, value) {
        preview.replaceChildren();
        status.textContent = "";
        if (!value) {
          status.textContent = t(
            "تحقّق من صيغة المعرّف ورقم التحقق.|Check the identifier format and check digit.",
          );
          return;
        }
        const card = make("article");
        card.append(
          node("strong", name),
          node("span", book.title),
          record(source, value),
          node(
            "small",
            t(
              "راجع سجل المصدر قبل الاعتماد. صحة الصيغة لا تثبت هوية الشخص.|Review the source record before confirming. Valid formatting does not prove identity.",
            ),
          ),
          action(t("اعتماد هذا الرابط|Confirm this link"), async () => {
            if (!current()) return;
            try {
              const key = [...scope, source];
              const existing = await db.links.get(key);
              if (existing && existing.value !== value) {
                status.textContent = t(
                  "فك الرابط الحالي لهذا المصدر أولاً.|Unlink the current identifier for this source first.",
                );
                return;
              }
              if (!existing && current())
                await db.links.add({
                  book: book.syncId,
                  role,
                  name,
                  source,
                  value,
                });
              preview.replaceChildren();
              await refresh();
              status.textContent = t(
                "تم اعتماد الرابط محلياً.|Link confirmed locally.",
              );
            } catch {
              failure();
            }
          }),
        );
        preview.append(card);
        card.tabIndex = -1;
        card.focus();
      }
      const provider = make("select"),
        input = make("input");
      for (const s of Object.keys(sources)) provider.add(new Option(s, s));
      provider.setAttribute("aria-label", t("مصدر المعرّف|Identifier source"));
      input.dir = "ltr";
      input.maxLength = 160;
      const field = node(
        "label",
        t("المعرّف أو رابط السجل|Identifier or record URL"),
      );
      field.append(input);
      manual.append(
        provider,
        field,
        action(t("معاينة الرابط|Preview link"), () =>
          propose(provider.value, identifier(provider.value, input.value)),
        ),
      );
      manual.oninput = () => preview.replaceChildren();
      const query = make("input");
      query.dir = "auto";
      query.maxLength = 160;
      query.value = name.slice(0, 160);
      const title = node(
        "label",
        t("البحث بالاسم في Wikidata|Search Wikidata by name"),
      );
      title.append(query);
      const lang = document.documentElement.lang.split("-")[0] || "en";
      async function fetchWiki(params, render) {
        request?.abort();
        const task = (request = new AbortController()),
          timer = setTimeout(() => task.abort(), 15000);
        results.replaceChildren(node("small", t("جارٍ البحث…|Searching…")));
        preview.replaceChildren();
        status.textContent = "";
        try {
          const url = new URL("https://www.wikidata.org/w/api.php");
          url.search = new URLSearchParams({
            format: "json",
            origin: "*",
            ...params,
          });
          const res = await fetch(url, {
            credentials: "omit",
            referrerPolicy: "no-referrer",
            signal: task.signal,
          });
          if (!res.ok) throw Error();
          const data = await res.json();
          if (task !== request || !current()) return;
          if (data.error) throw Error();
          results.replaceChildren();
          render(data);
          if (!results.childElementCount)
            results.append(node("small", t("لا توجد نتائج|No results")));
        } catch {
          if (task === request && current())
            results.replaceChildren(
              node(
                "small",
                t(
                  "تعذّر تحميل Wikidata. يمكنك إدخال المعرّف يدوياً.|Wikidata unavailable. You can enter an identifier manually.",
                ),
              ),
            );
        } finally {
          clearTimeout(timer);
        }
      }
      function inspect(id) {
        fetchWiki(
          {
            action: "wbgetentities",
            ids: id,
            props: "labels|descriptions|aliases|claims",
          },
          (data) => {
            const entity = data.entities[id];
            if (!entity || "missing" in entity) return;
            const card = make("article");
            const label = (map) =>
              (map?.[lang] || map?.en || Object.values(map || {})[0])?.value;
            const variants = new Set(
              [
                ...Object.values(entity.labels || {}),
                ...Object.values(entity.aliases || {}).flat(),
              ].map((x) => x.value),
            );
            card.append(
              node("strong", label(entity.labels) || id),
              node("small", label(entity.descriptions) || ""),
              record("Wikidata", id),
            );
            for (const [key, caption] of [
              ["P569", t("الميلاد|Birth")],
              ["P570", t("الوفاة|Death")],
            ]) {
              const date = entity.claims?.[key]?.find(
                (c) =>
                  c.rank !== "deprecated" &&
                  c.mainsnak?.datavalue?.value?.precision >= 9,
              )?.mainsnak.datavalue.value;
              const year = date?.time?.match(/^([+-]\d+)-/);
              if (year && date.calendarmodel?.endsWith("/Q1985727"))
                card.append(node("small", caption + " · " + Number(year[1])));
            }
            if (variants.size) {
              const d = make("details");
              d.append(
                node(
                  "summary",
                  t("الأسماء بلغات مختلفة|Names in different languages"),
                ),
              );
              for (const v of variants) d.append(node("div", v));
              card.append(d);
            }
            card.append(
              node(
                "small",
                t(
                  "اختر معرّفاً لمراجعته قبل الربط.|Choose an identifier to review before linking.",
                ),
              ),
            );
            for (const [source, [, property]] of Object.entries(sources)) {
              const values = property
                ? (entity.claims?.[property] || [])
                    .filter((x) => x.rank !== "deprecated")
                    .map((x) =>
                      identifier(source, x.mainsnak?.datavalue?.value),
                    )
                : [id];
              for (const value of new Set(values.filter(Boolean)))
                card.append(
                  action(source + " · " + value, () => propose(source, value)),
                );
            }
            results.append(card);
          },
        );
      }
      query.oninput = () => {
        request?.abort();
        request = null;
        results.replaceChildren();
        preview.replaceChildren();
      };
      search.append(
        title,
        node(
          "small",
          t(
            "يُرسل نص البحث إلى Wikidata عند البحث، ومعرّف السجل عند فتحه.|Search sends the query to Wikidata. Opening a result sends its ID.",
          ),
        ),
        action(t("بحث في Wikidata|Search Wikidata"), () => {
          const term = query.value.trim();
          if (!term) return;
          const direct = identifier("Wikidata", term);
          if (direct) return inspect(direct);
          fetchWiki(
            {
              action: "wbsearchentities",
              search: term,
              language: lang,
              uselang: lang,
              limit: 8,
            },
            (data) => {
              for (const hit of data.search) {
                const id = identifier("Wikidata", hit.id);
                if (id)
                  results.append(
                    action(
                      [hit.label, id, hit.description]
                        .filter(Boolean)
                        .join(" · "),
                      () => inspect(id),
                    ),
                  );
              }
            },
          );
        }),
      );
    };
  };
}

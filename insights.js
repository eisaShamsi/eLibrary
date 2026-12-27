import { prepareInsights, analyze, world } from "./insights-data.js";
import { bookLibrary } from "./title.js";
import { currencyCodes } from "./currency.js";
import { countText, dateLocale } from "./regional.js";
import "./insights.css";

function el(tag, text = "", style = "") {
  const n = document.createElement(tag);
  n.textContent = text;
  if (style) n.className = style;
  return n;
}
function action(text, fn, style) {
  const b = el("button", text, style);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function atlas(group, choose) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 1080 540");
  svg.setAttribute("aria-label", group.label);
  const counts = new Map(
    group.values
      .filter((g) => g.items[0].code)
      .map((g) => [g.items[0].code, g]),
  );
  const max = Math.max(1, ...[...counts.values()].map((g) => g.n));
  for (const [code, [, d]] of Object.entries(world).sort(
    (a, b) => b[1][1].length - a[1][1].length,
  )) {
    const path = document.createElementNS(svg.namespaceURI, "path"),
      g = counts.get(code);
    path.setAttribute("d", d);
    if (g) {
      const title = document.createElementNS(svg.namespaceURI, "title");
      title.textContent = g.label + " · " + countText(g.n);
      path.append(title);
      path.setAttribute(
        "fill",
        "hsl(172 65% " + (65 - 45 * Math.sqrt(g.n / max)) + "%)",
      );
      path.setAttribute("aria-label", title.textContent);
      path.setAttribute("role", "button");
      path.setAttribute("tabindex", "0");
      path.onclick = () => choose(g);
      path.onkeydown = (e) => {
        if (["Enter", " "].includes(e.key)) {
          e.preventDefault();
          choose(g);
        }
      };
    }
    svg.append(path);
  }
  return svg;
}
async function workbook(headings, groups, caption, rtl) {
  const write = (await import("write-excel-file/browser")).default;
  const cell = (value, header = false) => ({
    value,
    type: typeof value === "number" ? Number : String,
    align: rtl ? "right" : "left",
    wrap: true,
    ...(header
      ? { fontWeight: "bold", backgroundColor: "#0E4945", color: "#FFFFFF" }
      : {}),
  });
  const data = [
    [{ ...cell(caption, true), span: 4 }],
    headings.map((h) => cell(h, true)),
  ];
  for (const group of groups)
    for (const item of group.values)
      data.push(
        [group.label, item.label, item.n, item.note || ""].map((v) => cell(v)),
      );
  const blob = await write(data, {
    rightToLeft: rtl,
    stickyRowsCount: 2,
    columns: [32, 44, 14, 40].map((width) => ({ width })),
  }).toBlob();
  const a = el("a");
  a.href = URL.createObjectURL(blob);
  a.download = "Riwaq-insights.xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function insights({
  panel,
  all,
  t,
  libraryLabel,
  list,
  openCopy,
  discover,
}) {
  panel("تحليل المكتبة|Library insights", '<div id="insights"></div>');
  const root = document.querySelector("#insights"),
    rows = prepareInsights(all, document.documentElement.lang, currencyCodes);
  for (const r of rows) r.library = String(bookLibrary(r.b));
  const tabs = [
    t("الموضوعات|Subjects"),
    t("العالم واللغات|World and languages"),
    t("القراءة|Reading"),
    t("النمو والتكلفة|Growth and cost"),
  ];
  const stamp = new Intl.DateTimeFormat(dateLocale(), {
    dateStyle: "medium",
  }).format(new Date());
  const title = t("تحليل المكتبة|Library insights");
  const top = el("div", "", "insTools"),
    scope = el("select"),
    clear = action(t("مسح عوامل التصفية|Clear filters"), () => {
      stack = [];
      draw();
    });
  const allLabel = t("كل المكتبات|All libraries");
  scope.add(new Option(allLabel, ""));
  scope.setAttribute("aria-label", allLabel);
  scope.id = "insScope";
  for (const id of new Set(rows.map((r) => r.library)))
    scope.add(new Option(libraryLabel(id === "1" ? 1 : id), id));
  scope.onchange = () => {
    stack = [];
    draw();
  };
  const nav = el("div", "", "insNav"),
    body = el("div"),
    hero = el("div", "", "insHero"),
    trail = el("div", "", "insTrail"),
    actions = el("div", "", "insTools"),
    print = el("div", "", "insPrint");
  const help = el(
    "small",
    t(
      "اختر عموداً أو بلداً لتصفية اللوحة. الأعداد تمثّل البطاقات، وقد تضم البطاقة عدة مجلدات.|Choose a bar or country to filter. Counts represent records, which may contain multiple volumes.",
    ),
  );
  const original = action(t("عرض البطاقات|View records"), () => {
    if (matches.childElementCount) matches.replaceChildren();
    else
      list(
        matches,
        selected.map((x) => x.b),
        openCopy,
      );
  });
  const matches = el("div", "", "insMatches");
  let tab = 0,
    stack = [],
    selected,
    groups,
    caption;
  top.append(scope, clear);
  const headers = [
    t("المؤشر|Metric"),
    t("الفئة|Category"),
    t("العدد|Count"),
    t("التفاصيل|Details"),
  ];
  const download = action(t("تصدير Excel|Export Excel"), async () => {
    download.disabled = true;
    try {
      await workbook(headers, groups, caption, t("ar|en") === "ar");
    } catch {
      root.closest("dialog").querySelector(".error").textContent = t(
        "تعذّر التصدير|Export failed",
      );
    } finally {
      download.disabled = false;
    }
  });
  download.id = "insExcel";
  actions.append(
    original,
    download,
    action(t("طباعة أو PDF|Print or PDF"), () => window.print()),
    action(t("العودة إلى اكتشف|Back to Discover"), discover),
  );
  root.append(top, trail, hero, help, nav, body, actions, matches, print);
  const noData = t("لا توجد بيانات|No data");
  function choose(g) {
    if (!g.n || g.n === selected.length) return;
    stack.push(g);
    draw();
    root.closest("dialog").scrollTop = 0;
    clear.focus({ preventScroll: true });
  }
  function chart(parent, group, compact = false) {
    const card = el("section", "", "insChart");
    card.append(el("h3", group.label));
    const rows = group.values.filter((g) => g.n);
    if (!rows.length) card.append(el("small", noData));
    if (group.map)
      card.append(
        atlas(group, choose),
        el(
          "small",
          t(
            "بلد النشر · اللون الأغمق يعني عدداً أكبر. الأسماء غير المعروفة تظهر في القائمة فقط.|Publication country · darker means more records. Unrecognized names appear only in the list.",
          ),
        ),
      );
    const max = rows.reduce((m, g) => (g.n > m ? g.n : m), 1);
    const high = group.financial
      ? rows.reduce((m, g) => (g.sum > m ? g.sum : m), 1n)
      : null;
    let i = 0;
    function more() {
      const batch = compact ? 8 : 12;
      for (const g of rows.slice(i, i + batch)) {
        const line = action("", () => choose(g), "insLine");
        const ratio = high
          ? Number((g.sum * 10000n) / high) / 100
          : (g.n * 100) / max;
        const fill = el("span", "", "insTrack");
        fill.style.setProperty("--width", ratio + "%");
        line.append(el("span", g.label), el("bdi", countText(g.n)));
        if (g.note) line.append(el("small", g.note));
        line.append(fill);
        line.disabled = g.n === selected.length;
        card.append(line);
      }
      i += batch;
      if (i < rows.length) {
        const b = action(
          t("المزيد|More") + " · " + countText(rows.length - i),
          () => {
            b.remove();
            more();
          },
        );
        card.append(b);
      }
    }
    more();
    parent.append(card);
  }
  function draw() {
    selected =
      stack.at(-1)?.items ||
      rows.filter((r) => !scope.value || r.library === scope.value);
    const r = analyze(selected, t);
    const scopeName = scope.selectedOptions[0].textContent;
    caption = [title, scopeName, ...stack.map((g) => g.label), stamp].join(
      " · ",
    );
    groups = [
      ...r.classes,
      r.countries,
      r.languages,
      r.publication,
      r.status,
      r.finished,
      r.interests,
      r.ratings,
      r.media,
      r.acquisition,
      r.money,
      ...r.years,
    ];
    r.countries.map = true;
    clear.disabled = !stack.length;
    trail.replaceChildren();
    matches.replaceChildren();
    stack.forEach((g, i) =>
      trail.append(
        action(g.label + " ×", () => {
          stack = stack.slice(0, i);
          draw();
        }),
      ),
    );
    hero.replaceChildren();
    for (const [n, label] of [
      [selected.length, t("المقتنيات|Items")],
      [r.read.length, t("مقروء|Read")],
      [selected.filter((x) => x.ddc || x.lcc).length, t("مصنّف|Classified")],
      [r.priced.length, t("بسعر وعملة|Priced with currency")],
    ]) {
      const stat = el("div");
      stat.append(el("strong", countText(n)), el("span", label));
      hero.append(stat);
    }
    original.disabled = download.disabled = !selected.length;
    const notes = [
      t(
        "تعرض الفئات المسجّلة فقط. قد تعكس الفجوات نقص الفهرسة أو تخصص المكتبة.|Only recorded classes are shown. Gaps may reflect incomplete cataloging or a specialized collection.",
      ),
      t(
        "يعتمد التوزيع على بلد النشر المسجّل. لا تُستنتج البلدان من اللغة أو العملة.|Distribution uses recorded publication countries. Language and currency do not determine country.",
      ),
      t(
        "تُحسب سنة الإتمام للبطاقات المقروءة فقط. ترتيب المؤلفين حسب عدد البطاقات مع نقطتين إضافيتين لكل تقييم 4 أو 5.|Completion years use read records only. Authors rank by record count plus two points per rating of 4 or 5.",
      ),
      t(
        "نمو المقتنيات الحالية بحسب تاريخ الاقتناء. المبالغ تكاليف شراء مسجّلة لكل بطاقة بعملتها الأصلية، قبل أي تحويل. تُستبعد الأسعار والعملات غير الصالحة.|Growth uses acquisition dates of current holdings. Costs are recorded purchase amounts per record in original currencies. Invalid prices and currencies are excluded.",
      ),
    ];
    const focus = () => {
      nav.replaceChildren();
      body.replaceChildren();
      tabs.forEach((name, i) => {
        const b = action(name, () => {
          tab = i;
          focus();
          nav.children[i].focus({ preventScroll: true });
        });
        b.setAttribute("aria-pressed", String(i === tab));
        nav.append(b);
      });
      body.append(el("p", notes[tab]));
      if (!selected.length) {
        body.append(el("p", noData));
        return;
      }
      if (tab === 0) {
        for (const group of r.classes) {
          const known = group.values.filter((g) => g.id && g.n),
            empty = group.values.filter((g) => g.id && !g.n);
          const card = el("div", "", "insBrief");
          card.append(
            el(
              "b",
              group.label +
                " · " +
                countText(known.reduce((n, g) => n + g.n, 0)) +
                " / " +
                countText(selected.length),
            ),
          );
          const lead = known.filter((g) => g.n === known[0].n);
          if (lead.length)
            card.append(
              el(
                "div",
                t("الأكثر تمثيلاً|Most represented") +
                  " · " +
                  lead.map((g) => g.label).join("، "),
              ),
            );
          if (empty.length) {
            const d = el("details");
            d.append(
              el(
                "summary",
                t("فئات بلا بطاقات مصنّفة|Classes with no tagged records") +
                  " · " +
                  countText(empty.length),
              ),
            );
            for (const g of empty) d.append(el("div", g.label));
            card.append(d);
          }
          body.append(card);
          chart(body, group);
        }
      } else
        for (const group of [
          [],
          [r.countries, r.languages, r.publication],
          [r.status, r.finished, r.interests, r.ratings, r.media],
          [r.acquisition, r.money, ...r.years],
        ][tab])
          chart(body, group, true);
    };
    focus();
    function buildPrint() {
      print.replaceChildren(el("h2", caption), el("p", help.textContent));
      for (const note of notes) print.append(el("small", note));
      for (const g of groups) {
        if (!g.values.length) continue;
        print.append(el("h3", g.label));
        if (g.map) print.append(atlas(g, () => {}));
        const table = el("table"),
          head = table.createTHead().insertRow();
        headers.slice(1).forEach((v) => head.append(el("th", v)));
        const tbody = table.createTBody();
        for (const item of g.values) {
          const row = tbody.insertRow();
          for (const text of [item.label, countText(item.n), item.note || ""])
            row.insertCell().textContent = text;
        }
        print.append(table);
      }
    }
    preparePrint = buildPrint;
  }
  let preparePrint;
  draw();
  const before = () => {
    if (root.isConnected) preparePrint();
  };
  window.addEventListener("beforeprint", before);
  root
    .closest("dialog")
    .addEventListener(
      "close",
      () => window.removeEventListener("beforeprint", before),
      { once: true },
    );
}

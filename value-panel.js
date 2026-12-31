import { amountText, dateText, countText } from "./regional.js";
import { currencies, currencyCodes } from "./currency.js";
import { prefs } from "./preferences.js";
import { bookLibrary, currentLibrary } from "./title.js";
import { prepareValues, resolveValues } from "./valuation.js";

const reasons = {
  price: "بلا سعر|No price",
  invalid: "تحقّق من السعر|Check price",
  currency: "تحقّق من العملة|Check currency",
  date: "يلزم تاريخ شراء صحيح|Check purchase date",
  pending: "جارٍ التحويل|Converting",
  unavailable:
    "تعذّر الحصول على سعر الصرف لهذا التاريخ|Rate unavailable for this date",
};

function element(tag, ...children) {
  const node = document.createElement(tag);
  node.append(...children);
  return node;
}

function numeric(...children) {
  const node = element("bdi", ...children);
  node.dir = "ltr";
  return node;
}

export function valuePanel({ panel, t, rows, openCopy, menu, fail }) {
  const target = prefs.defaultCurrency;
  const units = new Map(
    currencies(document.documentElement.lang).map((unit) => [unit.code, unit]),
  );
  function sign(code, fallback = code) {
    const unit = units.get(code);
    if (!unit) return String(fallback ?? "");
    const symbol = element("span", unit.symbol);
    symbol.dir = "auto";
    symbol.dataset.sign = unit.code;
    symbol.setAttribute("role", "img");
    symbol.setAttribute("aria-label", unit.name);
    symbol.title = unit.name;
    return symbol;
  }
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
  const report = prepareValues(rows(), target, currencyCodes, today);
  const groups = new Map(
    Array.from(document.querySelector("#libraryPicker").options, (o) => [
      o.value,
      { name: o.text, lines: [] },
    ]),
  );
  for (const line of report.lines) {
    const b = line.book;
    const owner = String(
      b.transfer?.mode === "loan" ? b.transfer.home : bookLibrary(b),
    );
    groups.get(owner)?.lines.push(line);
  }
  const amount = (value) =>
    numeric(amountText(value, report.digits), "\u00a0", sign(target));
  const controller = new AbortController();
  panel(
    "قيمة المقتنيات|Collection value",
    `<div id="valuation">
 <div id="allValue"></div>
 <p>${t("تُحوَّل الأسعار بسعر الصرف يوم الشراء. تُنسب الإعارات إلى المكتبة الأصلية. افتح المكتبة لمراجعة التفاصيل وتصحيح البيانات الناقصة.|Purchase costs at historical rates. Loans count in the home library. Open a library to review costs and missing data.")}</p>
 <small>${t("يُرسل التاريخ ورمزا العملتين فقط إلى Frankfurter.|Only dates and currency codes are sent to Frankfurter.")}</small>
 <p id="fxStatus" role="status"></p>
 <fieldset id="valueTools" disabled>
 <label>${t("نطاق الطباعة والتصدير|Print and export scope")}
 <select id="valueScope"><option value="">${t("جميع المكتبات|All libraries")}</option></select></label>
 <div><button data-output="print">${t("طباعة|Print report")}</button><button data-output="pdf">PDF</button><button data-output="xlsx">Excel</button></div>
 <small role="status"></small></fieldset>
 <div id="libraryValues"></div>
 <button id="retryRates" hidden>${t("إعادة محاولة التحويل|Retry conversions")}</button>
 <button id="valuesBack">${t("العودة للمزيد|Back to More")}</button></div>`,
  );
  const root = document.querySelector("#valuation");
  const get = (sel) => root.querySelector(sel);
  const stop = () => controller.abort();
  root
    .closest("dialog")
    .addEventListener("close", stop, { once: true, signal: controller.signal });
  get("#valuesBack").onclick = () => {
    stop();
    menu();
  };
  const tools = get("#valueTools");
  const scope = get("#valueScope");
  for (const [id, group] of groups) scope.add(new Option(group.name, id));
  for (const button of tools.querySelectorAll("button")) {
    button.onclick = async () => {
      const status = tools.querySelector("small");
      tools.disabled = get("#retryRates").disabled = true;
      status.textContent = t("جارٍ تجهيز التقرير…|Preparing report…");
      try {
        const { outputReport } = await import("./value-output.js");
        await outputReport(button.dataset.output, {
          groups: scope.value
            ? [groups.get(scope.value)]
            : [...groups.values()],
          scope: scope.selectedOptions[0].text,
          target,
          units,
          digits: report.digits,
          today,
          t,
          reasons,
          totals,
          signal: controller.signal,
        });
        status.textContent = "";
      } catch {
        status.textContent = t(
          "تعذّر تجهيز التقرير. حاول مرة أخرى.|Could not prepare the report. Try again.",
        );
      } finally {
        tools.disabled = get("#retryRates").disabled = false;
      }
    };
  }
  function totals(lines) {
    let sum = 0n,
      count = 0;
    for (const line of lines)
      if (line.value !== undefined) {
        sum += line.value;
        count++;
      }
    return { sum, count };
  }
  function summary(lines) {
    const { sum, count } = totals(lines);
    const partial =
      count < lines.length ? " · " + t("إجمالي جزئي|Partial total") : "";
    return [
      count || !lines.length ? amount(sum) : numeric("—"),
      element(
        "small",
        [
          t("احتُسب|Valued"),
          countText(count),
          t("من|of"),
          countText(lines.length),
        ].join(" ") + partial,
      ),
    ];
  }
  function entries(box, lines) {
    const missing = lines.filter((l) => l.reason);
    const filter = document.createElement("button");
    filter.textContent =
      t("عرض المستبعد فقط|Unvalued only") + " · " + missing.length;
    filter.hidden = !missing.length;
    filter.setAttribute("aria-pressed", "false");
    const list = document.createElement("div");
    box.replaceChildren(filter, list);
    function show(data) {
      list.replaceChildren();
      let i = 0;
      function more() {
        const end = Math.min(i + 40, data.length);
        for (; i < end; i++) {
          const { book: b, reason, rate, value, day, base } = data[i];
          const btn = document.createElement("button");
          btn.className = "deskRow";
          const title = element("b", b.title ?? "");
          title.dir = "auto";
          const original = numeric();
          const currency = sign(base, b.currency);
          if (b.cost != null && b.cost !== "") original.append(String(b.cost));
          if (currency) {
            if (original.hasChildNodes()) original.append("\u00a0");
            original.append(currency);
          }
          const date = day || b.purchase;
          btn.append(
            title,
            element(
              "small",
              original,
              original.hasChildNodes() && date ? " · " : "",
              element("bdi", dateText(date) ?? ""),
            ),
          );
          if (rate)
            btn.append(
              element(
                "small",
                numeric(
                  "1\u00a0",
                  sign(base),
                  " = ",
                  rate,
                  "\u00a0",
                  sign(target),
                ),
              ),
            );
          btn.append(
            element("strong", reason ? t(reasons[reason]) : amount(value)),
          );
          btn.onclick = () => {
            stop();
            openCopy(b);
          };
          list.append(btn);
        }
        if (i < data.length) {
          const next = document.createElement("button");
          next.textContent = t("المزيد|More");
          next.onclick = () => {
            next.remove();
            more();
          };
          list.append(next);
        }
      }
      more();
    }
    filter.onclick = () => {
      const only = filter.getAttribute("aria-pressed") !== "true";
      filter.setAttribute("aria-pressed", String(only));
      show(only ? missing : lines);
    };
    show(lines);
  }
  for (const [id, group] of groups) {
    const el = document.createElement("details");
    const current =
      id === String(currentLibrary()) ? "· " + t("الحالية|Current") : "";
    el.append(
      element("summary", group.name, " ", current, element("span")),
      element("div"),
    );
    get("#libraryValues").append(el);
    group.el = el;
    el.ontoggle = () => {
      if (el.open) entries(el.lastChild, group.lines);
    };
  }
  function refresh() {
    get("#allValue").replaceChildren(
      t("جميع المكتبات|All libraries"),
      ...summary(report.lines),
    );
    for (const { el, lines } of groups.values()) {
      el.querySelector("summary span").replaceChildren(...summary(lines));
      if (el.open) entries(el.lastChild, lines);
    }
  }
  async function calculate() {
    tools.disabled = true;
    get("#retryRates").hidden = true;
    const pending = report.requests.filter((j) => j.entries[0].line.reason);
    for (const job of pending)
      for (const { line } of job.entries) line.reason = "pending";
    const status = get("#fxStatus");
    function progress(n) {
      status.textContent =
        t("أسعار الصرف التاريخية|Historical rates") +
        " · " +
        n +
        " / " +
        pending.length;
    }
    if (pending.length) progress(0);
    refresh();
    await resolveValues(
      { ...report, requests: pending },
      controller.signal,
      progress,
    );
    if (controller.signal.aborted) return;
    const failed = report.lines.filter(
      (l) => l.reason === "unavailable",
    ).length;
    status.textContent = failed
      ? t("تعذّر تحويل|Could not convert") + " · " + failed
      : "";
    tools.disabled = false;
    get("#retryRates").hidden = !failed;
    refresh();
  }
  get("#retryRates").onclick = () => calculate().catch(fail);
  calculate().catch(fail);
}

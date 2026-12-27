import { norm } from "./formats.js";
import "./currency.css";

const popular = [
  "AED",
  "SAR",
  "OMR",
  "BHD",
  "KWD",
  "QAR",
  "EGP",
  "USD",
  "EUR",
  "GBP",
  "INR",
];
const signs = {
  USD: "$",
  GBP: "£",
  JPY: "¥",
  EUR: "€",
  INR: "₹",
  CNY: "CN¥",
  EGP: "ج.م.",
  KWD: "د.ك.",
  BHD: "د.ب.",
  QAR: "ر.ق.",
};
const tables = new Map();
export function currencies(locale) {
  if (tables.has(locale)) return tables.get(locale);
  const names = new Intl.DisplayNames(locale, { type: "currency" });
  const codes = currencyCodes;
  const others = codes
    .filter((c) => !popular.includes(c))
    .sort((a, b) => names.of(a).localeCompare(names.of(b), locale));
  const options = [...popular, ...others].map((code) => {
    const name = names.of(code);
    const symbol =
      signs[code] ||
      new Intl.NumberFormat(locale, {
        style: "currency",
        currency: code,
        currencyDisplay: "narrowSymbol",
      })
        .formatToParts(1)
        .find((p) => p.type === "currency").value;
    return { code, name, symbol };
  });
  tables.set(locale, options);
  return options;
}

export function currencyField(t, label, name = "currency") {
  return `<div class="currencyField"><span id="${name}Label">${t(label)}</span>
    <input type="hidden" name="${name}">
    <details><summary id="${name}Choice" aria-labelledby="${name}Label ${name}Choice"></summary>
    <input type="search" aria-label="${t("بحث عن عملة|Search currencies")}" placeholder="${t("اسم العملة أو رمزها|Currency name or code")}"><div></div></details></div>`;
}

// The form stores only the original currency value or the selected ISO code.
export function bindCurrency(field, current, t) {
  const input = field.querySelector("input[type=hidden]");
  const menu = field.querySelector("details");
  const summary = menu.querySelector("summary");
  const search = menu.querySelector("input");
  const list = menu.querySelector("div");
  const options = currencies(document.documentElement.lang);
  const empty = { code: "", name: t("اختر العملة|Choose currency") };
  const selected = options.find((o) => o.code === current);
  const legacy = current && !selected ? { code: current, name: current } : null;
  const choices = input.name === "defaultCurrency"
    ? options
    : [empty, ...(legacy ? [legacy] : []), ...options];
  function display(el, option) {
    el.textContent = "";
    if (option.symbol) {
      const sign = document.createElement("bdi");
      sign.textContent = option.symbol;
      sign.setAttribute("aria-hidden", "true");
      sign.dataset.sign = option.code;
      el.append(sign, " - ");
    }
    el.append(option.name);
  }
  function choose(option) {
    input.value = option.code;
    display(summary, option);
    menu.open = false;
  }
  choose(selected || legacy || empty);
  function render() {
    list.replaceChildren();
    const query = norm(search.value.trim());
    for (const option of choices) {
      const { code, name, symbol } = option;
      if (
        query &&
        (!code || !norm([code, name, symbol].join(" ")).includes(query))
      )
        continue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.currency = code;
      btn.setAttribute("aria-pressed", String(code === input.value));
      display(btn, option);
      btn.onclick = () => {
        choose(option);
        input.dispatchEvent(new Event("change", { bubbles: true }));
        summary.focus();
      };
      list.append(btn);
    }
    if (!list.childElementCount)
      list.textContent = t("لا توجد نتائج|No results");
    list.scrollTop = 0;
  }
  search.oninput = render;
  search.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      list.querySelector("button")?.click();
    }
  };
  menu.ontoggle = () => {
    if (menu.open) {
      search.value = "";
      render();
    }
  };
  menu.onkeydown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      menu.open = false;
      summary.focus();
    }
  };
}
const fallback =
  "AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HRK HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XCG XDR XOF XPF XSU YER ZAR ZMW ZWG ZWL".split(
    " ",
  );
export const currencyCodes = Intl.supportedValuesOf?.("currency") || fallback;

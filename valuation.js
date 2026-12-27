import { norm } from "./formats.js";
import { validDue } from "./loans.js";

const aliases = new Map([
  ["د.ا", "AED"],
  ["درهم اماراتي", "AED"],
  ["د.ك", "KWD"],
  ["د.ب", "BHD"],
  ["ر.س", "SAR"],
  ["ر.ع", "OMR"],
  ["ر.ق", "QAR"],
  ["ج.م", "EGP"],
  ["€", "EUR"],
  ["US$", "USD"],
  ["دولار امريكي", "USD"],
  ["£", "GBP"],
  ["₹", "INR"],
  ["\u20c3", "AED"],
  ["\u20c1", "SAR"],
  ["\u20c4", "OMR"],
]);

export function currencyBase(value) {
  const raw = norm(value).replace(/[\u200e\u200f]/g, "").replace(/\.$/, "");
  return aliases.get(raw) || raw.toUpperCase();
}

export function purchaseDate(value) {
  const raw = norm(value);
  const parts = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const day = parts
    ? [parts[3], parts[2].padStart(2, "0"), parts[1].padStart(2, "0")].join("-")
    : raw;
  return validDue(day) ? day : "";
}

// Use decimal arithmetic and round once per copy to the target currency's minor unit.
function fraction(amount) {
  const [whole, exp = "0"] = String(amount).split("e");
  const [integer, decimals = ""] = whole.split(".");
  const scale = decimals.length - Number(exp);
  return [
    BigInt(integer + decimals) * 10n ** BigInt(Math.max(0, -scale)),
    10n ** BigInt(Math.max(0, scale)),
  ];
}
export function minorUnits(amount, rate, digits) {
  const [a, b] = fraction(amount),
    [c, d] = fraction(rate);
  return (a * c * 10n ** BigInt(digits) + (b * d) / 2n) / (b * d);
}

export function prepareValues(books, target, codes, today) {
  const digits = new Intl.NumberFormat("en", {
    style: "currency",
    currency: target,
  }).resolvedOptions().maximumFractionDigits;
  const requests = new Map();
  const lines = books.map((book) => {
    const amount = norm(book.cost).replace("٫", ".");
    const base = currencyBase(book.currency);
    const day = purchaseDate(book.purchase);
    const line = { book, base, day };
    if (!amount) line.reason = "price";
    else if (!/^\d+(\.\d+)?$/.test(amount) || amount.length > 60)
      line.reason = "invalid";
    else if (!codes.includes(base)) line.reason = "currency";
    else if (base === target) line.value = minorUnits(amount, 1, digits);
    else if (!day || day > today) line.reason = "date";
    else {
      const key = [day, base, target].join("/");
      if (!requests.has(key))
        requests.set(key, { key, day, base, target, entries: [] });
      requests.get(key).entries.push({ line, amount });
      line.reason = "pending";
    }
    return line;
  });
  return { lines, digits, requests: [...requests.values()] };
}

const validRate = (rate) => Number.isFinite(rate) && rate > 0;
async function historicalRate({ day, base, target, key }, signal) {
  const cacheKey = "riwaq.fx.v1/" + key;
  try {
    const saved = JSON.parse(localStorage.getItem(cacheKey));
    if (validRate(saved?.rate) && Date.now() < saved.expires) return saved.rate;
  } catch {
    /* Storage may be unavailable. */
  }
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 10000);
  try {
    const query = new URLSearchParams({ date: day, base, quotes: target });
    const res = await fetch("https://api.frankfurter.dev/v2/rates?" + query, {
      signal: controller.signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!res.ok) throw Error("Rate unavailable");
    const rows = await res.json();
    const rate = rows.find(
      (r) => r.date === day && r.base === base && r.quote === target,
    )?.rate;
    if (!validRate(rate)) throw Error("Missing exact date");
    try {
      const expires =
        Date.now() +
        (Date.now() - Date.parse(day) < 172800000 ? 3600000 : 90 * 86400000);
      localStorage.setItem(cacheKey, JSON.stringify({ rate, expires }));
    } catch {
      /* Still use the rate for this session. */
    }
    return rate;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}

export async function resolveValues(report, signal, progress) {
  let index = 0,
    done = 0;
  async function worker() {
    while (!signal.aborted && index < report.requests.length) {
      const job = report.requests[index++];
      const rate = await historicalRate(job, signal).catch(() => null);
      if (signal.aborted) return;
      for (const { line, amount } of job.entries) {
        if (rate) {
          line.rate = rate;
          line.value = minorUnits(amount, rate, report.digits);
          delete line.reason;
        } else line.reason = "unavailable";
      }
      progress(++done);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
}

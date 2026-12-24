// Credentials, spending limits and search history live only in this tab.
const sources = [
  ["worldcat.org", "WorldCat|WorldCat"],
  ["mbrl.ae", "مكتبة محمد بن راشد|Mohammed Bin Rashid Library"],
  ["qnl.qa", "مكتبة قطر الوطنية|Qatar National Library"],
  ["", "صور Google|Google Images"],
];
let session;
const sourceName = (domain, t) =>
  t(sources.find(([site]) => site === domain)?.[1] || sources[3][1]);
export function webStatus(t) {
  if (!session)
    return t(
      "لتشغيل صور Google وWorldCat والمكتبات الخليجية، فعّل بحث الصور في التضبيطات.|Enable image search in Settings for Google Images, WorldCat and Gulf libraries.",
    );
  const { left, error, bulk } = session;
  return [
    t(
      bulk
        ? "بحث الصور · المراجعة والفحص التلقائي|Image search · review and automatic scan"
        : "بحث الصور عند المراجعة|Image search during review",
    ),
    t("الطلبات المتبقية في الجلسة|Remaining session requests") + " " + left,
    error
      ? t(error)
      : !left
        ? t("انتهى الحد. جدّده من التضبيطات.|Limit reached. Renew in Settings.")
        : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
export function webSettings(box, t, changed) {
  box.innerHTML = `<legend>${t("بحث الصور التلقائي|Automatic image search")}</legend>
 <small>${t("بحث عبر Serper في صور Google، مع بحث منفصل داخل كل نطاق محدد. يشمل الصور المفهرسة علنًا فقط. تُرسل بيانات البحث (العنوان والمؤلف أو ISBN). قد تُحتسب رسوم حتى عند غياب النتائج.|Serper searches Google Images separately for each selected scope. Only publicly indexed images are covered. Sends title and author or ISBN. Requests may cost credits even without results.")}</small>
 ${sources.map(([site, label], i) => `<label><input type="checkbox" data-engine="${i}" ${!session || session.sites.includes(site) ? "checked" : ""}> ${t(label)} ${site ? " · " + site : ""}</label>`).join("")}
 <label><input type="checkbox" id="webBulk" ${session?.bulk ? "checked" : ""}> ${t("البحث أيضًا أثناء فحص الأغلفة الناقصة في الخلفية|Also search during background scans for missing covers")}</label>
 <label>${t("الحد الأقصى للطلبات لهذه الجلسة|Maximum requests this session")}<input type="number" id="webLimit" min="1" max="10000" value="20"></label>
 <small id="webEstimate"></small>
 <label>Serper API Key<input type="password" dir="ltr" id="webKey" autocomplete="off" spellcheck="false"></label>
 <small>${t("المفتاح في ذاكرة التبويب فقط ويُمسح عند إعادة التحميل. لا تشاركه أو ترفعه إلى GitHub.|The key stays in tab memory until reload. Never share or commit it.")} <a href="https://serper.dev/signup" target="_blank" rel="noopener noreferrer">${t("الحصول على المفتاح|Get a key")} ↗</a></small>
 <div class="coverNav"><button type="button" id="enableWeb">${t(session ? "تحديث الخيارات وتجديد الحد|Apply and renew limit" : "تفعيل لهذه الجلسة|Enable for session")}</button><button type="button" id="disableWeb">${t("تعطيل ومسح المفتاح|Disable and forget key")}</button></div>
 <small id="webState" role="status"></small>`;
  const $ = (s) => box.querySelector(s);
  const selected = () =>
    sources
      .filter((_, i) => $('[data-engine="' + i + '"]').checked)
      .map(([domain]) => domain);
  const estimate = () => {
    const n = selected().length;
    $("#webEstimate").textContent = n
      ? t("طلبات لكل كتاب حتى|Requests per book up to") +
        " " +
        n +
        " · " +
        t("عدد الكتب ضمن الحد|Book searches within budget") +
        " " +
        Math.floor(Math.max(0, Number($("#webLimit").value)) / n)
      : "";
  };
  box.onchange = (e) => e.stopPropagation();
  box.oninput = estimate;
  estimate();
  const state = $("#webState");
  state.textContent = webStatus(t);
  $("#disableWeb").disabled = !session;
  function update(next) {
    session = next;
    webSettings(box, t, changed);
    changed();
  }
  $("#disableWeb").onclick = () => update(undefined);
  $("#enableWeb").onclick = () => {
    const key = $("#webKey").value.trim() || session?.key,
      sites = selected(),
      left = Number($("#webLimit").value);
    if (
      !key ||
      !/^\S{8,256}$/.test(key) ||
      !sites.length ||
      !Number.isInteger(left) ||
      left < sites.length ||
      left > 10000
    ) {
      state.textContent = t(
        "تحقق من المفتاح واختر مصدرًا وحدًا يكفي لكتاب واحد على الأقل.|Check the key, choose a source and allow at least one complete search.",
      );
      return;
    }
    update({
      key,
      sites,
      left,
      bulk: $("#webBulk").checked,
      cache: new Map(),
      error: "",
    });
  };
}
export function forgetWeb() {
  session = undefined;
}
function https(value) {
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.href.length < 4096
    )
      return url;
  } catch {}
}
export function imageRows(data, site) {
  const rows = [];
  if (!Array.isArray(data?.images)) return rows;
  for (const row of data.images) {
    const page = https(row?.link),
      cover = https(row?.imageUrl);
    if (!page || !cover) continue;
    if (site && page.hostname !== site && !page.hostname.endsWith("." + site))
      continue;
    if (
      row.imageWidth &&
      row.imageHeight &&
      row.imageWidth > row.imageHeight * 1.35
    )
      continue;
    rows.push({
      manual: true,
      site,
      provider: sourceName(site, (s) => s.split("|")[0]),
      title: String(row.title || page.hostname).slice(0, 250),
      link: page.href,
      cover: cover.href,
      thumbnail: https(row.thumbnailUrl)?.href,
    });
    if (rows.length === 4) break;
  }
  return rows;
}
export function webLabel(row, t) {
  return row.site == null ? row.provider : sourceName(row.site, t);
}
export function webEnabled(bulk = false) {
  return !!session && (!bulk || session.bulk);
}
export async function webImages(
  book,
  signal,
  { bulk = false, refresh = false } = {},
) {
  const cfg = session;
  if (!webEnabled(bulk)) return [];
  const isbn = String(book.isbn || "").replace(/[\s-]/g, "");
  const ar = /[ء-ي]/.test(book.title);
  const text = [book.title, book.author]
    .filter(Boolean)
    .join(" ")
    .slice(0, 300);
  const term = /^(?:\d{9}[\dX]|\d{13})$/i.test(isbn) ? isbn : text;
  if (!term) return [];
  if (!refresh && cfg.cache.has(term)) return cfg.cache.get(term);
  if (cfg.blocked) return [];
  if (cfg.left < cfg.sites.length) {
    cfg.error =
      "الحد المتبقي لا يكفي لكل المصادر. جدده من التضبيطات.|Insufficient requests for all sources. Renew in Settings.";
    return [];
  }
  signal.throwIfAborted();
  cfg.left -= cfg.sites.length;
  cfg.error = "";
  const controller = new AbortController(),
    abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, 7500);
  try {
    const answers = await Promise.allSettled(
      cfg.sites.map(async (site) => {
        const query = site
          ? "site:" + site + " " + term
          : term + (ar ? " غلاف كتاب" : " book cover");
        const response = await fetch("https://google.serper.dev/images", {
          method: "POST",
          credentials: "omit",
          referrerPolicy: "no-referrer",
          redirect: "error",
          signal: controller.signal,
          headers: { "X-API-KEY": cfg.key, "Content-Type": "application/json" },
          body: JSON.stringify({
            q: query,
            gl: "ae",
            hl: ar ? "ar" : "en",
            num: 10,
          }),
        });
        if (!response.ok) {
          if ([401, 402, 403, 429].includes(response.status)) {
            cfg.blocked = true;
            cfg.error =
              "توقف بحث الصور. تحقّق من مفتاح Serper والرصيد وحدود الطلبات.|Image search stopped. Check Serper key, credits and rate limits.";
          }
          throw Error("Image search unavailable");
        }
        const data = await response.json();
        if (!Array.isArray(data?.images)) throw Error("Invalid results");
        return imageRows(data, site);
      }),
    );
    signal.throwIfAborted();
    if (cfg !== session) return [];
    const results = answers.flatMap((a) =>
      a.status === "fulfilled" ? a.value : [],
    );
    if (answers.some((a) => a.status === "rejected")) {
      cfg.error ||=
        "تعذّر البحث في بعض المصادر.|Some image sources were unavailable.";
      if (answers.every((a) => a.status === "rejected") && !cfg.blocked) {
        cfg.blocked = true;
        cfg.error =
          "توقف بحث الصور لتعذر الاتصال. أعد التفعيل من التضبيطات.|Image search stopped after connection errors. Re-enable in Settings.";
      }
    } else cfg.cache.set(term, results);
    return results;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}
export function mergeImages(rows, images) {
  const used = new Set();
  // Keep scoped hits ahead of duplicates from unrestricted image search.
  return [...images, ...rows]
    .filter((row) => {
      if (!row.cover || used.has(row.cover)) return false;
      used.add(row.cover);
      return true;
    })
    .slice(0, 24);
}

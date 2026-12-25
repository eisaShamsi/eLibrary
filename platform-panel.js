import { selectedProfile, storeControls } from "./store-profiles.js";
import { googleShelves } from "./google-shelves.js";
import {
  platforms,
  platformURL,
  platformKey,
  listFile,
  normalizeEntry,
  searchCatalog,
  parseList,
} from "./platforms.js";
import { snapshot } from "./scanner.js";
import { appleBooks } from "./sources.js";
import { norm } from "./formats.js";
import { obtainCover } from "./covers.js";

async function recognize(file, signal) {
  const image = await createImageBitmap(file);
  let worker;
  const stop = () => worker?.terminate();
  signal.addEventListener("abort", stop);
  try {
    const { createWorker } = await import("tesseract.js");
    const base = new URL("./scan/", document.baseURI).href;
    worker = await createWorker(["ara", "eng"], 1, {
      workerPath: base + "worker.min.js",
      corePath: base + "tesseract-core-lstm.wasm.js",
      langPath: base,
      workerBlobURL: false,
    });
    signal.throwIfAborted();
    return (await worker.recognize(snapshot(image, 2400))).data.text;
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
    image.close();
  }
}
export function platformPanel(
  box,
  { t, esc, signal, existing, save, finish, audio = false },
) {
  box.innerHTML = `
 <label>${t("المنصة|Platform")}<select id="platform">${Object.entries(platforms)
   .filter(([k]) =>
     audio
       ? ["audible", "apple", "archive", "abjjad", "jarir", "nwf"].includes(k)
       : k !== "audible",
   )
   .map(([k, v]) => `<option value="${k}">${t(v[0])}</option>`)
   .join("")}</select></label>
 <div id="storeControls"></div>
 <a target="_blank" rel="noopener noreferrer" id="applePurchases" href="https://reportaproblem.apple.com/">${t("سجل مشتريات Apple ↗|Apple purchase history ↗")}</a>
 <div id="googleShelves"><small>${t("يتطلب إذن إدارة كتب Google. يقرأ رِواق الرف المختار فقط. اختر الحساب المطابق للاسم المستعار.|Google requests Books management access. RIWAQ only reads your selected shelf. Choose the account matching your alias.")}</small><button type="button" id="authorizeBooks">${t("اختيار حساب Google Books|Choose Google Books account")}</button><div></div></div>
 <small id="platformHelp"></small>
 <div class="digitalActions"><input id="platformQuery" type="search" placeholder="${t("عنوان أو مؤلف أو معرّف|Title, author or ID")}"><button id="platformFind">${t("بحث|Search")}</button></div>
 <a target="_blank" rel="noopener noreferrer" id="externalCatalog"></a>
 <label>${t("قائمة مشتريات أو صفحة كتاب محفوظة أو لقطة شاشة|Purchase list, saved book page or screenshot")}<input id="platformList" type="file" accept=".xlsx,.csv,.tsv,.json,.html,.htm,image/*"></label>
 <small>${t("CSV وExcel وJSON وHTML. راجع النص المستخرج من الصور. استخدم روابط عامة فقط. تُحمّل الأغلفة المرتبطة عند الحفظ.|CSV, Excel, JSON and HTML. Check screenshot text. Use public links only. Linked covers load on save.")}</small>
 <label>${t("أو الصق سطرًا لكل كتاب|Or paste one book per line")}<textarea id="pasteBooks" rows="3" dir="auto" placeholder="${t("العنوان |Title ")}— ${t("المؤلف|Author")} · ${t("أو رابط الكتاب|or book URL")}"></textarea></label>
 <button id="previewBooks">${t("معاينة القائمة|Preview list")}</button>
 <p role="status"></p><div id="platformCandidates"></div>
 <button class="primary" id="savePlatform" hidden>${t("حفظ المحدد|Save selected")}</button>`;
  const q = (s) => box.querySelector(s),
    selector = q("#platform"),
    query = q("#platformQuery"),
    external = q("#externalCatalog"),
    out = q("#platformCandidates"),
    status = q("p"),
    paste = q("textarea"),
    confirm = q("#savePlatform");
  const identity = (d) => platformKey(d.url) + "#" + (d.profile || "");
  const known = new Set(
    existing.filter((b) => b.digital?.url).map((b) => identity(b.digital)),
  );
  const options = () => selector.value;
  const profile = () => selectedProfile(options());
  function reset() {
    out.replaceChildren();
    confirm.hidden = true;
    status.textContent = "";
  }
  function hint() {
    const k = options();
    q("#platformHelp").textContent = t(
      k === "shamela"
        ? "ابحث في فهرس الشاملة المحلي أو أدخل رقم الكتاب.|Search the local Shamela index or enter a book number."
        : k === "hindawi"
          ? "ابحث في فهرس صفحات المحلي.|Search the local Safahat catalog."
          : k === "nwf"
            ? "ابحث في نيل وفرات، ثم الصق رابط الكتاب مع عنوانه أو استورد صفحة الكتاب المحفوظة بصيغة HTML.|Search Neelwafurat, then paste title and URL or import the saved HTML product page."
            : k === "apple"
              ? "البحث في فهرس البلد المحدد. لاستيراد مشتريات حسابك استخدم قائمة أو لقطة شاشة من السجل. لا يستطيع رِواق قراءة مشتريات Apple مباشرة.|Search the selected storefront. Import a list or screenshot from your history. RIWAQ cannot access Apple purchases directly."
              : k === "kindle"
                ? "استورد قائمة تتضمن العنوان ورقم ASIN أو الصق رابط الكتاب مع عنوانه.|Import titles with ASINs or paste titles with book URLs."
                : "استورد قائمة أو أدخل عنوانًا ورابطًا.|Import a list or enter a title and URL.",
    );
    external.href =
      platformURL(
        k,
        k === "google" ? "" : query.value.trim(),
        query.value.trim(),
        "",
        profile().market,
      ) || "https://" + platforms[k][1] + "/";
    external.textContent = t("فتح البحث الخارجي|Open external search") + " ↗";
  }
  const shelves = q("#googleShelves div");
  function changed() {
    reset();
    shelves.replaceChildren();
    hint();
  }
  selector.onchange = () => {
    q("#applePurchases").hidden = options() !== "apple";
    q("#googleShelves").hidden = options() !== "google";
    storeControls(q("#storeControls"), options(), t, changed, existing);
    changed();
  };
  q("#authorizeBooks").onclick = () =>
    busy(async () => {
      reset();
      shelves.replaceChildren();
      const entries = await googleShelves(signal);
      const pick = document.createElement("select"),
        button = document.createElement("button");
      for (const entry of entries) pick.add(new Option(entry.name));
      if (!entries.length) {
        status.textContent = t("لا توجد رفوف|No shelves");
        return;
      }
      button.type = "button";
      button.textContent = t("معاينة الرف|Preview shelf");
      button.onclick = () =>
        busy(async () => {
          reset();
          preview(await entries[pick.selectedIndex].read(), false);
        });
      pick.onchange = reset;
      shelves.append(pick, button);
    });
  signal.addEventListener("abort", () => shelves.replaceChildren(), {
    once: true,
  });
  query.oninput = () => {
    reset();
    hint();
  };
  paste.oninput = reset;
  selector.onchange();
  let candidates = [];
  function preview(rows, checked = true) {
    reset();
    const k = options();
    candidates = [];
    const seen = new Set(known);
    let duplicate = 0,
      invalid = 0;
    for (const row of rows) {
      const b = normalizeEntry(row, k, t, profile());
      if (!b) {
        invalid++;
        continue;
      }
      const key = identity(b.digital);
      if (seen.has(key)) {
        duplicate++;
        continue;
      }
      seen.add(key);
      candidates.push({ row, b, checked });
    }
    status.textContent = [
      t("للمراجعة|Review") + " " + candidates.length,
      t("مكرر|Duplicates") + " " + duplicate,
      t("ناقص أو غير صالح|Invalid or incomplete") + " " + invalid,
    ].join(" · ");
    if (!candidates.length) return;
    confirm.hidden = false;
    let n = 0;
    function more() {
      const end = Math.min(n + 40, candidates.length);
      for (; n < end; n++) {
        const item = candidates[n],
          b = item.b;
        const card = document.createElement("div");
        card.innerHTML = `<label class="digitalCheck"><input type="checkbox" ${item.checked ? "checked" : ""}><b>${esc(b.source)}</b> · ${b.digital.search ? t("رابط بحث|Search link") : t("رابط مباشر|Direct link")}</label>
 <input aria-label="${t("العنوان|Title")}" placeholder="${t("أدخل العنوان|Enter title")}" dir="auto" value="${esc(b.title)}">
 <input aria-label="${t("المؤلف|Author")}" placeholder="${t("المؤلف|Author")}" dir="auto" value="${esc(b.author)}">
 <small>${esc([b.isbn, b.publisher, b.year, b.edition, b.cost, b.currency, b.ddc, b.lcc].filter(Boolean).join(" · "))}</small>
 <a href="${esc(b.digital.url)}" target="_blank" rel="noopener noreferrer">${esc(new URL(b.digital.url).hostname)} ↗</a>`;
        const [use, title, author] = card.querySelectorAll("input");
        use.onchange = () => (item.checked = use.checked);
        title.oninput = () => (item.row.title = title.value);
        author.oninput = () => (item.row.author = author.value);
        out.append(card);
      }
      if (n < candidates.length) {
        const btn = document.createElement("button");
        btn.textContent = t("عرض المزيد|More");
        btn.onclick = () => {
          btn.remove();
          more();
        };
        out.append(btn);
      }
    }
    if (checked) {
      const label = document.createElement("label");
      label.className = "digitalCheck";
      label.innerHTML = `<input type="checkbox" checked>${t("تحديد الكل بما فيه الصفوف التالية|Select all including later rows")}`;
      label.firstChild.onchange = (e) => {
        for (const item of candidates) item.checked = e.target.checked;
        for (const el of out.querySelectorAll("input[type=checkbox]"))
          el.checked = e.target.checked;
        checked = e.target.checked;
      };
      out.append(label);
    }
    more();
  }
  async function busy(fn) {
    const choices = document.querySelector("#digitalChoices");
    choices.disabled = box.disabled = true;
    status.textContent = t("جارٍ التجهيز…|Preparing…");
    try {
      await fn();
    } catch {
      status.textContent = t(
        "تعذرت العملية. تحقق من المصدر أو التنسيق أو المساحة.|Could not finish. Check source, format or storage.",
      );
    } finally {
      choices.disabled = box.disabled =
        !document.querySelector("#digitalDone")?.hidden;
    }
  }
  q("#platformFind").onclick = () =>
    busy(async () => {
      reset();
      const k = options(),
        term = query.value.trim();
      if (!term) return reset();
      if (k === "apple")
        return preview(
          (await appleBooks(term, "", signal, profile().market, audio)).map(
            ({ title, author, cover, link }) => ({
              title,
              author,
              cover,
              url: link,
            }),
          ),
          false,
        );
      if (["shamela", "hindawi"].includes(k))
        return preview(searchCatalog(k, term), false);
      const url =
        k === "google" ? "" : platformURL(k, term, "", "", profile().market);
      if (url) return preview([{ url }], false);
      preview([{ title: term }], false);
    });
  q("#platformList").onchange = (e) =>
    busy(async () => {
      reset();
      const file = e.target.files[0];
      e.target.value = "";
      if (!file) return reset();
      if (file.type.startsWith("image/")) {
        reset();
        status.textContent = t(
          "قراءة الصورة على الجهاز…|Reading image locally…",
        );
        paste.value = await recognize(file, signal);
        status.textContent = t(
          "صحّح السطور واترك عنوانًا واحدًا في كل سطر ثم عاين القائمة.|Edit the text to one title per line, then preview.",
        );
      } else preview(await listFile(file));
    });
  q("#previewBooks").onclick = () =>
    preview(
      parseList(
        paste.value
          .split(/\r?\n/)
          .filter((v) => v.trim())
          .map((v) => {
            const cells = v.split(/\t|\s+[—–]\s+|\|/).map((s) => s.trim());
            if (cells.length === 2 && /^https:/.test(cells[1]))
              return [cells[0], "", cells[1]];
            if (
              cells.length === 1 &&
              options() === "shamela" &&
              /^\d+$/.test(norm(v))
            )
              return [platformURL("shamela", v)];
            return cells;
          }),
      ),
    );
  confirm.onclick = () =>
    busy(async () => {
      let added = 0,
        skipped = 0;
      const chosen = candidates.filter((c) => c.checked);
      if (!chosen.length) {
        status.textContent = t("اختر كتابًا أولًا|Choose a book first");
        return;
      }
      if (
        chosen.some(
          ({ row }) => !normalizeEntry(row, options(), t, profile())?.title,
        )
      ) {
        status.textContent = t(
          "أكمل عناوين الكتب المحددة قبل الحفظ.|Enter titles for selected books before saving.",
        );
        return;
      }
      for (const { row } of chosen) {
        signal.throwIfAborted();
        const b = normalizeEntry(row, options(), t, profile());
        if (!b?.title || known.has(identity(b.digital))) {
          skipped++;
          continue;
        }
        if (b.cover)
          b.cover = await obtainCover(b.cover, signal).catch(() => "");
        signal.throwIfAborted();
        if (await save(b)) {
          added++;
          known.add(identity(b.digital));
        } else skipped++;
        status.textContent = added + skipped + " / " + chosen.length;
      }
      reset();
      status.textContent =
        t("أضيف|Added") +
        " " +
        added +
        " · " +
        t("تخطّي|Skipped") +
        " " +
        skipped;
      if (added) finish();
    });
}

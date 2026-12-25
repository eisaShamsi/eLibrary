import { selectedProfile } from "./store-profiles.js";
import {
  webEnabled,
  webStatus,
  webLabel,
  webImages,
  mergeImages,
} from "./web-covers.js";
import { lookup, clean } from "./metadata.js";
import { norm } from "./formats.js";

export const safeCover = (url) =>
  /^(https:\/\/|data:image\/(png|jpeg|webp|gif);base64,)/i.test(url || "");
export const failedLinks = new Set();
export const hasCover = (b) => safeCover(b.cover) && !failedLinks.has(b.cover);
function loadImage(url, signal, local) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const img = new Image();
    const finish = (value) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      img.onload = img.onerror = null;
      if (signal.aborted) reject(signal.reason);
      else resolve(value);
    };
    const cancel = () => finish(null),
      timer = setTimeout(cancel, 3800);
    signal.addEventListener("abort", cancel, { once: true });
    img.onload = () =>
      finish(img.naturalWidth > 1 && img.naturalHeight > 1 ? img : null);
    img.onerror = cancel;
    img.referrerPolicy = "no-referrer";
    if (local) img.crossOrigin = "anonymous";
    img.src = url;
  });
}
// Respect cross-origin restrictions. Retain a working URL when pixels cannot be read.
export async function obtainCover(url, signal) {
  if (!safeCover(url)) return "";
  if (url.startsWith("data:")) return url;
  const image = await loadImage(url, signal, true);
  if (!image) return (await loadImage(url, signal, false)) ? url : "";
  try {
    const canvas = document.createElement("canvas"),
      ratio = Math.min(
        1,
        400 / Math.max(image.naturalWidth, image.naturalHeight),
      );
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  } catch {
    return url;
  }
}
export function suggestions(book, results) {
  const seen = new Set();
  const key = (s) => norm(s).replace(/[^\p{L}\p{N}]/gu, "");
  const score = (d) =>
    Number(key(d.title) === key(book.title)) * 4 +
    Number(!!book.author && key(d.author) === key(book.author)) * 2 +
    Number(!!book.isbn && clean(book.isbn) === clean(d.isbn)) * 8;
  return results
    .filter((d) => safeCover(d.cover))
    .sort((a, b) => score(b) - score(a))
    .filter((d) => {
      if (seen.has(d.cover)) return false;
      seen.add(d.cover);
      return true;
    })
    .slice(0, 8)
    .map(({ cover, title, author, provider, year, publisher, link }) => ({
      cover,
      title,
      author,
      provider,
      year,
      publisher,
      link,
    }));
}
export function catalogLinks(book, t) {
  const q = encodeURIComponent(
    [book.title, book.author].filter(Boolean).join(" "),
  );
  return [
    [
      t("نيل وفرات|Neelwafurat"),
      "https://www.google.com/search?q=site%3Aneelwafurat.com+" + q,
    ],
    [
      t("الشاملة|Shamela"),
      "https://shamela.ws/search?q=" + encodeURIComponent(book.title || ""),
    ],
    [
      "Archive.org",
      "https://archive.org/search?query=" +
        encodeURIComponent(
          "mediatype:texts AND title:" + JSON.stringify(book.title || ""),
        ),
    ],
    [
      t("مكتبة محمد بن راشد|Mohammed Bin Rashid Library"),
      "https://www.google.com/search?q=site%3Ambrl.ae+" + q,
    ],
    [
      t("مكتبة قطر الوطنية|Qatar National Library"),
      "https://www.google.com/search?q=site%3Aqnl.qa+" + q,
    ],
    ["WorldCat", "https://search.worldcat.org/search?q=" + q],
    [
      t("صور Google|Google Images"),
      "https://www.google.com/search?tbm=isch&q=" + q,
    ],
  ]
    .map(
      ([name, url]) =>
        `<a href="${url}" target="_blank" rel="noopener noreferrer">${name} ↗</a>`,
    )
    .join(" · ");
}
export function reviewPanel({ items, t, esc, openPanel, prefs, save, edit }) {
  const queue = items
    .filter((b) => b.coverOptions?.length || b.needsReview || !hasCover(b))
    .sort((a, b) => priority(b) - priority(a));
  function priority(b) {
    return b.coverOptions?.length ? 3 : b.needsReview ? 2 : 1;
  }
  let index = 0,
    controller;
  openPanel(
    t("مراجعة الأغلفة|Review covers"),
    '<section id="coverDesk"></section>',
  );
  const desk = document.querySelector("#coverDesk"),
    dialog = desk.closest("dialog");
  dialog.addEventListener("close", () => controller?.abort(), { once: true });
  function render() {
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal,
      b = queue[index];
    if (!b) {
      dialog.close();
      return;
    }
    desk.innerHTML = `<div class="coverNav"><button id="prevCover" ${index ? "" : "disabled"}>${t("السابق|Previous")}</button><bdi>${index + 1} / ${queue.length}</bdi><button id="nextCover" ${index + 1 < queue.length ? "" : "disabled"}>${t("التالي|Next")}</button></div>
 <h3 dir="auto">${esc(b.title)}</h3><p>${esc([b.author, b.publisher, b.year, b.isbn].filter(Boolean).join(" · "))}</p>
 ${hasCover(b) ? `<figure><img width="76" src="${esc(b.cover)}" referrerpolicy="no-referrer" alt=""><figcaption>${t("الغلاف الحالي|Current cover")}</figcaption></figure>` : ""}
 <div class="coverNav"><button id="findCovers">${t("بحث جديد|Search again")}</button><button id="manualCover">${t("رفع صورة أو تعديل البيانات|Upload or edit")}</button></div>
 <small id="webSummary" role="status"></small><p class="coverLinks">${catalogLinks(b, t)}</p><p role="status" id="coverMessage"></p><div class="proposals"></div>`;
    const $ = (s) => desk.querySelector(s),
      msg = $("#coverMessage"),
      grid = $(".proposals");
    $("#prevCover").onclick = () => {
      index--;
      render();
    };
    $("#nextCover").onclick = () => {
      index++;
      render();
    };
    $("#manualCover").onclick = () => {
      controller.abort();
      edit(b);
    };
    function present(rows) {
      grid.replaceChildren();
      msg.textContent = rows.length
        ? t(
            "تحقق من الطبعة ثم اعتمد الصورة المناسبة.|Check the edition before accepting.",
          )
        : t(
            "لا توجد صور مقترحة محفوظة. جرّب بحثًا جديدًا أو ارفع صورة.|No stored suggestions. Search again or upload a photo.",
          );
      for (const d of rows) {
        const tile = document.createElement("div");
        tile.innerHTML = `<img loading="lazy" referrerpolicy="no-referrer" src="${esc(d.cover)}" alt="${esc(d.title)}"><b dir="auto">${esc(d.title)}</b><small>${esc([d.author, d.publisher, d.year, webLabel(d, t)].filter(Boolean).join(" · "))}</small>${/^https:\/\//.test(d.link) ? `<a href="${esc(d.link)}" target="_blank" rel="noopener noreferrer">${t("المصدر|Source")} ↗</a>` : ""}<button>${t("اعتماد الغلاف|Accept cover")}</button>`;
        const image = tile.querySelector("img");
        image.onerror = () => {
          if (
            d.thumbnail &&
            safeCover(d.thumbnail) &&
            image.getAttribute("src") !== d.thumbnail
          ) {
            image.src = d.thumbnail;
            tile.querySelector("small").textContent +=
              " · " + t("صورة مصغرة|Thumbnail");
            return;
          }
          tile.querySelector("small").textContent +=
            " · " + t("تعذر التحميل|Image unavailable");
        };
        tile.querySelector("button").onclick = async () => {
          if (
            hasCover(b) &&
            !confirm(t("استبدال الغلاف الحالي؟|Replace current cover?"))
          )
            return;
          desk
            .querySelectorAll("button")
            .forEach((btn) => (btn.disabled = true));
          try {
            const value = await obtainCover(image.getAttribute("src"), signal);
            signal.throwIfAborted();
            if (!value || !(await save(b, value))) throw Error();
            queue.splice(index, 1);
            index = Math.min(index, queue.length - 1);
            if (desk.isConnected && dialog.open) render();
          } catch {
            if (signal.aborted) return;
            msg.textContent = t(
              "تعذّر الحفظ. تحقق من الصورة والمساحة أو أعد فتح المراجعة.|Save failed. Check image and storage or reopen review.",
            );
            desk
              .querySelectorAll("button")
              .forEach((btn) => (btn.disabled = false));
            $("#prevCover").disabled = !index;
            $("#nextCover").disabled = index + 1 >= queue.length;
          }
        };
        grid.append(tile);
      }
    }
    const summary = $("#webSummary");
    const saved = b.coverOptions || [];
    present(saved);
    summary.textContent = webStatus(t);
    const button = $("#findCovers");
    let choosing = false;
    grid.addEventListener(
      "click",
      (e) => {
        if (e.target.closest("button")) choosing = true;
      },
      true,
    );
    if (webEnabled() && !saved.some((row) => row.site != null)) {
      button.disabled = true;
      summary.textContent = t(
        "جارٍ البحث تلقائيًا في صور Google والمصادر المحددة…|Searching Google Images and selected sites…",
      );
      webImages(b, signal)
        .then((images) => {
          if (signal.aborted || choosing) return;
          present(mergeImages(saved, images));
          summary.textContent =
            webStatus(t) +
            (images.length
              ? ""
              : " · " + t("لا صور إضافية|No additional images"));
        })
        .catch(() => {
          if (!signal.aborted) summary.textContent = webStatus(t);
        })
        .finally(() => {
          if (!signal.aborted && !choosing) button.disabled = false;
        });
    }
    $("#findCovers").onclick = async (e) => {
      choosing = false;
      const button = e.currentTarget;
      button.disabled = true;
      msg.textContent = t("جارٍ البحث…|Searching…");
      try {
        const [images, data] = await Promise.all([
          webImages(b, signal, { refresh: true }),
          lookup(clean(b.isbn), b.title, b.author, signal, {
            ...prefs,
            appleMarket:
              b.digital?.platform === "apple"
                ? b.digital.market
                : selectedProfile("apple").market,
          }).catch(() => []),
        ]);
        if (!signal.aborted && !choosing) {
          summary.textContent = webStatus(t);
          present(mergeImages([...suggestions(b, data), ...saved], images));
        }
      } catch {
        msg.textContent = t("تعذر الاتصال بالمصادر|Sources unavailable");
      } finally {
        if (!choosing) button.disabled = false;
      }
    };
  }
  render();
}

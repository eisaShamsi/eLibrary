import "./shelves.css";

const counts = (max) =>
  Object.fromEntries(
    Array.from({ length: max }, (_, i) => [i + 1, i + 1 + "|" + (i + 1)]),
  );
export const shelfOptions = {
  shelfRows: counts(6),
  shelfColumns: counts(16),
  shelfStyle: {
    classic: "خشبي|Wood",
    modern: "عائم|Floating",
    framed: "خزانة|Cabinet",
  },
  shelfTone: {
    walnut: "جوز|Walnut",
    oak: "بلوط|Oak",
    pine: "أخضر صنوبر|Pine green",
    blue: "أزرق ليلي|Midnight",
    ivory: "عاجي|Ivory",
  },
  shelfSize: {
    slim: "رفيع|Thin",
    regular: "متوسط|Medium",
    thick: "سميك|Thick",
  },
};
export const shelfLabels = {
  shelfRows: "عدد الأرفف في الصفحة|Shelves per page",
  shelfColumns: "كتب في كل رف|Books per shelf",
  shelfStyle: "شكل الأرفف|Shelf style",
  shelfTone: "لون الأرفف|Shelf color",
  shelfSize: "سماكة الرف|Shelf thickness",
};
export function layoutShelves(el, prefs, page, total, go, t) {
  const columns = Number(prefs.shelfColumns);
  const rack = document.createElement("div");
  rack.className =
    "rack " + prefs.shelfStyle + " " + prefs.shelfTone + " " + prefs.shelfSize;
  rack.style.setProperty("--columns", columns);
  rack.style.setProperty("--rows", prefs.shelfRows);
  const cards = Array.from(el.querySelectorAll(".card"));
  for (let i = 0; i < cards.length; i += columns) {
    const shelf = document.createElement("div");
    shelf.className = "shelf";
    shelf.setAttribute("role", "group");
    shelf.setAttribute("aria-label", t("رف|Shelf") + " " + (i / columns + 1));
    for (const card of cards.slice(i, i + columns)) {
      card.title = card.querySelector(".meta b").textContent;
      card.setAttribute(
        "aria-label",
        [
          card.title,
          card.querySelector(".meta span").textContent,
          prefs.location && card.querySelector(".bottom span").textContent,
        ]
          .filter(Boolean)
          .join(" · "),
      );
      shelf.append(card);
    }
    rack.append(shelf);
  }
  const nav = document.createElement("div");
  nav.className = "rackNav";
  nav.innerHTML =
    '<button type="button">' +
    t("تخصيص الأرفف|Customize shelves") +
    "</button>";
  nav.firstChild.onclick = () => {
    document.querySelector("#settings").click();
    document.querySelector("#shelfPrefs").scrollIntoView({ block: "center" });
  };
  if (total > 1) {
    const prev = document.createElement("button"),
      next = document.createElement("button"),
      counter = document.createElement("bdi");
    prev.textContent = t("السابق|Previous");
    next.textContent = t("التالي|Next");
    counter.textContent = page + 1 + " / " + total;
    prev.disabled = !page;
    next.disabled = page + 1 >= total;
    prev.onclick = () => go(page - 1);
    next.onclick = () => go(page + 1);
    nav.append(prev, counter, next);
  }
  const preview = document.createElement("div");
  preview.className = "rackPreview";
  const title = document.createElement("bdi");
  const jump = document.createElement("button");
  jump.type = "button";
  const previous = document.createElement("button"),
    next = document.createElement("button");
  previous.type = next.type = "button";
  previous.textContent = t("السابق|Previous");
  next.textContent = t("التالي|Next");
  title.setAttribute("aria-live", "polite");
  function select(card) {
    const i = cards.indexOf(card);
    previous.disabled = i === 0;
    next.disabled = i === cards.length - 1;
    previous.onclick = () => select(cards[i - 1]);
    next.onclick = () => select(cards[i + 1]);
    rack.querySelector(".featuredCopy")?.classList.remove("featuredCopy");
    card.classList.add("featuredCopy");
    title.textContent = card.getAttribute("aria-label");
    jump.textContent = t("فتح|Open");
    jump.onclick = () => card.click();
  }
  for (const [i, card] of cards.entries()) {
    card.onfocus = card.onmouseenter = () => select(card);
    card.onkeydown = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const step = getComputedStyle(rack).direction === "rtl" ? -1 : 1;
      const delta = {
        ArrowDown: columns,
        ArrowUp: -columns,
        ArrowLeft: -step,
        ArrowRight: step,
      }[e.key];
      if (delta && cards[i + delta]) {
        e.preventDefault();
        cards[i + delta].focus();
      }
    };
  }
  if (cards.length) {
    select(cards[0]);
    preview.append(title);
    if (cards.length > 1) preview.append(previous, next);
    preview.append(jump);
    el.prepend(nav, preview, rack);
  } else el.prepend(nav, rack);
}

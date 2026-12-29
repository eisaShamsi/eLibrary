import "./reading-map.css";
import { safeCover } from "./covers.js";

export function readingMap(ctx) {
  const { root, t, el, button, input, plan, books, update, show, openCopy } =
    ctx;
  const intro = "ابدأ هنا|Start here",
    branch = "فرع|Branch",
    end = "تعمّق|Advanced";
  const title = (i) => books.get(i.ref)?.title || t("غير متاح|Unavailable");
  root.closest("dialog").scrollTop = 0;
  const bar = el(root, "div", null, { className: "rmRow" });
  button(bar, t("القائمة|List"), () => show(plan), "mapList");
  button(bar, t("تنظيم الفروع|Arrange branches"), edit, "mapEdit");
  for (const ext of ["PDF", "PNG"])
    button(
      bar,
      ext,
      async () => {
        const { posterFile } = await import("./poster.js");
        await posterFile(plan, books, t, ext);
      },
      "map" + ext,
    );
  function redraw(saved) {
    if (!root.isConnected) return;
    bar.remove();
    poster.remove();
    root.querySelector("#mapForm")?.remove();
    readingMap({ ...ctx, plan: saved });
  }
  function edit() {
    poster.hidden = true;
    bar.hidden = true;
    const form = el(root, "div", null, { id: "mapForm" });
    const fields = plan.items.map((item, i) => {
      const line = el(form, "div");
      el(line, "strong", String(i + 1) + " · " + title(item), { dir: "auto" });
      const select = input(line, "المرحلة|Stage", "", "select");
      for (const [value, label] of [
        ["", intro],
        ["/", branch],
        ["+", end],
      ])
        el(select, "option", t(label), { value });
      select.value = item.route?.[0] || "";
      const name = input(
        line,
        branch,
        item.route?.startsWith("/")
          ? item.route.slice(1)
          : item.section.slice(0, 120),
      );
      name.maxLength = 120;
      name.required = true;
      name.pattern = ".*\\S.*";
      select.onchange = () => {
        name.parentNode.hidden = name.disabled = select.value !== "/";
      };
      select.onchange();
      return { select, name };
    });
    const row = el(form, "div", null, { className: "rmRow" });
    button(row, t("إلغاء|Cancel"), () => {
      form.remove();
      poster.hidden = bar.hidden = false;
    });
    button(
      row,
      t("حفظ|Save"),
      async () => {
        for (const { name } of fields) if (!name.reportValidity()) return;
        redraw(
          await update(plan, (p) =>
            fields.forEach(({ select, name }, i) => {
              if (select.value)
                p.items[i].route =
                  select.value === "/" ? "/" + name.value.trim() : "+";
              else delete p.items[i].route;
            }),
          ),
        );
      },
      "mapSave",
    );
    root.closest("dialog").scrollTop = 0;
  }
  const poster = el(root, "article", null, { id: "mapPoster" });
  const label = (p, text) =>
    el(p, "b", text, { className: "mapLabel", dir: "auto" });
  el(poster, "h3", plan.name, { dir: "auto" });
  if (plan.topic) el(poster, "div", plan.topic, { dir: "auto" });
  el(
    poster,
    "small",
    t("التقدم|Progress") +
      " · " +
      "\u2066" +
      plan.items.filter((x) => x.done).length +
      " / " +
      plan.items.length +
      "\u2069",
  );
  const groups = new Map([
    ["", []],
    ["+", []],
  ]);
  for (const item of plan.items) {
    const key = item.route || "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  let number = 0;
  function step(parent, item, compact = false) {
    const book = books.get(item.ref);
    const node = el(parent, "div", null, {
      className: "mapStep" + (compact ? " compact" : ""),
    });
    const info = el(node, "div", null, { className: "mapTitle" });
    el(info, "strong", title(item), { dir: "auto" });
    if (book?.author) el(info, "small", book.author, { dir: "auto" });
    const cover = button(node, "", () => book && openCopy(book));
    cover.className = "mapCover";
    cover.disabled = !book;
    cover.title = t("فتح الكتاب|Open book") + " · " + title(item);
    cover.setAttribute("aria-label", cover.title);
    cover.style.setProperty(
      "--ink",
      ["#124d4b", "#703245", "#273a5b", "#81471d", "#40493c", "#45365c"][
        number % 6
      ],
    );
    el(cover, "span", String(++number));
    el(cover, "b", title(item), { dir: "auto" });
    if (safeCover(book?.cover) && book.cover.startsWith("data:")) {
      const img = el(cover, "img", null, {
        alt: "",
        src: book.cover,
        loading: "lazy",
      });
      img.onerror = () => img.remove();
    }
    const aside = el(node, "div", null, { className: "mapNote" });
    for (const v of [item.section, item.locator, item.note])
      if (v) el(aside, "div", v, { dir: "auto" });
    const done = button(
      aside,
      (item.done ? "✓ " : "○ ") + t("مكتمل|Completed"),
      async () => {
        const saved = await update(plan, (p) => {
          p.items.find((x) => x.ref === item.ref).done = !item.done;
        });
        const scroll = root.closest("dialog").scrollTop;
        redraw(saved);
        if (root.isConnected) {
          root
            .querySelectorAll(".mapNote button")
            [+done.dataset.step].focus({ preventScroll: true });
          root.closest("dialog").scrollTop = scroll;
        }
      },
    );
    done.dataset.step = number - 1;
    done.setAttribute("aria-pressed", String(item.done));
  }
  label(poster, t(intro));
  groups.get("").forEach((i) => step(poster, i));
  const paths = [...groups].slice(2);
  if (paths.length) {
    const viewport = el(poster, "div", null, {
      className: "mapViewport",
      tabIndex: 0,
    });
    const grid = el(viewport, "div", null, { className: "mapFork" });
    for (const [name, items] of paths) {
      const lane = el(grid, "div", null, { className: "mapLane" });
      label(lane, name.slice(1));
      items.forEach((i) => step(lane, i, true));
    }
  }
  if (groups.get("+").length) {
    label(poster, t(end));
    groups.get("+").forEach((i) => step(poster, i));
  }
  if (plan.suggestions?.length) {
    const gap = el(poster, "div", null, { className: "mapGaps" });
    el(gap, "b", t("فجوات محتملة|Possible gaps"));
    for (const text of plan.suggestions) el(gap, "p", text, { dir: "auto" });
  }
  el(poster, "div", "◆", { className: "mapFinish" });
}
